import * as Phaser from 'phaser';
import { version } from '../../package.json';
import { PROJECT_URL, PUBLISHER_URL } from '../links';
import { COLORS, FONT } from '../theme';
import { confirmStarted, type Update } from '../updates';

/** Ekran tytułowy. Tu pojawi się wybór gier. */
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
    this.add
      .graphics()
      .fillGradientStyle(COLORS.skyTop, COLORS.skyTop, COLORS.skyBottom, COLORS.skyBottom)
      .fillRect(0, 0, width, height);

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

    this.add
      .text(width / 2, height * 0.17 + 165, 'Pierwsza gra już wkrótce!', {
        fontFamily: FONT,
        fontSize: 64,
        fontStyle: 'bold',
        color: COLORS.text,
      })
      .setOrigin(0.5);
  }

  private addMascot(): void {
    const { width, height } = this.scale;
    const ground = height - 510;
    const mascot = this.add.image(width / 2, ground, 'mascot').setOrigin(0.5, 1).setInteractive();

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

  /** Dotknięcie nieba albo wzgórz wystrzeliwuje fajerwerk. Pierwszy startuje sam na powitanie. */
  private addFireworks(): void {
    const { width, height } = this.scale;
    this.add
      .text(width / 2, height * 0.17 + 255, 'Dotknij nieba!', {
        fontFamily: FONT,
        fontSize: 52,
        fontStyle: 'bold',
        color: COLORS.title,
      })
      .setOrigin(0.5);

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer, targets: unknown[]) => {
      if (targets.length === 0) this.launchFirework(pointer.worldX, pointer.worldY);
    });
    this.time.delayedCall(900, () => this.launchFirework(width * 0.75, height * 0.4));
  }

  private launchFirework(x: number, y: number): void {
    const sparks = 28;
    const color = Phaser.Utils.Array.GetRandom(COLORS.fireworks);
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
    this.addButton(width / 2 - 245, height - 320, 460, 'Strona projektu', open(PROJECT_URL));
    this.addButton(width / 2 + 245, height - 320, 460, 'DavIT Futures', open(PUBLISHER_URL));

    const update = this.registry.get('update') as Update | undefined;
    if (update) {
      this.addButton(width / 2, height - 165, 950, `Jest nowa wersja ${update.version}! Dotknij`, update.apply);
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

  private addButton(x: number, y: number, width: number, label: string, onPress: () => void): void {
    const height = 130;
    const background = this.add
      .graphics()
      .fillStyle(COLORS.button)
      .fillRoundedRect(-width / 2, -height / 2, width, height, 40)
      .lineStyle(6, COLORS.buttonBorder)
      .strokeRoundedRect(-width / 2, -height / 2, width, height, 40);
    const text = this.add
      .text(0, 4, label, { fontFamily: FONT, fontSize: 52, fontStyle: 'bold', color: COLORS.text })
      .setOrigin(0.5);

    const button = this.add.container(x, y, [background, text]).setSize(width, height).setInteractive();
    button.on('pointerdown', () => button.setScale(0.95));
    button.on('pointerout', () => button.setScale(1));
    button.on('pointerup', () => {
      // Przycisk działa tylko wtedy, gdy dotknięcie zaczęło się na tym przycisku.
      if (button.scale === 1) return;
      button.setScale(1);
      onPress();
    });
  }
}
