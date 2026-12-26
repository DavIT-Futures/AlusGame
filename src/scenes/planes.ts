import * as Phaser from 'phaser';
import { progress, save } from '../racing/progress';
import { sound } from '../racing/sound';
import { COLORS } from '../theme';
import { addText } from '../ui';

/** Mini gra na ekranie tytułowym: rakiety kontra samoloty. */

interface Plane {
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

interface Rocket {
  image: Phaser.GameObjects.Container;
  color: number;
  target: { x: number; y: number };
  /** Samolot, w który gracz trafił palcem. Rakieta leci za nim. */
  plane: Plane | null;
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
  private rockets: Rocket[] = [];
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
    for (const rocket of [...this.rockets]) this.moveRocket(rocket, seconds);
  }

  private message(): string {
    if (this.score === 0) return progress.planes ? `Zestrzel samoloty! Rekord: ${progress.planes}` : 'Zestrzel samoloty!';
    return `Zestrzelone: ${this.score}   Rekord: ${progress.planes}`;
  }

  private addPlane(): void {
    const { scene } = this;
    const { width } = scene.scale;
    const direction = Phaser.Math.RND.sign();
    const [from, to] = Phaser.Utils.Array.GetRandom(this.lanes as [number, number][]);
    const height = Phaser.Math.Between(from, to);
    const color = Phaser.Utils.Array.GetRandom(PLANE_COLORS);
    const propeller = scene.add.ellipse(83, 2, 9, 66, 0xffffff, 0.75);
    const image = scene.add
      .container(direction > 0 ? -140 : width + 140, height, [this.drawPlane(color), propeller])
      .setDepth(DEPTH.sky)
      .setScale(direction, 1);
    // Z każdym trafieniem kolejne samoloty lecą trochę szybciej.
    const speed = direction * (Phaser.Math.Between(170, 260) + Math.min(this.score, 40) * 8);
    this.planes.push({ image, propeller, speed, height, color, falling: false, fallSpeed: 0, nextSmoke: 0 });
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
      const { width } = this.scene.scale;
      if (image.x < -150 || image.x > width + 150) this.replace(plane);
      return;
    }

    plane.fallSpeed += 620 * seconds;
    image.y += plane.fallSpeed * seconds;
    image.rotation += Math.sign(plane.speed) * 2.6 * seconds;
    if (now > plane.nextSmoke) {
      plane.nextSmoke = now + 45;
      this.smoke(image.x, image.y, 0x3a3d47, 20);
    }
    if (image.y < this.ground) return;
    sound.crash(300);
    this.burst(image.x, image.y, 0xff8c2b, 16, 150);
    for (let i = 0; i < 6; i++) this.smoke(image.x + Phaser.Math.Between(-50, 50), image.y + Phaser.Math.Between(-30, 20), 0x3a3d47, 30);
    this.replace(plane);
  }

  private replace(plane: Plane): void {
    plane.image.destroy();
    this.planes = this.planes.filter((other) => other !== plane);
    this.scene.time.delayedCall(Phaser.Math.Between(300, 1200), () => this.addPlane());
  }

  private shoot(x: number, y: number): void {
    if (this.rockets.length >= MAX_ROCKETS) return;
    this.started = true;
    const near = (plane: Plane) => Math.hypot(plane.image.x - x, plane.image.y - y);
    const plane = this.planes.filter((p) => !p.falling && near(p) < AIM).sort((a, b) => near(a) - near(b))[0] ?? null;
    sound.jump();
    this.launch(x, y, plane);
  }

  /** Rakieta startuje z ziemi. */
  private launch(x: number, y: number, plane: Plane | null): void {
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
    this.rockets.push({ image, color, target: { x, y }, plane, speed: 700, nextSmoke: 0 });
  }

  private moveRocket(rocket: Rocket, seconds: number): void {
    const { image, target } = rocket;
    if (rocket.plane && !rocket.plane.falling && rocket.plane.image.active) {
      target.x = rocket.plane.image.x;
      target.y = rocket.plane.image.y;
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
      this.smoke(image.x - Math.cos(angle) * 60, image.y - Math.sin(angle) * 60, 0xffd9a0, 13);
    }
    const hit = this.started && this.planes.find((p) => !p.falling && Math.hypot(p.image.x - image.x, p.image.y - image.y) < HIT);
    if (!hit && distance > move) return;

    this.burst(image.x, image.y, rocket.color, 24, 260);
    image.destroy();
    this.rockets = this.rockets.filter((other) => other !== rocket);
    if (hit) this.shootDown(hit);
  }

  private shootDown(plane: Plane): void {
    plane.falling = true;
    plane.fallSpeed = -120;
    plane.speed *= 0.7;
    plane.propeller.setVisible(false);
    this.score++;
    if (this.score > progress.planes) {
      progress.planes = this.score;
      save();
    }
    sound.crash(500);
    sound.coin();
    this.label.setText(this.message());
    this.scene.tweens.add({ targets: this.label, scale: { from: 1.25, to: 1 }, duration: 250 });
    this.addPilot(plane.image.x, plane.image.y);
  }

  /** Pilot zawsze zdąży wyskoczyć na spadochronie. */
  private addPilot(x: number, y: number): void {
    const color = Phaser.Utils.Array.GetRandom(COLORS.fireworks);
    const canopy = this.scene.add
      .graphics()
      .lineStyle(3, 0xffffff, 0.8)
      .lineBetween(-42, -58, 0, 0)
      .lineBetween(42, -58, 0, 0)
      .lineBetween(0, -58, 0, 0)
      .fillStyle(color)
      .slice(0, -56, 46, Math.PI, 0)
      .fillPath()
      .fillStyle(0xffffff)
      .slice(0, -56, 16, Math.PI, 0)
      .fillPath()
      .fillStyle(0x2456c9)
      .fillRoundedRect(-9, 6, 18, 28, 6)
      .fillStyle(0x7a4a22)
      .fillCircle(0, 0, 12);
    const pilot = this.scene.add.container(x, y, [canopy]).setDepth(DEPTH.sky).setScale(0.3);
    this.scene.tweens.add({ targets: pilot, scale: 1, duration: 500, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: pilot, angle: { from: -12, to: 12 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.scene.tweens.add({
      targets: pilot,
      y: Math.max(y + 60, this.ground + 10),
      duration: 1200 + Math.max(0, this.ground - y) * 5,
      onComplete: () => {
        this.scene.tweens.killTweensOf(pilot);
        this.scene.tweens.add({ targets: pilot, alpha: 0, duration: 500, onComplete: () => pilot.destroy() });
      },
    });
  }

  private smoke(x: number, y: number, color: number, radius: number): void {
    const puff = this.scene.add.circle(x, y, radius, color, 0.75).setDepth(DEPTH.smoke);
    this.scene.tweens.add({ targets: puff, alpha: 0, scale: 2, duration: 650, onComplete: () => puff.destroy() });
  }

  private burst(x: number, y: number, color: number, sparks: number, reach: number): void {
    for (let i = 0; i < sparks; i++) {
      const angle = (i / sparks) * Math.PI * 2;
      const distance = reach * Phaser.Math.FloatBetween(0.5, 1.1);
      const spark = this.scene.add.star(x, y, 5, 13, 30, i % 3 ? color : 0xffffff).setDepth(DEPTH.sky);
      this.scene.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * distance,
        // Iskry na końcu lekko opadają.
        y: y + Math.sin(angle) * distance + 60,
        angle: 180,
        scale: { from: 1, to: 0.3, ease: 'Quad.easeIn' },
        alpha: { from: 1, to: 0, ease: 'Cubic.easeIn' },
        duration: Phaser.Math.Between(600, 1000),
        ease: 'Quad.easeOut',
        onComplete: () => spark.destroy(),
      });
    }
  }
}
