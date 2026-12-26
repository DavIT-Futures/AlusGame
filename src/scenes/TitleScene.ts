import * as Phaser from 'phaser';
import { version } from '../../package.json';
import { PROJECT_URL } from '../links';
import { chosenCar } from '../racing/progress';
import { carTexture } from '../racing/textures';
import { COLORS, FONT } from '../theme';
import { addBackground, addButton, addText } from '../ui';
import { confirmStarted, type Update } from '../updates';

/** Ekran tytułowy z wyborem gier. */
export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title');
  }

  preload(): void {
    this.load.svg('mascot', 'mascot.svg');
  }

  create(): void {
    this.drawBackground();
    this.addTitle();
    this.addMascot();
    this.addCar();
    this.addFooter();
    this.addFireworks();

    // Po obróceniu lub zmianie rozmiaru okna układamy ekran od nowa.
    const relayout = () => this.scene.restart();
    this.scale.on(Phaser.Scale.Events.RESIZE, relayout);
    this.registry.events.on('setdata', relayout);
    this.registry.events.on('changedata-update', relayout);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, relayout);
      this.registry.events.off('setdata', relayout);
      this.registry.events.off('changedata-update', relayout);
    });

    confirmStarted();
  }

  private drawBackground(): void {
    const { width, height } = this.scale;
    addBackground(this);

    for (let i = 0; i < 60; i++) {
      const star = this.add.circle(
        Phaser.Math.Between(0, width),
        Phaser.Math.Between(0, height * 0.6),
        Phaser.Math.Between(2, 6),
        0xffffff,
        0.9,
      );
      this.tweens.add({
        targets: star,
        alpha: 0.2,
        duration: Phaser.Math.Between(900, 2500),
        delay: Phaser.Math.Between(0, 2000),
        yoyo: true,
        repeat: -1,
      });
    }

    this.add.ellipse(width * 0.15, height, width * 1.3, 1500, COLORS.hillBack);
    this.add.ellipse(width * 0.7, height, width * 1.5, 1220, COLORS.hillFront);
  }

  private addTitle(): void {
    const { width, height } = this.scale;
    const title = this.add
      .text(width / 2, height * 0.17, 'Alus Game', {
        fontFamily: FONT,
        fontSize: 200,
        fontStyle: 'bold',
        color: COLORS.title,
        stroke: COLORS.titleOutline,
        strokeThickness: 24,
      })
      .setOrigin(0.5)
      .setScale(0);
    this.tweens.add({ targets: title, scale: 1, duration: 700, ease: 'Back.easeOut' });

    addButton(this, width / 2, height * 0.17 + 240, 640, 'Wyścigi', () => this.scene.start('mode'), {
      height: 180,
      fontSize: 92,
      primary: true,
    });
  }

  private addMascot(): void {
    const { width, height } = this.scale;
    const ground = height - 510;
    const mascot = this.add.image(width / 2, ground, 'mascot').setOrigin(0.5, 1).setDepth(1).setInteractive();

    this.tweens.add({
      targets: mascot,
      scaleY: 0.97,
      duration: 900,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });

    let jumping = false;
    mascot.on('pointerdown', () => {
      if (jumping) return;
      jumping = true;
      this.tweens.add({
        targets: mascot,
        y: ground - 170,
        duration: 260,
        ease: 'Quad.easeOut',
        yoyo: true,
        onComplete: () => (jumping = false),
      });
    });
  }

  /** Autko z garażu jeździ po rondzie dookoła maskotki. */
  private addCar(): void {
    const { width, height } = this.scale;
    const center = { x: width / 2, y: height - 530 };
    const radius = 400;
    // Spłaszczenie koła daje wrażenie, że droga leży na ziemi.
    const flat = 0.27;
    this.add
      .graphics({ x: center.x, y: center.y })
      .setScale(1, flat)
      .lineStyle(170, 0x565b66)
      .strokeCircle(0, 0, radius)
      .lineStyle(8, 0xffffff, 0.5)
      .strokeCircle(0, 0, radius);

    const car = this.add.image(0, 0, carTexture(this, chosenCar())).setScale(0.62);
    const holder = this.add.container(center.x, center.y, [car]).setScale(1, 0.5);
    const lap = { angle: 0 };
    this.tweens.add({
      targets: lap,
      angle: Math.PI * 2,
      duration: 5200,
      repeat: -1,
      onUpdate: () => {
        const { angle } = lap;
        car.setPosition(Math.cos(angle) * radius, (Math.sin(angle) * radius * flat) / 0.5).setRotation(angle + Math.PI);
        // Z tyłu ronda auto chowa się za maskotką.
        holder.setDepth(Math.sin(angle) > 0 ? 2 : 0.5);
      },
    });
  }

  /** Po dotknięciu nieba startuje z ziemi rakieta i tam wybucha. Co jakiś czas startują też same. */
  private addFireworks(): void {
    const { width, height } = this.scale;
    addText(this, width / 2, height * 0.17 + 385, 'Dotknij nieba!', 52, { color: COLORS.title });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer, targets: unknown[]) => {
      if (targets.length === 0) this.launchRocket(pointer.worldX, Math.min(pointer.worldY, height * 0.6));
    });
    const launch = () => {
      const side = Phaser.Math.RND.sign();
      this.launchRocket(width / 2 + side * Phaser.Math.Between(180, 440), height * Phaser.Math.FloatBetween(0.06, 0.45));
    };
    this.time.delayedCall(700, launch);
    this.time.addEvent({ delay: 2600, loop: true, callback: launch });
  }

  private launchRocket(x: number, y: number): void {
    const { width, height } = this.scale;
    const start = { x: x + (width / 2 - x) * 0.25, y: height - 560 };
    const color = Phaser.Utils.Array.GetRandom(COLORS.fireworks);
    const body = this.add
      .graphics()
      .fillStyle(0xffb347)
      .fillTriangle(-11, 34, 11, 34, 0, 74)
      .fillStyle(color)
      .fillTriangle(-26, 38, 26, 38, 0, 0)
      .fillStyle(0xffffff)
      .fillRoundedRect(-13, -34, 26, 70, 8)
      .fillStyle(color)
      .fillTriangle(-17, -30, 17, -30, 0, -66);
    const rocket = this.add
      .container(start.x, start.y, [body])
      .setDepth(0.4)
      .setRotation(Math.atan2(y - start.y, x - start.x) + Math.PI / 2);

    let nextSmoke = 0;
    this.tweens.add({
      targets: rocket,
      x,
      y,
      duration: 500 + (start.y - y) * 0.45,
      ease: 'Sine.easeIn',
      onUpdate: () => {
        if (this.time.now < nextSmoke) return;
        nextSmoke = this.time.now + 35;
        const smoke = this.add.circle(rocket.x, rocket.y + 60, 13, 0xffd9a0, 0.8).setDepth(0.3);
        this.tweens.add({ targets: smoke, alpha: 0, scale: 2, duration: 600, onComplete: () => smoke.destroy() });
      },
      onComplete: () => {
        rocket.destroy();
        this.explode(x, y, color);
      },
    });
  }

  private explode(x: number, y: number, color: number): void {
    const sparks = 28;
    for (let i = 0; i < sparks; i++) {
      const angle = (i / sparks) * Math.PI * 2;
      const distance = Phaser.Math.Between(140, 300);
      const spark = this.add.star(x, y, 5, 15, 34, i % 3 ? color : 0xffffff);
      this.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * distance,
        // Iskry na końcu lekko opadają.
        y: y + Math.sin(angle) * distance + 60,
        angle: 180,
        scale: { from: 1, to: 0.3, ease: 'Quad.easeIn' },
        alpha: { from: 1, to: 0, ease: 'Cubic.easeIn' },
        duration: Phaser.Math.Between(800, 1300),
        ease: 'Quad.easeOut',
        onComplete: () => spark.destroy(),
      });
    }
  }

  private addFooter(): void {
    const { width, height } = this.scale;
    const open = (url: string) => () => window.open(url, '_blank', 'noopener');
    addButton(this, width / 2 - 245, height - 320, 460, 'Strona projektu', open(PROJECT_URL));
    addButton(this, width / 2 + 245, height - 320, 460, 'Autor', () => this.scene.start('credits'));

    const update = this.registry.get('update') as Update | undefined;
    if (update) {
      addButton(this, width / 2, height - 165, 950, `Jest nowa wersja ${update.version}! Dotknij`, update.apply);
      return;
    }
    this.add
      .text(width / 2, height - 190, `Wersja ${version}`, {
        fontFamily: FONT,
        fontSize: 48,
        fontStyle: 'bold',
        color: COLORS.titleOutline,
      })
      .setOrigin(0.5);
  }
}
