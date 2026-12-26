import * as Phaser from 'phaser';
import { t } from '../i18n';
import { isCupOver, progress, save } from '../racing/progress';
import { TRACKS } from '../racing/track';
import { COLORS } from '../theme';
import { addBackground, addButton, addText, restartOnResize } from '../ui';

/** Wybór trybu: jeden wyścig, mistrzostwa, gra we dwóch albo edytor. */
export class ModeScene extends Phaser.Scene {
  constructor() {
    super('mode');
  }

  create(): void {
    const { width, height } = this.scale;
    const x = width / 2;
    const top = 85;
    addBackground(this);
    addButton(this, x - 400, top, 220, 'Wróć', () => this.scene.start('title'), { height: 110 });
    addText(this, x, height * 0.17, 'Wyścigi', 150, { color: COLORS.title });

    const start = (mode: 'single' | 'cup' | 'duel' | 'online', scene: string) => () => {
      progress.mode = mode;
      save();
      this.scene.start(scene);
    };
    const big = { height: 190, fontSize: 88, primary: true };
    addButton(this, x, height * 0.31, 860, 'Jeden wyścig', start('single', 'garage'), big);
    addText(this, x, height * 0.31 + 140, 'Wybierz dowolną trasę', 50);
    addButton(this, x, height * 0.49, 860, 'Mistrzostwa', start('cup', 'cup'), big);
    const { cup } = progress;
    const going = cup && !isCupOver(cup);
    addText(
      this,
      x,
      height * 0.49 + 140,
      going ? t('Jedziesz dalej: wyścig {race} z {all}', { race: cup.race + 1, all: TRACKS.length }) : t('{all} wyścigów, od łatwych do trudnych', { all: TRACKS.length }),
      50,
    );
    const half = { ...big, fontSize: 60 };
    addButton(this, x - 220, height * 0.67, 420, 'Jeden telefon', start('duel', 'duel'), half);
    addButton(this, x + 220, height * 0.67, 420, 'Dwa telefony', start('online', 'online'), half);
    addText(this, x, height * 0.67 + 140, 'Gra we dwóch', 50);
    addButton(this, x, height * 0.85, 860, 'Edytor tras', () => this.scene.start('editor'), { height: 160, fontSize: 76 });
    addText(this, x, height * 0.85 + 125, 'Narysuj własną trasę', 50);
    restartOnResize(this);
  }
}
