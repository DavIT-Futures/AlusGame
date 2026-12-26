import * as Phaser from 'phaser';
import { carModel, drawCar, drawShadow, type CarModel } from '../racing/carModel';
import { CARS, type CarSpec } from '../racing/cars';
import { RISE, TILT, TURN } from '../racing/iso';
import { chosenCar } from '../racing/progress';
import { buzz, sound } from '../racing/sound';
import { Explosions } from './explosions';

/** Auto jeżdżące w kółko na ekranie tytułowym i karabin maszynowy, z którego można je ostrzelać. */

type Point = { x: number; y: number };

/** jedzie, leci w powietrzu po wybuchu, płonie jako wrak albo spada na spadochronie nowe auto. */
type State = 'driving' | 'flying' | 'wreck' | 'landing';

interface Bullet {
  from: Point;
  /** Miejsce na ziemi. Pocisk wycelowany w auto leci za nim. */
  to: Point;
  isAimed: boolean;
  age: number;
}

const CAR_SCALE = 2.1;
const LAP_SECONDS = 3.7;
/** Tyle trafień wytrzymuje auto. */
const LIVES = 24;
const SHOT_EVERY = 0.07;
/** Krótkie dotknięcie to seria tylu strzałów. Przytrzymany palec strzela bez przerwy. */
const BURST = 6;
const BULLET_SECONDS = 0.09;
/** Tak daleko od auta można dotknąć, żeby karabin sam w nie celował. */
const AIM = 170;
const GRAVITY = 1500;
const GUN_HEIGHT = 62;
const BARREL = 118;
const CHARRED = { color: '#2d2b2e', accent: '#4a4038' };
/** Auto i drzewa mają głębokość 1000 i coś, zależnie od miejsca na torze. */
const DEPTH = { marks: 2, gun: 1000, effects: 3000 };

export class TitleCar {
  private spec: CarSpec = chosenCar();
  private model: CarModel = carModel(this.spec);
  private readonly body: Phaser.GameObjects.Graphics;
  private readonly shadow: Phaser.GameObjects.Graphics;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly gun: Phaser.GameObjects.Graphics;
  private readonly tracers: Phaser.GameObjects.Graphics;
  private readonly puffs: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly sparks: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly blasts: Explosions;

  private state: State = 'driving';
  private stateAge = 0;
  /** Miejsce na okrągłym torze, w radianach. */
  private lap = 0;
  private speed = 1;
  private lives = LIVES;
  private barUntil = 0;
  private height = 0;
  private climb = 0;
  private pitch = 0;
  private roll = 0;
  private jolt = 0;

  private finger: Phaser.Input.Pointer | null = null;
  private target: Point = { x: 0, y: 0 };
  private burst = 0;
  private nextShot = 0;
  private recoil = 0;
  private aim = 0.4;
  private bullets: Bullet[] = [];
  private nextPuff = 0;
  private time = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly center: Point,
    private readonly radius: number,
    private readonly onDestroyed: () => void,
  ) {
    this.shadow = scene.add.graphics();
    this.body = scene.add.graphics();
    this.puffs = scene.add
      .particles(0, 0, 'puff', { emitting: false, lifespan: 700, speed: { min: 10, max: 50 }, scale: { start: 0.5, end: 1.6 }, alpha: { start: 0.35, end: 0 } })
      .setDepth(999);
    this.sparks = scene.add
      .particles(0, 0, 'puff', { emitting: false, lifespan: { min: 160, max: 380 }, speed: { min: 180, max: 560 }, gravityY: 700, scale: { start: 0.32, end: 0 }, tint: [0xffffff, 0xffe08a, 0xffa53d] })
      .setDepth(DEPTH.effects);
    this.addSandbags();
    this.gun = scene.add.graphics({ x: center.x, y: center.y }).setDepth(DEPTH.gun + 40);
    this.tracers = scene.add.graphics().setDepth(DEPTH.effects);
    this.blasts = new Explosions(scene, DEPTH.effects);
    this.bar = scene.add.graphics().setDepth(DEPTH.effects + 1);

    const top = center.y - (radius + 160) * TILT;
    scene.input.on('pointerdown', (pointer: Phaser.Input.Pointer, targets: unknown[]) => {
      if (targets.length > 0 || pointer.worldY < top) return;
      this.finger = pointer;
      this.target = { x: pointer.worldX, y: pointer.worldY };
      this.burst = BURST;
    });
  }

  update(delta: number): void {
    // Po powrocie do aplikacji nie nadrabiamy całej przerwy naraz.
    const seconds = Math.min(delta, 60) / 1000;
    this.time += seconds;
    this.stateAge += seconds;
    this.move(seconds);
    this.shoot(seconds);
    this.moveBullets(seconds);
    this.drawCar();
    this.drawGun(seconds);
    this.drawBar();
  }

  /** Miejsce auta na ziemi, już na ekranie. */
  private get spot(): Point {
    return { x: this.center.x + Math.cos(this.lap) * this.radius, y: this.center.y + Math.sin(this.lap) * this.radius * TILT };
  }

  /** Środek nadwozia, w który lecą pociski. */
  private get middle(): Point {
    const { x, y } = this.spot;
    return { x, y: y - (this.height + 45) * RISE };
  }

  private move(seconds: number): void {
    const turn = ((Math.PI * 2) / LAP_SECONDS) * seconds;
    this.jolt *= Math.exp(-seconds * 14);
    if (this.state === 'driving') {
      this.lap += turn * this.speed;
      // Ostrzeliwane auto ucieka, a potem się uspokaja.
      this.speed += (1 - this.speed) * Math.min(1, seconds * 0.8);
      this.addDamageSmoke();
      return;
    }
    if (this.state === 'flying') {
      this.lap += turn * 0.45;
      this.climb -= GRAVITY * seconds;
      this.height += this.climb * seconds;
      this.pitch += 6.5 * seconds;
      this.roll += 3.1 * seconds;
      const { x, y } = this.middle;
      this.blasts.fire.emitParticleAt(x, y, 1);
      if (this.height > 0) return;
      this.height = 0;
      if (this.climb < -350) {
        // Wrak odbija się raz od toru.
        this.climb *= -0.36;
        this.blasts.explode(x, this.spot.y, 0.7, 0x55565e);
        sound.crash(300);
        this.scene.cameras.main.shake(160, 0.006);
        return;
      }
      this.pitch = 0;
      this.roll = 0;
      this.set('wreck');
      this.blasts.burnWreck(x, this.spot.y - 25);
      this.addMark(this.spot, 120, 3500);
      return;
    }
    if (this.state === 'wreck') {
      if (this.stateAge > 2.7) this.dropNewCar();
      return;
    }
    this.height = Math.max(0, this.height - (this.height > 260 ? 1050 : 520) * seconds);
    if (this.height > 0) return;
    this.jolt = 10;
    this.puffs.emitParticleAt(this.spot.x, this.spot.y, 14);
    sound.bump();
    this.set('driving');
    this.speed = 0.2;
  }

  private set(state: State): void {
    this.state = state;
    this.stateAge = 0;
  }

  private addDamageSmoke(): void {
    if (this.time < this.nextPuff) return;
    this.nextPuff = this.time + 0.06;
    const { x, y } = this.middle;
    const back = this.lap - 0.3;
    this.puffs.emitParticleAt(this.center.x + Math.cos(back) * (this.radius + 14), this.center.y + Math.sin(back) * (this.radius + 14) * TILT, 1);
    const left = this.lives / LIVES;
    if (left < 0.65) this.blasts.smoke.emitParticleAt(x, y - 20, 1);
    if (left < 0.35) this.blasts.fire.emitParticleAt(x + Phaser.Math.Between(-20, 20), y - 10, 1);
  }

  private shoot(seconds: number): void {
    if (this.finger?.isDown) this.target = { x: this.finger.worldX, y: this.finger.worldY };
    else this.finger = null;
    this.recoil *= Math.exp(-seconds * 22);
    this.nextShot -= seconds;
    if (this.nextShot > 0 || (!this.finger && this.burst <= 0)) return;
    this.nextShot = SHOT_EVERY;
    this.burst--;
    this.recoil = 1;

    const { middle } = this;
    const canAim = this.state === 'driving' || this.state === 'landing';
    const isAimed = canAim && Math.hypot(middle.x - this.target.x, (middle.y - this.target.y) / TILT) < AIM;
    const to = isAimed ? middle : { x: this.target.x + Phaser.Math.Between(-24, 24), y: this.target.y + Phaser.Math.Between(-16, 16) };
    this.aim = Math.atan2((to.y - this.center.y) / TILT, to.x - this.center.x);
    this.bullets.push({ from: this.muzzle(), to, isAimed, age: 0 });
    this.dropCasing();
    sound.shot();
  }

  private moveBullets(seconds: number): void {
    this.tracers.clear();
    for (const bullet of this.bullets) {
      bullet.age += seconds;
      if (bullet.isAimed) bullet.to = this.middle;
      const { from, to } = bullet;
      const at = (t: number): Point => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
      const head = at(Math.min(1, bullet.age / BULLET_SECONDS));
      const tail = at(Math.max(0, Math.min(1, bullet.age / BULLET_SECONDS) - 0.45));
      this.tracers.lineStyle(13, 0xff9a3d, 0.45).lineBetween(tail.x, tail.y, head.x, head.y).lineStyle(5, 0xfffbe0).lineBetween(tail.x, tail.y, head.x, head.y);
      if (bullet.age >= BULLET_SECONDS) this.hit(bullet);
    }
    this.bullets = this.bullets.filter(({ age }) => age < BULLET_SECONDS);
  }

  private hit({ to, isAimed }: Bullet): void {
    if (!isAimed || (this.state !== 'driving' && this.state !== 'landing')) {
      this.puffs.emitParticleAt(to.x, to.y, 3);
      this.sparks.emitParticleAt(to.x, to.y, 2);
      this.addMark(to, 13, 1800);
      return;
    }
    this.sparks.emitParticleAt(to.x + Phaser.Math.Between(-45, 45), to.y + Phaser.Math.Between(-25, 20), 7);
    if (Math.random() < 0.5) sound.ricochet();
    this.jolt = Phaser.Math.RND.sign() * 7;
    this.speed = Math.min(1.7, this.speed + 0.09);
    this.barUntil = this.time + 1.6;
    if (--this.lives > 0) return;
    this.blowUp();
  }

  private blowUp(): void {
    const { x, y } = this.middle;
    this.set('flying');
    this.climb = 900;
    this.barUntil = 0;
    this.finger = null;
    this.burst = 0;
    this.model = carModel({ ...this.spec, ...CHARRED });
    this.blasts.explode(x, y, 1.9, Phaser.Display.Color.HexStringToColor(this.spec.color).color);
    this.scene.time.delayedCall(150, () => this.blasts.explode(x + 40, y - 40, 1.1, 0xffa53d));
    this.addMark(this.spot, 150, 5000);
    for (let i = 0; i < 4; i++) this.throwWheel(x, y);
    this.scene.cameras.main.shake(380, 0.014);
    sound.crash(700);
    buzz(160);
    this.onDestroyed();
  }

  /** Koło odlatuje, odbija się od ziemi i znika. */
  private throwWheel(x: number, y: number): void {
    const { scene } = this;
    const wheel = scene.add.graphics({ x, y }).setDepth(DEPTH.effects + 2);
    wheel.fillStyle(0x1c1d22).fillCircle(0, 0, 27).fillStyle(0xc9ced8).fillCircle(0, 0, 15).fillStyle(0x1c1d22).fillCircle(0, 0, 5).fillRect(-3, -15, 6, 30);
    const reach = Phaser.Math.RND.sign() * Phaser.Math.Between(140, 470);
    const ground = y + Phaser.Math.Between(20, 130);
    scene.tweens.add({ targets: wheel, x: x + reach, angle: reach * 4, duration: 1700, ease: 'Quad.easeOut' });
    scene.tweens.chain({
      targets: wheel,
      tweens: [
        { y: y - Phaser.Math.Between(170, 420), duration: 420, ease: 'Quad.easeOut' },
        { y: ground, duration: 460, ease: 'Quad.easeIn' },
        { y: ground - 90, duration: 230, ease: 'Quad.easeOut' },
        { y: ground, duration: 230, ease: 'Quad.easeIn' },
        { alpha: 0, duration: 360 },
      ],
      onComplete: () => wheel.destroy(),
    });
  }

  /** Po wraku zostaje dym, a z nieba spada inne auto. */
  private dropNewCar(): void {
    const { x, y } = this.spot;
    this.blasts.smoke.emitParticleAt(x, y - 30, 8);
    this.spec = Phaser.Utils.Array.GetRandom(CARS.filter(({ id }) => id !== this.spec.id));
    this.model = carModel(this.spec);
    this.lives = LIVES;
    this.lap += 0.9;
    this.height = 1500;
    this.set('landing');
  }

  /** Dziura po pocisku albo osmalona ziemia. */
  private addMark({ x, y }: Point, size: number, duration: number): void {
    const mark = this.scene.add.ellipse(x, y, size * 2, size * 2 * TILT, 0x15151a, 0.55).setDepth(DEPTH.marks);
    this.scene.tweens.add({ targets: mark, alpha: 0, delay: duration * 0.5, duration: duration * 0.5, onComplete: () => mark.destroy() });
  }

  private dropCasing(): void {
    const { scene, center } = this;
    const casing = scene.add.rectangle(center.x, center.y - 45, 13, 6, 0xffc933).setDepth(DEPTH.gun + 60);
    const side = Math.cos(this.aim) > 0 ? -1 : 1;
    scene.tweens.add({ targets: casing, x: center.x + side * Phaser.Math.Between(50, 110), angle: 500, duration: 480 });
    scene.tweens.chain({
      targets: casing,
      tweens: [
        { y: center.y - Phaser.Math.Between(90, 125), duration: 180, ease: 'Quad.easeOut' },
        { y: center.y + Phaser.Math.Between(10, 50), duration: 300, ease: 'Quad.easeIn' },
        { alpha: 0, duration: 700 },
      ],
      onComplete: () => casing.destroy(),
    });
  }

  private drawCar(): void {
    const { x, y } = this.spot;
    const depth = 1000 + y - this.center.y;
    // Auto jedzie po stycznej i lekko zarzuca tyłem.
    const angle = this.lap + Math.PI / 2 - TURN + (this.state === 'driving' ? 0.22 : 0);
    this.shadow.clear().setPosition(x, y).setDepth(DEPTH.marks + 1).setAlpha(1 / (1 + this.height / 260));
    drawShadow(this.shadow, { angle, scale: CAR_SCALE });
    this.body
      .clear()
      .setPosition(x + this.jolt, y - this.height * RISE)
      .setDepth(this.height > 0 ? DEPTH.effects - 1 : depth);
    if (this.state === 'landing') this.drawParachute();
    drawCar(this.body, this.model, { angle, pitch: this.pitch, roll: this.roll + this.jolt * 0.012, scale: CAR_SCALE });
  }

  private drawParachute(): void {
    // Tuż nad ziemią spadochron składa się nad autem.
    const open = Math.min(1, this.height / 160);
    const top = -150 - 130 * open;
    this.body.lineStyle(4, 0xffffff, 0.8);
    for (const side of [-1, -0.35, 0.35, 1]) this.body.lineBetween(side * 125 * open, top, side * 40, -50);
    this.body.fillStyle(0xe63946).slice(0, top, 135 * open, Math.PI, 0).fillPath().fillStyle(0xffffff).slice(0, top, 78 * open, Math.PI, 0).fillPath().fillStyle(0xe63946).slice(0, top, 30 * open, Math.PI, 0).fillPath();
  }

  /** Koniec lufy na ekranie. */
  private muzzle(): Point {
    return { x: this.center.x + Math.cos(this.aim) * BARREL, y: this.center.y + Math.sin(this.aim) * BARREL * TILT - GUN_HEIGHT };
  }

  private drawGun(seconds: number): void {
    // Gdy nikt nie strzela, lufa powoli śledzi auto.
    if (!this.finger && this.burst <= 0) this.aim += Phaser.Math.Angle.Wrap(this.lap - this.aim) * Math.min(1, seconds * 3);
    const [cos, sin] = [Math.cos(this.aim), Math.sin(this.aim) * TILT];
    const { gun } = this;
    const kick = this.recoil * 14;
    const at = (along: number, aside: number, up: number): Point => ({
      x: cos * (along - kick) - Math.sin(this.aim) * aside,
      y: sin * (along - kick) + Math.cos(this.aim) * TILT * aside - up,
    });
    const line = (width: number, color: number, a: Point, b: Point) => gun.lineStyle(width, color).lineBetween(a.x, a.y, b.x, b.y);
    const barrels = () => {
      for (const side of [-11, 11]) {
        line(15, 0x30343f, at(10, side, GUN_HEIGHT), at(BARREL, side, GUN_HEIGHT));
        line(5, 0x8a92a0, at(14, side, GUN_HEIGHT + 4), at(BARREL - 4, side, GUN_HEIGHT + 4));
        line(21, 0x22252c, at(BARREL - 20, side, GUN_HEIGHT), at(BARREL - 2, side, GUN_HEIGHT));
      }
    };
    gun.clear();
    // Trójnóg.
    for (const leg of [0.5, 2.6, 4.7]) line(11, 0x3c4250, { x: Math.cos(leg) * 46, y: Math.sin(leg) * 46 * TILT }, { x: 0, y: -GUN_HEIGHT + 14 });
    if (sin < 0) barrels();
    const [a, b] = [at(-34, 0, GUN_HEIGHT), at(26, 0, GUN_HEIGHT)];
    line(44, 0x4a5d34, a, b);
    line(16, 0x6f8a4c, { x: a.x, y: a.y - 9 }, { x: b.x, y: b.y - 9 });
    const box = at(-8, 34, GUN_HEIGHT - 4);
    gun.fillStyle(0x3a4a2a).fillRoundedRect(box.x - 19, box.y - 17, 38, 34, 6).fillStyle(0xffc933).fillRect(box.x - 11, box.y - 21, 22, 6);
    if (sin >= 0) barrels();
    if (this.recoil < 0.45) return;
    // Ogień z lufy.
    const flash = at(BARREL + 26, 0, GUN_HEIGHT);
    gun.fillStyle(0xff9a3d, 0.9).fillCircle(flash.x, flash.y, 34 * this.recoil).fillStyle(0xfffbe0).fillCircle(flash.x, flash.y, 20 * this.recoil);
    line(12, 0xffd23e, flash, at(BARREL + 26 + 62 * this.recoil, 0, GUN_HEIGHT));
  }

  private addSandbags(): void {
    const { scene, center } = this;
    const bags = 11;
    for (let i = 0; i < bags; i++) {
      const angle = (i / bags) * Math.PI * 2;
      const x = center.x + Math.cos(angle) * 96;
      const y = center.y + Math.sin(angle) * 96 * TILT;
      const bag = scene.add.graphics({ x, y }).setDepth(DEPTH.gun + Math.sin(angle) * 58);
      bag.fillStyle(0x000000, 0.2).fillEllipse(4, 8, 66, 30).fillStyle(0xa8874f).fillEllipse(0, -6, 62, 34).fillStyle(0xcdab6d).fillEllipse(-3, -11, 48, 18);
    }
  }

  private drawBar(): void {
    this.bar.clear();
    if (this.time > this.barUntil) return;
    const { x, y } = this.middle;
    const left = this.lives / LIVES;
    this.bar.fillStyle(0x10183a, 0.8).fillRoundedRect(x - 74, y - 108, 148, 24, 12);
    this.bar.fillStyle(left > 0.65 ? 0x5fd068 : left > 0.35 ? 0xffb347 : 0xff5a5a).fillRoundedRect(x - 69, y - 103, Math.max(14, 138 * left), 14, 7);
  }
}
