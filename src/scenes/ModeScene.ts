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
    addText(this, x, height * 0.22, 'Wyścigi', 150, { color: COLORS.title });

    const start = (mode: 'single' | 'cup', scene: string) => () => {
      progress.mode = mode;
      save();
      this.scene.start(scene);
    };
    const big = { height: 230, fontSize: 96, primary: true };
    addButton(this, x, height * 0.38, 860, 'Jeden wyścig', start('single', 'garage'), big);
    addText(this, x, height * 0.38 + 165, 'Wybierz dowolną trasę', 50);
    addButton(this, x, height * 0.58, 860, 'Mistrzostwa', start('cup', 'cup'), big);
    const { cup } = progress;
    const going = cup && !isCupOver(cup);
    addText(
      this,
      x,
      height * 0.58 + 165,
      going ? t('Jedziesz dalej: wyścig {race} z {all}', { race: cup.race + 1, all: TRACKS.length }) : t('{all} wyścigów, od łatwych do trudnych', { all: TRACKS.length }),
      50,
    );
    addButton(this, x, height * 0.78, 860, 'Edytor tras', () => this.scene.start('editor'), { height: 190, fontSize: 84 });
    addText(this, x, height * 0.78 + 145, 'Narysuj własną trasę', 50);
    restartOnResize(this);
  }
}
