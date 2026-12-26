import * as Phaser from 'phaser';
import { t } from '../i18n';
import { version } from '../../package.json';
import { addTurntable } from '../racing/carView';
import { chosenCar } from '../racing/progress';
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
    addTurntable(this, x, height * 0.34, chosenCar(), 4);
    const lines: [string, number, string][] = [
      ['Alus Game', 130, COLORS.title],
      ['Autor', 52, COLORS.text],
      ['Aluś', 110, COLORS.title],
      ['Pomysł na grę', 52, COLORS.text],
      [t('Wersja {version}', { version }), 48, COLORS.text],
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
