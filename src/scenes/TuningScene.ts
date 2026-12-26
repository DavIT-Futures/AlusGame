import * as Phaser from 'phaser';
import { addTurntable } from '../racing/carView';
import { chosenCar, chosenModel, progress, save } from '../racing/progress';
import { sound } from '../racing/sound';
import { itemTextures } from '../racing/textures';
import { PAINTS, UPGRADE_PRICES, UPGRADES, type UpgradeId } from '../racing/tuning';
import { COLORS } from '../theme';
import { addBackground, addButton, addText, onTap, restartOnResize, safeArea } from '../ui';

/** Ulepszanie i malowanie wybranego auta. */
export class TuningScene extends Phaser.Scene {
  constructor() {
    super('tuning');
  }

  create(): void {
    const { width, height } = this.scale;
    const area = safeArea(this);
    const x = width / 2;
    const top = area.top + 85;
    // Na wysokich ekranach wiersze są luźniejsze.
    const spare = Math.max(0, height - area.top - area.bottom - 1880);
    itemTextures(this);
    addBackground(this);

    addButton(this, x - 400, top, 220, 'Wróć', () => this.scene.start('garage'), { height: 110 });
    addText(this, x, top + 5, 'Tuning', 100, { color: COLORS.title });
    this.add.image(x + 370, top, 'item-coin').setScale(0.8);
    addText(this, x + 412, top + 3, String(progress.coins), 60, { color: COLORS.title }).setOrigin(0, 0.5);

    const carY = top + 330 + spare * 0.2;
    this.add.ellipse(x, carY - 15, 620, 280, 0xffffff, 0.12);
    addTurntable(this, x, carY, chosenCar(), 3.4);
    addText(this, x, carY + 190, chosenModel().name, 72);
    this.addPaints(x, carY + 300 + spare * 0.1);

    const rows = carY + 460 + spare * 0.2;
    const rowHeight = 190 + (spare * 0.5) / UPGRADES.length;
    UPGRADES.forEach((upgrade, i) => this.addUpgrade(x, rows + i * rowHeight, upgrade));
    restartOnResize(this);
  }

  private addPaints(x: number, y: number): void {
    const model = chosenModel();
    const current = chosenCar().color;
    const paints = [...new Set([model.color, ...PAINTS])];
    paints.forEach((paint, i) => {
      const chosen = paint === current;
      const dot = this.add
        .circle(0, 0, chosen ? 40 : 34, Phaser.Display.Color.HexStringToColor(paint).color)
        .setStrokeStyle(chosen ? 9 : 4, chosen ? COLORS.accent : 0xffffff);
      const button = this.add.container(x + (i - (paints.length - 1) / 2) * 92, y, [dot]).setSize(90, 110).setInteractive();
      onTap(button, () => {
        progress.paint[model.id] = paint;
        save();
        this.scene.restart();
      });
    });
  }

  private addUpgrade(x: number, y: number, { id, name, effect }: (typeof UPGRADES)[number]): void {
    const level = progress.tuning[chosenModel().id]?.[id] ?? 0;
    const price = UPGRADE_PRICES[level];
    this.add.graphics().fillStyle(COLORS.button, 0.85).fillRoundedRect(x - 510, y - 82, 1020, 164, 36);
    addText(this, x - 475, y - 28, name, 62, { color: COLORS.title }).setOrigin(0, 0.5);
    addText(this, x - 475, y + 38, effect, 38).setOrigin(0, 0.5);
    UPGRADE_PRICES.forEach((_, i) => {
      this.add
        .graphics()
        .fillStyle(i < level ? COLORS.accent : 0x000000, i < level ? 1 : 0.4)
        .fillRoundedRect(x + 10 + i * 62, y - 34, 48, 68, 12);
    });
    if (price === undefined) {
      addText(this, x + 355, y + 4, 'Najlepsze!', 56, { color: COLORS.title });
      return;
    }
    const enough = progress.coins >= price;
    const button = addButton(this, x + 355, y, 280, String(price), () => this.buy(id, price), { height: 124, fontSize: 68, primary: enough });
    button.add(this.add.image(-95, -2, 'item-coin').setScale(0.75));
    if (!enough) button.setAlpha(0.55);
  }

  private buy(id: UpgradeId, price: number): void {
    if (progress.coins < price) return;
    const car = chosenModel().id;
    const tuning = (progress.tuning[car] ??= {});
    progress.coins -= price;
    tuning[id] = (tuning[id] ?? 0) + 1;
    save();
    sound.pickup();
    this.scene.restart();
  }
}
