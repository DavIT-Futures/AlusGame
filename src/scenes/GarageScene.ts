import * as Phaser from 'phaser';
import { t } from '../i18n';
import { addCarGrid } from '../racing/carGrid';
import { CARS } from '../racing/cars';
import { LEVELS } from '../racing/levels';
import { buy, changeTrack, clock, chosenLevel, chosenModel, chosenTrack, isOwned, myCar, progress, recordKey, save } from '../racing/progress';
import { addTurntable } from '../racing/carView';
import { itemTextures } from '../racing/textures';
import { TRACKS } from '../racing/track';
import { addTrackCard } from '../racing/trackCard';
import { COLORS } from '../theme';
import { addArrow, addBackground, addButton, addCoins, addText, formatTime, restartOnResize } from '../ui';

/** Garaż: wybór auta, poziomu trudności i toru. */
export class GarageScene extends Phaser.Scene {
  /** Oglądane auto. Można obejrzeć też takie, którego jeszcze nie ma. */
  private shown = 0;

  constructor() {
    super('garage');
  }

  init(data: { fresh?: boolean }): void {
    if (data.fresh !== false) this.shown = CARS.indexOf(chosenModel());
  }

  create(): void {
    const { width, height } = this.scale;
    itemTextures(this);
    addBackground(this);

    const x = width / 2;
    const free = Math.max(0, height - 1880);
    // Wolne miejsce na wysokich ekranach dzielimy między części garażu.
    const gap = Math.min(50, free / 8);
    // Siatka aut rośnie, żeby łatwiej było trafić palcem.
    const cars = 840 + Math.min(300, Math.max(0, free - gap * 5));
    let y = Math.max(0, (height - 1060 - cars - gap * 4) / 2);

    addButton(this, x - 400, y + 85, 220, 'Wróć', () => this.scene.start(progress.mode === 'cup' ? 'cup' : 'mode'), { height: 110 });
    addText(this, x, y + 90, 'Garaż', 100, { color: COLORS.title });
    addCoins(this, x + 510, y + 88, progress.coins);

    y += 150 + gap;
    this.addCar(x, y, cars);
    y += cars + gap;
    this.addLevels(x, y);
    y += 250 + gap;
    this.addTracks(x, y);
    y += 420 + gap;
    this.addStart(x, y + 110);

    restartOnResize(this);
  }

  private redraw(): void {
    this.scene.restart({ fresh: false });
  }

  /** Oglądane auto z jego cechami, a pod nim wszystkie auta naraz. */
  private addCar(x: number, top: number, height: number): void {
    const model = CARS[this.shown]!;
    const owned = isOwned(model);
    const spec = myCar(model);

    this.add.ellipse(x - 285, top + 150, 430, 200, 0xffffff, 0.12);
    addTurntable(this, x - 285, top + (model.flies ? 185 : 170), spec, model.flies ? 1.7 : 2.1);
    if (model.flies) addText(this, x - 285, top + 6, 'Lata i strzela z działka!', 38);
    addText(this, x - 285, top + 292, model.name, 58, { color: COLORS.title });

    const stats: [string, number][] = [
      ['Prędkość', (spec.speed - 550) / 500],
      ['Przyspieszenie', spec.accel / 1000],
      ['Przyczepność', spec.grip / 1.7],
      ['Wytrzymałość', spec.armor / 5],
      ['Bak paliwa', spec.tank / 2.6],
      ['Chłodzenie', spec.cooling / 2.2],
      ['Poza asfaltem', spec.offroad],
    ];
    const gap = owned ? 30 : 42;
    stats.forEach(([label, value], i) => {
      const y = top + 18 + i * gap;
      addText(this, x + 215, y, label, 33).setOrigin(1, 0.5);
      this.add
        .graphics()
        .fillStyle(0x000000, 0.35)
        .fillRoundedRect(x + 235, y - 11, 275, 19, 9)
        .fillStyle(COLORS.buttonBorder)
        .fillRoundedRect(x + 235, y - 11, Math.max(20, 275 * Math.min(1, value)), 19, 9);
    });
    if (owned) addButton(this, x + 280, top + 275, 440, 'Tuning', () => this.scene.start('tuning'), { height: 100, fontSize: 56, primary: true });

    addCarGrid(this, { x, top: top + 340, width: 1050, height: height - 340, columns: 6, selected: model, locked: true, onPick: (car) => this.showCar(CARS.indexOf(car)) });
  }

  private showCar(index: number): void {
    this.shown = index;
    const model = CARS[index]!;
    if (isOwned(model)) {
      progress.car = model.id;
      save();
    }
    this.redraw();
  }

  private addLevels(x: number, top: number): void {
    if (progress.mode === 'cup' && progress.cup) {
      const { race, points } = progress.cup;
      addText(this, x, top + 70, t('Mistrzostwa: wyścig {race} z {all}', { race: race + 1, all: TRACKS.length }), 68, { color: COLORS.title });
      addText(this, x, top + 165, t('Masz {points} punktów. Poziom: {level}', { points: points[0]!, level: t(chosenLevel().name) }), 48);
      return;
    }
    LEVELS.forEach((level, i) => {
      const choose = () => {
        progress.level = level.id;
        save();
        this.redraw();
      };
      addButton(this, x + (i - 1) * 335, top + 75, 315, level.name, choose, { selected: level === chosenLevel() });
    });
    addText(this, x, top + 185, chosenLevel().hint, 46);
  }

  private addTracks(x: number, top: number): void {
    const spec = chosenTrack();
    const single = progress.mode === 'single';
    addTrackCard(this, x, top + 160, 460, spec, true, () => single && this.scene.start('tracks'));
    const change = (step: number) => () => {
      changeTrack(step);
      this.redraw();
    };
    if (single) {
      addArrow(this, x - 400, top + 160, -1, change(-1));
      addArrow(this, x + 400, top + 160, 1, change(1));
    }
    const record = progress.best[recordKey()];
    const number = TRACKS.indexOf(spec) + 1;
    const parts = [number ? t('Trasa {number} z {all}', { number, all: TRACKS.length }) : t('Twoja trasa'), t(spec.surface.name)];
    if (record) parts.push(t('rekord {time}', { time: formatTime(clock(record)) }));
    addText(this, x, top + 365, parts.join(', '), 46);
  }

  private addStart(x: number, y: number): void {
    const spec = CARS[this.shown]!;
    if (isOwned(spec)) {
      addButton(this, x, y, 800, 'START!', () => this.scene.start('race'), { height: 180, fontSize: 100, primary: true });
      return;
    }
    if (spec.wins) {
      const label = t('Wygraj {wins} wyścigów mistrzostw z rzędu.\nMasz już {count} z {wins}.', { wins: spec.wins, count: progress.streak });
      addButton(this, x, y, 1000, label, () => {}, { height: 180, fontSize: 50 }).setAlpha(0.85);
      return;
    }
    const missing = spec.price - progress.coins;
    if (missing > 0) {
      const button = addButton(this, x, y, 960, t('Kosztuje {price}, brakuje {missing} monet', { price: spec.price, missing }), () => {}, { height: 180, fontSize: 56 });
      button.setAlpha(0.75);
      return;
    }
    const unlock = () => {
      if (!buy(spec)) return;
      progress.car = spec.id;
      save();
      this.redraw();
    };
    addButton(this, x, y, 800, t('Kup za {price} monet', { price: spec.price }), unlock, { height: 180, fontSize: 72, primary: true });
  }
}
