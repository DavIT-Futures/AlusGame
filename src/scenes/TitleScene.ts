import * as Phaser from 'phaser';
import { t } from '../i18n';
import { version } from '../../package.json';
import { PROJECT_URL } from '../links';
import { TILT } from '../racing/iso';
import { itemTextures } from '../racing/textures';
import { COLORS, FONT } from '../theme';
import { addBackground, addButton, addStudioLink } from '../ui';
import { PlaneGame } from './planes';
import { TitleCar } from './titleCar';
import { confirmStarted, type Update } from '../updates';

/** Ekran tytułowy z wyborem gier. */
export class TitleScene extends Phaser.Scene {
  private planes!: PlaneGame;
  private car!: TitleCar;

  constructor() {
    super('title');
  }

  create(): void {
    this.drawBackground();
    this.addTitle();
    this.addCar();
    this.addFooter();
    this.planes = new PlaneGame(this);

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

  override update(_time: number, delta: number): void {
    this.planes.update(delta);
    this.car.update(delta);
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

    this.add.ellipse(width * 0.1, height, width * 1.5, 2150, COLORS.hillBack);
    this.add.ellipse(width * 0.62, height, width * 1.9, 1900, COLORS.hillFront);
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

  /** Autko z garażu jeździ w kółko po torze na łące. */
  private addCar(): void {
    const { width, height } = this.scale;
    const center = { x: width / 2, y: height - 690 };
    const radius = 345;
    itemTextures(this);

    const ring = (color: number, r: number) => this.add.ellipse(center.x, center.y, r * 2, r * 2 * TILT, color).setDepth(1);
    ring(0x278a68, radius + 150);
    ring(0xffffff, radius + 112);
    this.addKerb(center, radius + 106);
    ring(0x565b66, radius + 96);
    this.addDashes(center, radius);
    ring(0xffffff, radius - 96);
    this.addKerb(center, radius - 102);
    ring(COLORS.hillFront, radius - 112);

    const plants = [[-width * 0.46, -200, 0.8], [width * 0.45, -165, 0.8]] as const;
    for (const [x, y, scale] of plants) {
      this.add.image(center.x + x, center.y + y, 'item-tree').setOrigin(0.5, 0.88).setScale(scale).setDepth(1000 + y);
    }

    this.car = new TitleCar(this, center, radius, () => this.planes.addPoint());
  }

  private addKerb(center: { x: number; y: number }, radius: number): void {
    const kerb = this.add.graphics({ x: center.x, y: center.y }).setDepth(1);
    const parts = 40;
    kerb.lineStyle(13, 0xe63946);
    for (let k = 0; k < parts; k += 2) kerb.strokePoints(this.arc(radius, k / parts, (k + 1) / parts));
  }

  private addDashes(center: { x: number; y: number }, radius: number): void {
    const line = this.add.graphics({ x: center.x, y: center.y }).setDepth(1);
    line.lineStyle(7, 0xf5f5f5);
    for (let k = 0; k < 24; k++) line.strokePoints(this.arc(radius, k / 24, (k + 0.5) / 24));
  }

  private arc(radius: number, from: number, to: number): Phaser.Math.Vector2[] {
    return [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const angle = (from + (to - from) * t) * Math.PI * 2;
      return new Phaser.Math.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius * TILT);
    });
  }

  private addFooter(): void {
    const { width, height } = this.scale;
    const open = (url: string) => () => window.open(url, '_blank', 'noopener');
    addButton(this, width / 2 - 365, height - 320, 290, 'Opcje', () => this.scene.start('options'));
    addButton(this, width / 2 - 55, height - 320, 290, 'Autorzy', () => this.scene.start('credits'));
    addButton(this, width / 2 + 308, height - 320, 396, 'Strona projektu', open(PROJECT_URL), { fontSize: 46 });

    addStudioLink(this, width / 2, height - 50, COLORS.titleOutline);

    const update = this.registry.get('update') as Update | undefined;
    if (update) {
      addButton(this, width / 2, height - 165, 950, t('Jest nowa wersja {version}! Dotknij', { version: update.version }), update.apply);
      return;
    }
    this.add
      .text(width / 2, height - 170, t('Wersja {version}', { version }), {
        fontFamily: FONT,
        fontSize: 48,
        fontStyle: 'bold',
        color: COLORS.titleOutline,
      })
      .setOrigin(0.5);
  }
}
