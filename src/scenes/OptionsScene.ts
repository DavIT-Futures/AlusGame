import * as Phaser from 'phaser';
import { progress, save, type Settings } from '../racing/progress';
import { buzz, sound } from '../racing/sound';
import { COLORS } from '../theme';
import { addBackground, addButton, addText, restartOnResize, safeArea } from '../ui';

interface Choice<T> {
  label: string;
  value: T;
}

/** Język, jednostki prędkości, tempo gry, dźwięk, wibracje i duch. */
export class OptionsScene extends Phaser.Scene {
  constructor() {
    super('options');
  }

  create(): void {
    const { width, height } = this.scale;
    const x = width / 2;
    const top = safeArea(this).top + 85;
    addBackground(this);
    addButton(this, x - 400, top, 220, 'Wróć', () => this.scene.start('title'), { height: 110 });
    addText(this, x, top + 5, 'Opcje', 100, { color: COLORS.title });

    const first = height * 0.145;
    const gap = Math.min(320, height * 0.135);
    this.addSetting(first, 'Język', 'language', [{ label: 'Polski', value: 'pl' }, { label: 'English', value: 'en' }]);
    this.addSetting(first + gap, 'Prędkościomierz', 'units', [{ label: 'km/h', value: 'kmh' }, { label: 'mph', value: 'mph' }]);
    this.addSetting(first + gap * 2, 'Tempo gry', 'tempo', [
      { label: 'Wolne', value: 'slow' }, { label: 'Normalne', value: 'normal' }, { label: 'Szybkie', value: 'fast' },
    ]);
    this.addChoices(first + gap * 3, 'Dźwięk', !progress.muted, [{ label: 'Włączony', value: true }, { label: 'Wyłączony', value: false }], () => {
      sound.toggle();
      sound.beep();
    });
    this.addSetting(first + gap * 4, 'Wibracje', 'vibration', [{ label: 'Włączone', value: true }, { label: 'Wyłączone', value: false }]);
    this.addSetting(first + gap * 5, 'Duch najlepszego przejazdu', 'ghost', [{ label: 'Włączony', value: true }, { label: 'Wyłączony', value: false }]);
    restartOnResize(this);
  }

  private addSetting<K extends keyof Settings>(y: number, title: string, key: K, choices: Choice<Settings[K]>[]): void {
    this.addChoices(y, title, progress[key] as Settings[K], choices, (value) => {
      Object.assign(progress, { [key]: value });
      save();
      if (key === 'vibration') buzz(60);
    });
  }

  private addChoices<T>(y: number, title: string, current: T, choices: Choice<T>[], choose: (value: T) => void): void {
    const x = this.scale.width / 2;
    addText(this, x, y, title, 68, { color: COLORS.title });
    const width = 1000 / choices.length;
    choices.forEach(({ label, value }, i) => {
      const press = () => {
        if (value !== current) choose(value);
        this.scene.restart();
      };
      addButton(this, x + (i - (choices.length - 1) / 2) * width, y + 125, width - 25, label, press, { height: 140, fontSize: 58, selected: value === current });
    });
  }
}
