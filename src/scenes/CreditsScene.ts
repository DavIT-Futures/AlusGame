import * as Phaser from 'phaser';
import { version } from '../../package.json';
import { COLORS } from '../theme';
import { addBackground, addButton, addText, restartOnResize } from '../ui';

/** Kto zrobił grę. */
export class CreditsScene extends Phaser.Scene {
  constructor() {
    super('credits');
  }

  create(): void {
    const { width, height } = this.scale;
    const x = width / 2;
    addBackground(this);
    this.add.image(x, height * 0.3, 'mascot').setScale(0.8);
    const lines: [string, number, string][] = [
      ['Alus Game', 130, COLORS.title],
      ['Autor', 52, COLORS.text],
      ['Aluś', 110, COLORS.title],
      ['Pomysł na grę', 52, COLORS.text],
      [`Wersja ${version}`, 48, COLORS.text],
    ];
    let y = height * 0.53;
    for (const [text, size, color] of lines) {
      addText(this, x, y, text, size, { color });
      y += size === 130 ? 150 : 115;
    }
    addButton(this, x, height - 260, 500, 'Wróć', () => this.scene.start('title'), { height: 150, fontSize: 70, primary: true });
    restartOnResize(this);
  }
}
