import * as Phaser from 'phaser';
import { t } from '../i18n';
import { progress, save } from '../racing/progress';
import { sound } from '../racing/sound';
import { COLORS } from '../theme';
import { addText } from '../ui';

/** Mini gra na ekranie tytułowym: rakiety kontra samoloty. */

/** Małe samoloty są szybkie, a duże wolne, wytrzymują dwa trafienia i mają najwięcej bomb. */
const KINDS = [
  { scale: 0.62, speed: 1.35, lives: 1, bombs: 1, bombScale: 1, share: 3 },
  { scale: 1, speed: 1, lives: 1, bombs: 2, bombScale: 1.3, share: 3 },
  { scale: 1.2, speed: 0.68, lives: 2, bombs: 4, bombScale: 1.6, share: 2 },
];
type Kind = (typeof KINDS)[number];

interface Plane {
  kind: Kind;
  lives: number;
  /** Miejsca na ekranie, nad którymi samolot zrzuci kolejne bomby. */
  drops: number[];
  image: Phaser.GameObjects.Container;
  propeller: Phaser.GameObjects.Ellipse;
  /** Prędkość w poziomie, ze znakiem kierunku lotu. */
  speed: number;
  height: number;
  color: number;
  falling: boolean;
  fallSpeed: number;
  nextSmoke: number;
}

/** Pilot na spadochronie. Po trafieniu w czaszę leci w dół, aż otworzy zapasowy spadochron. */
interface Pilot {
  image: Phaser.GameObjects.Container;
  main: Phaser.GameObjects.Graphics;
  spare: Phaser.GameObjects.Graphics;
  state: 'main' | 'falling' | 'spare';
  fallSpeed: number;
  stateSince: number;
}

interface Bomb {
  image: Phaser.GameObjects.Graphics;
  scale: number;
  speed: number;
  fallSpeed: number;
}

type Target = Plane | Pilot | Bomb;

interface Rocket {
  image: Phaser.GameObjects.Container;
  color: number;
  target: { x: number; y: number };
  /** Samolot albo spadochron, w który gracz trafił palcem. Rakieta leci za nim. */
  prey: Target | null;
  speed: number;
  nextSmoke: number;
}

/** Jak daleko od samolotu można dotknąć, żeby rakieta za nim poleciała. */
const AIM = 150;
const HIT = 85;
const PLANES = 4;
const MAX_ROCKETS = 5;
const DEPTH = { smoke: 0.3, sky: 0.4 };
const PLANE_COLORS = [0xe63946, 0xffb703, 0x3fb562, 0x58b7f0, 0xff6fb5, 0xf4f7fb];

export class PlaneGame {
  private planes: Plane[] = [];
  private pilots: Pilot[] = [];
  private bombs: Bomb[] = [];
  private rockets: Rocket[] = [];
  private readonly fire: Phaser.GameObjects.Particles.ParticleEmitter;
  /** Drobny ślad za rakietą. */
  private readonly trail: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly smoke: Phaser.GameObjects.Particles.ParticleEmitter;
  private score = 0;
  private started = false;
  private readonly label: Phaser.GameObjects.Text;
  /** Wysokości, na których samolotów nie zasłania tytuł ani przycisk. */
  private readonly lanes: readonly (readonly [from: number, to: number])[];
  private readonly ground: number;

  constructor(private readonly scene: Phaser.Scene) {
    const { width, height } = scene.scale;
    const title = height * 0.17;
    this.ground = height - 1010;
    this.lanes = [[Math.min(110, title - 190), title - 180], [title + 470, Math.max(title + 560, this.ground - 90)]];
    // Dym jest pod ogniem, więc powstaje pierwszy.
    this.smoke = scene.add
      .particles(0, 0, 'smoke', {
        emitting: false, lifespan: { min: 1100, max: 2000 }, speed: { min: 12, max: 75 }, gravityY: -55,
        rotate: { onEmit: () => Phaser.Math.Between(0, 360), onUpdate: (particle, _key, life, value) => value + (particle.velocityX > 0 ? 1 : -1) * (1 - life) * 0.9 },
        scale: { start: 0.45, end: 1.5, ease: 'Quad.easeOut' }, alpha: { start: 0.95, end: 0, ease: 'Quad.easeIn' }, color: [0x3b3b42, 0x55565e, 0x8a8c96, 0xb4b6c0],
      })
      .setDepth(DEPTH.smoke);
    this.trail = scene.add
      .particles(0, 0, 'smoke', {
        emitting: false, lifespan: 520, speed: { min: 5, max: 25 }, rotate: { min: 0, max: 360 },
        scale: { start: 0.24, end: 0.5 }, alpha: { start: 0.9, end: 0 }, color: [0xffe08a, 0xff9a3d, 0xc9c9d2, 0xe6e6ee],
      })
      .setDepth(DEPTH.smoke);
    this.fire = scene.add
      .particles(0, 0, 'flame', {
        emitting: false, lifespan: { min: 320, max: 700 }, speed: { min: 20, max: 190 }, gravityY: -90, rotate: { min: 0, max: 360 },
        scale: { start: 0.55, end: 1.15, ease: 'Quad.easeOut' }, alpha: { start: 1, end: 0, ease: 'Cubic.easeIn' }, color: [0xffffd0, 0xffd23e, 0xff8a1f, 0xd6391a, 0x4a2a26],
      })
      .setDepth(DEPTH.sky);
    this.label = addText(scene, width / 2, title + 385, this.message(), 52, { color: COLORS.title });

    scene.input.on('pointerdown', (pointer: Phaser.Input.Pointer, targets: unknown[]) => {
      if (targets.length === 0) this.shoot(pointer.worldX, Math.min(pointer.worldY, this.ground - 60));
    });
    for (let i = 0; i < PLANES; i++) scene.time.delayedCall(i * 1300, () => this.addPlane());
    // Dopóki nikt nie strzela, rakiety startują same i wybuchają jak fajerwerki.
    scene.time.addEvent({
      delay: 2600,
      loop: true,
      callback: () => {
        if (!this.started) this.launch(width / 2 + Phaser.Math.RND.sign() * Phaser.Math.Between(180, 440), height * Phaser.Math.FloatBetween(0.06, 0.4), null);
      },
    });
  }

  update(delta: number): void {
    // Po powrocie do aplikacji nie nadrabiamy całej przerwy naraz.
    const seconds = Math.min(delta, 60) / 1000;
    for (const plane of [...this.planes]) this.movePlane(plane, seconds);
    for (const pilot of [...this.pilots]) this.movePilot(pilot, seconds);
    for (const bomb of [...this.bombs]) this.moveBomb(bomb, seconds);
    for (const rocket of [...this.rockets]) this.moveRocket(rocket, seconds);
  }

  private message(): string {
    if (this.score === 0) return progress.planes ? t('Zestrzel samoloty! Rekord: {best}', { best: progress.planes }) : t('Zestrzel samoloty!');
    return t('Zestrzelone: {score}   Rekord: {best}', { score: this.score, best: progress.planes });
  }

  private addPlane(): void {
    const { scene } = this;
    const { width } = scene.scale;
    const direction = Phaser.Math.RND.sign();
    const [from, to] = Phaser.Utils.Array.GetRandom(this.lanes as [number, number][]);
    const height = Phaser.Math.Between(from, to);
    const color = Phaser.Utils.Array.GetRandom(PLANE_COLORS);
    const kind = Phaser.Utils.Array.GetRandom(KINDS.flatMap((k) => Array<Kind>(k.share).fill(k)));
    const big = kind.lives > 1;
    const propeller = scene.add.ellipse(big ? 62 : 83, big ? 16 : 2, 9, 66, 0xffffff, 0.75);
    const image = scene.add
      .container(direction > 0 ? -140 : width + 140, height, [big ? this.drawBomber(color) : this.drawPlane(color), propeller])
      .setDepth(DEPTH.sky)
      .setScale(direction * kind.scale, kind.scale);
    // Z każdym trafieniem kolejne samoloty lecą trochę szybciej.
    const speed = direction * (Phaser.Math.Between(170, 260) + Math.min(this.score, 40) * 8) * kind.speed;
    // Duży samolot zrzuca bomby jedną za drugą, więc ich miejsca leżą blisko siebie.
    const first = Phaser.Math.Between(120, width - 120 - (kind.bombs - 1) * 110);
    const drops = Array.from({ length: kind.bombs }, (_, i) => first + i * 110);
    if (direction < 0) drops.reverse();
    this.planes.push({ kind, lives: kind.lives, drops, image, propeller, speed, height, color, falling: false, fallSpeed: 0, nextSmoke: 0 });
  }

  /** Duży bombowiec z boku, dziobem w prawo. */
  private drawBomber(color: number): Phaser.GameObjects.Graphics {
    const dark = Phaser.Display.Color.IntegerToColor(color).darken(28).color;
    const g = this.scene.add
      .graphics()
      .fillStyle(dark)
      .fillTriangle(-88, -8, -128, -82, -70, -14)
      .fillStyle(color)
      .fillEllipse(0, 0, 250, 62)
      .fillTriangle(-60, -28, -132, -12, -60, 24)
      .fillStyle(0xffffff, 0.3)
      .fillEllipse(4, -14, 200, 14)
      // Oszklona kabina i okienka.
      .fillStyle(0xbfe6ff)
      .fillEllipse(88, -12, 46, 26);
    for (let x = -50; x <= 46; x += 24) g.fillCircle(x, -7, 7);
    return g
      .fillStyle(0xffffff)
      .fillCircle(-84, 2, 13)
      .fillStyle(dark)
      .fillCircle(-84, 2, 6)
      .fillEllipse(-4, 16, 150, 18)
      .fillRoundedRect(4, 5, 54, 24, 10)
      .fillStyle(0x30343f)
      .fillCircle(58, 16, 8);
  }

  /** Samolot z boku, dziobem w prawo. */
  private drawPlane(color: number): Phaser.GameObjects.Graphics {
    const dark = Phaser.Display.Color.IntegerToColor(color).darken(28).color;
    return this.scene.add
      .graphics()
      .fillStyle(dark)
      .fillTriangle(-78, -6, -98, -56, -52, -10)
      .fillEllipse(6, -34, 96, 13)
      .fillRect(-12, -34, 6, 30)
      .fillRect(26, -34, 6, 30)
      .fillStyle(color)
      .fillEllipse(0, 0, 160, 46)
      .fillTriangle(-40, -20, -98, -8, -40, 18)
      .fillStyle(0xffffff, 0.35)
      .fillEllipse(8, -9, 120, 13)
      .fillStyle(0xffffff)
      .fillCircle(-38, 0, 13)
      .fillStyle(color)
      .fillCircle(-38, 0, 6)
      // Pilot w goglach.
      .fillStyle(0x7a4a22)
      .fillCircle(8, -25, 13)
      .fillStyle(0xbfe6ff)
      .fillEllipse(15, -26, 11, 8)
      .fillStyle(dark)
      .fillEllipse(6, 10, 104, 14)
      .fillStyle(0x30343f)
      .fillCircle(78, 2, 8)
      .fillRect(18, 18, 5, 18)
      .fillCircle(21, 38, 10);
  }

  private movePlane(plane: Plane, seconds: number): void {
    const { image } = plane;
    const now = this.scene.time.now;
    plane.propeller.scaleY = Math.cos(now * 0.04);
    image.x += plane.speed * seconds;
    if (!plane.falling) {
      image.y = plane.height + Math.sin(now * 0.002 + plane.height) * 16;
      if (plane.lives < plane.kind.lives && now > plane.nextSmoke) {
        plane.nextSmoke = now + 110;
        this.smoke.emitParticleAt(image.x, image.y - 10, 1);
      }
      const { width } = this.scene.scale;
      const drop = plane.drops[0];
      if (drop !== undefined && (image.x - drop) * plane.speed > 0) {
        plane.drops.shift();
        this.dropBomb(plane);
      }
      if (image.x < -150 || image.x > width + 150) this.replace(plane);
      return;
    }

    plane.fallSpeed += 620 * seconds;
    image.y += plane.fallSpeed * seconds;
    image.rotation += Math.sign(plane.speed) * 2.6 * seconds;
    if (now > plane.nextSmoke) {
      plane.nextSmoke = now + 35;
      this.smoke.emitParticleAt(image.x, image.y, 1);
      this.fire.emitParticleAt(image.x - Math.sign(plane.speed) * 25, image.y, 1);
    }
    if (image.y < this.ground) return;
    sound.crash(300);
    this.explode(image.x, image.y, 1.5 * plane.kind.scale, plane.color);
    this.burnWreck(image.x, image.y);
    this.replace(plane);
  }

  private dropBomb(plane: Plane): void {
    const scale = plane.kind.bombScale;
    const image = this.scene.add
      .graphics({ x: plane.image.x, y: plane.image.y + 30 * plane.kind.scale })
      .fillStyle(0xe63946)
      .fillTriangle(-34, -15, -34, 15, -8, 0)
      .fillStyle(0x8f9bb3)
      .fillEllipse(0, 0, 54, 28)
      .fillStyle(0xffd23e)
      .fillRect(-9, -13, 6, 26)
      .fillStyle(0xffffff, 0.4)
      .fillEllipse(6, -6, 24, 6)
      .setDepth(DEPTH.sky)
      .setScale(scale);
    this.bombs.push({ image, scale, speed: plane.speed * 0.6, fallSpeed: 40 });
  }

  private moveBomb(bomb: Bomb, seconds: number): void {
    const { image } = bomb;
    bomb.fallSpeed += 420 * seconds;
    image.x += bomb.speed * seconds;
    image.y += bomb.fallSpeed * seconds;
    image.rotation = Math.atan2(bomb.fallSpeed, bomb.speed);
    if (image.y < this.ground) return;
    // Dopóki nikt nie gra, bomby wybuchają po cichu.
    if (this.started) sound.crash(160 * bomb.scale);
    this.explode(image.x, this.ground, 0.65 * bomb.scale, 0x6b4a2f);
    this.removeBomb(bomb);
  }

  private removeBomb(bomb: Bomb): void {
    bomb.image.destroy();
    this.bombs = this.bombs.filter((other) => other !== bomb);
  }

  private replace(plane: Plane): void {
    plane.image.destroy();
    this.planes = this.planes.filter((other) => other !== plane);
    this.scene.time.delayedCall(Phaser.Math.Between(300, 1200), () => this.addPlane());
  }

  private shoot(x: number, y: number): void {
    if (this.rockets.length >= MAX_ROCKETS) return;
    this.started = true;
    const near = ({ image }: Target) => Math.hypot(image.x - x, image.y - y);
    const targets: Target[] = [...this.planes, ...this.pilots, ...this.bombs].filter(canBeHit);
    const prey = targets.filter((target) => near(target) < AIM).sort((a, b) => near(a) - near(b))[0] ?? null;
    sound.jump();
    this.launch(x, y, prey);
  }

  /** Rakieta startuje z ziemi. */
  private launch(x: number, y: number, prey: Target | null): void {
    const { width } = this.scene.scale;
    const color = Phaser.Utils.Array.GetRandom(COLORS.fireworks);
    const body = this.scene.add
      .graphics()
      .fillStyle(0xffb347)
      .fillTriangle(-11, 34, 11, 34, 0, 74)
      .fillStyle(color)
      .fillTriangle(-26, 38, 26, 38, 0, 0)
      .fillStyle(0xffffff)
      .fillRoundedRect(-13, -34, 26, 70, 8)
      .fillStyle(color)
      .fillTriangle(-17, -30, 17, -30, 0, -66);
    const image = this.scene.add.container(x + (width / 2 - x) * 0.25, this.ground + 110, [body]).setDepth(DEPTH.sky);
    this.rockets.push({ image, color, target: { x, y }, prey, speed: 700, nextSmoke: 0 });
  }

  private moveRocket(rocket: Rocket, seconds: number): void {
    const { image, target } = rocket;
    if (rocket.prey?.image.active && canBeHit(rocket.prey)) {
      target.x = rocket.prey.image.x;
      target.y = rocket.prey.image.y;
    }
    rocket.speed += 1900 * seconds;
    const distance = Math.hypot(target.x - image.x, target.y - image.y);
    const move = Math.min(distance, rocket.speed * seconds);
    const angle = Math.atan2(target.y - image.y, target.x - image.x);
    image.x += Math.cos(angle) * move;
    image.y += Math.sin(angle) * move;
    if (distance > 1) image.rotation = angle + Math.PI / 2;

    const now = this.scene.time.now;
    if (now > rocket.nextSmoke) {
      rocket.nextSmoke = now + 30;
      this.trail.emitParticleAt(image.x - Math.cos(angle) * 68, image.y - Math.sin(angle) * 68, 1);
    }
    const hit = this.started && [...this.planes, ...this.pilots, ...this.bombs].find((p) => canBeHit(p) && Math.hypot(p.image.x - image.x, p.image.y - image.y) < hitRadius(p));
    if (!hit && distance > move) return;

    this.explode(image.x, image.y, hit ? 1.2 : 0.8, rocket.color);
    image.destroy();
    this.rockets = this.rockets.filter((other) => other !== rocket);
    if (!hit) return;
    if ('propeller' in hit) this.shootDown(hit);
    else if ('state' in hit) this.popParachute(hit);
    else {
      sound.crash(300);
      this.addPoint();
      this.removeBomb(hit);
    }
  }

  private shootDown(plane: Plane): void {
    if (--plane.lives > 0) {
      // Duży samolot po pierwszym trafieniu dymi i leci dalej.
      sound.crash(350);
      return;
    }
    plane.falling = true;
    plane.fallSpeed = -120;
    plane.speed *= 0.7;
    plane.propeller.setVisible(false);
    sound.crash(500);
    this.addPoint();
    this.addPilot(plane.image.x, plane.image.y);
  }

  private addPoint(): void {
    this.score++;
    if (this.score > progress.planes) {
      progress.planes = this.score;
      save();
    }
    sound.coin();
    this.label.setText(this.message());
    this.scene.tweens.add({ targets: this.label, scale: { from: 1.25, to: 1 }, duration: 250 });
  }

  private addPilot(x: number, y: number): void {
    const { scene } = this;
    const color = Phaser.Utils.Array.GetRandom(COLORS.fireworks);
    const canopy = (outer: number, inner: number, size: number) =>
      scene.add
        .graphics()
        .lineStyle(3, 0xffffff, 0.8)
        .lineBetween(-size + 4, -58, 0, 0)
        .lineBetween(size - 4, -58, 0, 0)
        .lineBetween(0, -58, 0, 0)
        .fillStyle(outer)
        .slice(0, -56, size, Math.PI, 0)
        .fillPath()
        .fillStyle(inner)
        .slice(0, -56, size * 0.35, Math.PI, 0)
        .fillPath();
    const main = canopy(color, 0xffffff, 50);
    const spare = canopy(0xffffff, 0xe63946, 32).setVisible(false);
    const body = scene.add
      .graphics()
      .fillStyle(0x2456c9)
      .fillRoundedRect(-9, 6, 18, 28, 6)
      .fillStyle(0x7a4a22)
      .fillCircle(0, 0, 12)
      .fillStyle(0xbfe6ff)
      .fillEllipse(0, -1, 18, 8);
    const image = scene.add.container(x, y, [main, spare, body]).setDepth(DEPTH.sky).setScale(0.3);
    scene.tweens.add({ targets: image, scale: 1.1, duration: 500, ease: 'Back.easeOut' });
    this.pilots.push({ image, main, spare, state: 'main', fallSpeed: 0, stateSince: scene.time.now });
  }

  private movePilot(pilot: Pilot, seconds: number): void {
    const { image } = pilot;
    const now = this.scene.time.now;
    // Zapasowy spadochron zawsze otwiera się przed ziemią.
    if (pilot.state === 'falling' && (now - pilot.stateSince > 750 || image.y > this.ground - 150)) {
      pilot.state = 'spare';
      pilot.spare.setVisible(true);
      sound.pickup();
    }
    const wanted = pilot.state === 'falling' ? 620 : pilot.state === 'spare' ? 170 : 105;
    pilot.fallSpeed += (wanted - pilot.fallSpeed) * Math.min(1, seconds * 5);
    image.y += pilot.fallSpeed * seconds;
    if (pilot.state === 'falling') image.rotation += 9 * seconds;
    else image.rotation = Math.sin(now * 0.0035 + image.x) * 0.2;
    if (image.y < this.ground + 10) return;
    this.pilots = this.pilots.filter((other) => other !== pilot);
    this.scene.tweens.add({ targets: image, alpha: 0, rotation: 0, duration: 600, onComplete: () => image.destroy() });
  }

  private popParachute(pilot: Pilot): void {
    pilot.state = 'falling';
    pilot.stateSince = this.scene.time.now;
    pilot.main.setVisible(false);
    sound.crash(250);
    this.addPoint();
  }

  /** Kula ognia, dym i lecące odłamki. */
  private explode(x: number, y: number, size: number, color: number): void {
    const { scene } = this;
    const flash = scene.add.circle(x, y, 70 * size, 0xfffbe0).setDepth(DEPTH.sky);
    scene.tweens.add({ targets: flash, scale: 1.7, alpha: 0, duration: 160, onComplete: () => flash.destroy() });
    const wave = scene.add.circle(x, y, 60 * size).setStrokeStyle(12, 0xffe3a0, 0.9).setDepth(DEPTH.sky);
    scene.tweens.add({ targets: wave, scale: 3.4, alpha: 0, duration: 380, ease: 'Quad.easeOut', onComplete: () => wave.destroy() });
    // Najpierw ogień, a z niego wyrastają kłęby dymu.
    const scatter = (emitter: Phaser.GameObjects.Particles.ParticleEmitter, count: number, reach: number) => {
      for (let i = 0; i < count; i++) {
        const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
        const distance = Math.sqrt(Math.random()) * reach * size;
        emitter.emitParticleAt(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * 0.8, 1);
      }
    };
    scatter(this.fire, Math.round(16 * size), 65);
    scatter(this.smoke, Math.round(7 * size), 50);
    scene.time.delayedCall(130, () => scatter(this.smoke, Math.round(8 * size), 85));
    for (let i = 0; i < 9 * size; i++) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const reach = Phaser.Math.Between(110, 260) * size;
      const piece = scene.add.rectangle(x, y, Phaser.Math.Between(10, 26), 9, i % 2 ? color : 0x30343f).setDepth(DEPTH.sky);
      scene.tweens.add({ targets: piece, x: x + Math.cos(angle) * reach, angle: Phaser.Math.Between(300, 900), duration: 900 });
      scene.tweens.add({ targets: piece, y: y + Math.sin(angle) * reach * 0.6 - 60, duration: 330, ease: 'Quad.easeOut' });
      scene.tweens.add({ targets: piece, y: y + Math.sin(angle) * reach * 0.6 + 320, alpha: 0, delay: 330, duration: 570, ease: 'Quad.easeIn', onComplete: () => piece.destroy() });
    }
  }

  /** Wrak jeszcze chwilę płonie na ziemi. */
  private burnWreck(x: number, y: number): void {
    this.scene.time.addEvent({
      delay: 85,
      repeat: 34,
      callback: () => {
        const spot = x + Phaser.Math.Between(-28, 28);
        if (Math.random() < 0.7) this.fire.emitParticleAt(spot, y, 1);
        this.smoke.emitParticleAt(spot, y - 30, 1);
      },
    });
  }
}

const canBeHit = (target: Target) => ('propeller' in target ? !target.falling : 'state' in target ? target.state === 'main' : true);
const hitRadius = (target: Target) => ('propeller' in target ? HIT * Math.max(0.8, target.kind.scale) : 'state' in target ? HIT : 55);
