import * as Phaser from 'phaser';
import { t } from '../i18n';
import { CAR_GROUPS, CARS } from '../racing/cars';
import { LEVELS } from '../racing/levels';
import { allTracks, buy, clock, chosenLevel, chosenModel, chosenTrack, isOwned, myCar, progress, recordKey, save } from '../racing/progress';
import { addTurntable } from '../racing/carView';
import { itemTextures } from '../racing/textures';
import { TRACKS } from '../racing/track';
import { addTrackCard } from '../racing/trackCard';
import { COLORS } from '../theme';
import { addBackground, addButton, addText, formatTime, onTap, restartOnResize, safeArea } from '../ui';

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
    const area = safeArea(this);
    itemTextures(this);
    addBackground(this);

    const x = width / 2;
    const free = Math.max(0, height - area.top - area.bottom - 1880);
    // Wolne miejsce na wysokich ekranach dzielimy między części garażu.
    const gap = Math.min(70, free / 5);
    let y = area.top + (free - gap * 4) / 2;

    addButton(this, x - 400, y + 85, 220, 'Wróć', () => this.scene.start(progress.mode === 'cup' ? 'cup' : 'mode'), { height: 110 });
    addText(this, x, y + 90, 'Garaż', 100, { color: COLORS.title });
    this.addCoins(x + 400, y + 88);

    y += 150 + gap;
    this.addCar(x, y);
    y += 820 + gap;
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

  private addCoins(x: number, y: number): void {
    addText(this, x + 22, y + 3, String(progress.coins), 60, { color: COLORS.title }).setOrigin(0, 0.5);
    this.add.image(x - 20, y, 'item-coin').setScale(0.8);
  }

  private addCar(x: number, top: number): void {
    const model = CARS[this.shown]!;
    const owned = isOwned(model);
    const spec = myCar(model);

    CAR_GROUPS.forEach((group, i) => {
      const show = () => this.showCar(CARS.findIndex((car) => car.group === group.id));
      addButton(this, x + (i - 2) * 208, top + 45, 200, group.name, show, { height: 84, fontSize: 36, selected: group.id === model.group });
    });

    this.add.ellipse(x, top + 330, 560, 250, 0xffffff, 0.12);
    addTurntable(this, x, top + 355, spec, 2.7);

    const inGroup = CARS.filter((car) => car.group === model.group);
    const change = (step: number) => () => {
      const next = inGroup[(inGroup.indexOf(model) + step + inGroup.length) % inGroup.length]!;
      this.showCar(CARS.indexOf(next));
    };
    this.addArrow(x - 420, top + 300, -1, change(-1));
    this.addArrow(x + 420, top + 300, 1, change(1));
    addText(this, x, top + 545, t('{name} ({number} z {all})', { name: t(model.name), number: inGroup.indexOf(model) + 1, all: inGroup.length }), 64);

    const stats: [string, number][] = [
      ['Prędkość', (spec.speed - 550) / 500],
      ['Przyspieszenie', spec.accel / 980],
      ['Przyczepność', spec.grip / 1.7],
      ['Wytrzymałość', spec.armor / 4],
      ['Bak paliwa', spec.tank / 2.4],
      ['Chłodzenie', spec.cooling / 2.2],
      ['Poza asfaltem', spec.offroad],
    ];
    stats.forEach(([label, value], i) => {
      const y = top + 602 + i * 35;
      const left = owned ? x - 150 : x;
      addText(this, left - 25, y, label, 35).setOrigin(1, 0.5);
      this.add
        .graphics()
        .fillStyle(0x000000, 0.35)
        .fillRoundedRect(left, y - 12, 320, 21, 10)
        .fillStyle(COLORS.buttonBorder)
        .fillRoundedRect(left, y - 12, Math.max(24, 320 * Math.min(1, value)), 21, 10);
    });
    if (owned) addButton(this, x + 350, top + 705, 300, 'Tuning', () => this.scene.start('tuning'), { height: 150, fontSize: 64, primary: true });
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

  private addArrow(x: number, y: number, step: number, onPress: () => void): void {
    const back = this.add.circle(0, 0, 78, COLORS.button).setStrokeStyle(6, COLORS.buttonBorder);
    const arrow = this.add.triangle(0, 0, step * 34, 0, step * -24, -40, step * -24, 40, 0xffffff).setOrigin(0);
    const button = this.add.container(x, y, [back, arrow]).setSize(180, 260).setInteractive();
    onTap(button, onPress);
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
      const tracks = allTracks();
      progress.track = tracks[(tracks.indexOf(spec) + step + tracks.length) % tracks.length]!.id;
      save();
      this.redraw();
    };
    if (single) {
      this.addArrow(x - 400, top + 160, -1, change(-1));
      this.addArrow(x + 400, top + 160, 1, change(1));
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
