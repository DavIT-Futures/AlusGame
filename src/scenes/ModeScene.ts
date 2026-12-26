import * as Phaser from 'phaser';
import { t } from '../i18n';
import { isCupOver, progress, save } from '../racing/progress';
import { TRACKS } from '../racing/track';
import { COLORS } from '../theme';
import { addBackground, addButton, addText, restartOnResize, safeArea } from '../ui';

/** Wybór trybu: jeden wyścig albo mistrzostwa. */
export class ModeScene extends Phaser.Scene {
  constructor() {
    super('mode');
  }

  create(): void {
    const { width, height } = this.scale;
    const x = width / 2;
    const top = safeArea(this).top + 85;
    addBackground(this);
    addButton(this, x - 400, top, 220, 'Wróć', () => this.scene.start('title'), { height: 110 });
    addText(this, x, height * 0.24, 'Wyścigi', 150, { color: COLORS.title });

    const start = (mode: 'single' | 'cup', scene: string) => () => {
      progress.mode = mode;
      save();
      this.scene.start(scene);
    };
    const big = { height: 230, fontSize: 96, primary: true };
    addButton(this, x, height * 0.42, 860, 'Jeden wyścig', start('single', 'garage'), big);
    addText(this, x, height * 0.42 + 165, 'Wybierz dowolną trasę', 50);
    addButton(this, x, height * 0.64, 860, 'Mistrzostwa', start('cup', 'cup'), big);
    const { cup } = progress;
    const going = cup && !isCupOver(cup);
    addText(
      this,
      x,
      height * 0.64 + 165,
      going ? t('Jedziesz dalej: wyścig {race} z {all}', { race: cup.race + 1, all: TRACKS.length }) : t('{all} wyścigów, od łatwych do trudnych', { all: TRACKS.length }),
      50,
    );
    restartOnResize(this);
  }
}
