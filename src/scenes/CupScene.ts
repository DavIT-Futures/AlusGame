import * as Phaser from 'phaser';
import { t } from '../i18n';
import { RIVALS } from '../racing/cars';
import { LEVELS } from '../racing/levels';
import { chosenCar, chosenTrack, CUP_POINTS, cupPlace, cupPrize, isCupOver, progress, startCup, type Cup } from '../racing/progress';
import { addCarView } from '../racing/carView';
import { itemTextures } from '../racing/textures';
import { TRACKS } from '../racing/track';
import { COLORS } from '../theme';
import { addBackground, addButton, addText, restartOnResize, safeArea } from '../ui';

/** Mistrzostwa: start, tabela między wyścigami i zakończenie. */
export class CupScene extends Phaser.Scene {
  private choosing = false;

  constructor() {
    super('cup');
  }

  init(data: { choosing?: boolean }): void {
    this.choosing = data.choosing ?? false;
  }

  create(): void {
    const x = this.scale.width / 2;
    const top = safeArea(this).top + 85;
    itemTextures(this);
    addBackground(this);
    addButton(this, x - 400, top, 220, 'Wróć', () => this.scene.start('mode'), { height: 110 });
    addText(this, x + 60, top + 5, 'Mistrzostwa', 100, { color: COLORS.title });

    const { cup } = progress;
    if (!cup || this.choosing) this.addLevels(x);
    else this.addTable(x, cup);
    restartOnResize(this);
  }

  private addLevels(x: number): void {
    const { height } = this.scale;
    addText(this, x, height * 0.24, t('{all} wyścigów po kolei.\nZa miejsca dostajesz {points} punktów.', { all: TRACKS.length, points: CUP_POINTS.join(', ') }), 54);
    addText(this, x, height * 0.38, 'Wybierz poziom', 76, { color: COLORS.title });
    LEVELS.forEach((level, i) => {
      const y = height * 0.48 + i * 260;
      const start = () => {
        startCup(level);
        this.scene.start('garage');
      };
      addButton(this, x, y, 760, level.name, start, { height: 150, fontSize: 76, primary: i === 0 });
      addText(this, x, y + 112, level.hint, 44);
    });
  }

  private addTable(x: number, cup: Cup): void {
    const { height } = this.scale;
    const over = isCupOver(cup);
    const place = cupPlace(cup);
    const headline = over ? (place === 1 ? 'Jesteś mistrzem!' : t('Koniec! {place}. miejsce', { place })) : t('Po {race} z {all} wyścigów', { race: cup.race, all: TRACKS.length });
    addText(this, x, height * 0.2, headline, over ? 100 : 70, { color: over ? COLORS.title : COLORS.text });

    const rows = [chosenCar(), ...RIVALS]
      .map((car, i) => ({ car, points: cup.points[i]!, mine: i === 0 }))
      .sort((a, b) => b.points - a.points || Number(b.mine) - Number(a.mine));
    rows.forEach(({ car, points, mine }, i) => {
      const y = height * 0.3 + i * 190;
      this.add
        .graphics()
        .fillStyle(mine ? COLORS.accent : COLORS.button, mine ? 1 : 0.9)
        .fillRoundedRect(x - 480, y - 82, 960, 164, 40);
      const color = mine ? COLORS.titleOutline : COLORS.text;
      addText(this, x - 410, y + 5, `${i + 1}.`, 80, { color });
      addCarView(this, x - 260, y + 22, car, 1.05, -Math.PI / 4 + 0.3);
      addText(this, x - 130, y + 5, mine ? 'Ty' : car.name, 58, { color }).setOrigin(0, 0.5);
      addText(this, x + 430, y + 5, String(points), 80, { color }).setOrigin(1, 0.5);
    });

    const y = height * 0.3 + 800;
    const main = { height: 180, fontSize: 86, primary: true };
    const restart = () => this.scene.restart({ choosing: true });
    if (over) {
      this.add.image(x - 70, y, 'item-coin').setScale(1.1);
      addText(this, x, y + 4, `+${cupPrize(cup)}`, 84, { color: COLORS.title }).setOrigin(0, 0.5);
      addButton(this, x, y + 200, 820, 'Nowe mistrzostwa', restart, main);
      return;
    }
    const next = chosenTrack();
    addText(this, x, y, t('Teraz: {track} ({surface})', { track: t(next.name), surface: t(next.surface.name) }), 58);
    addButton(this, x, y + 170, 820, 'Dalej', () => this.scene.start('garage'), main);
    addButton(this, x, y + 350, 620, 'Zacznij od nowa', restart, { height: 120 });
  }
}
