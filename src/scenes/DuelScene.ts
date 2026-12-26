import * as Phaser from 'phaser';
import { t } from '../i18n';
import { addTurntable } from '../racing/carView';
import { CARS, type CarSpec } from '../racing/cars';
import { LEVELS } from '../racing/levels';
import { changeTrack, chosenCar, chosenLevel, chosenModel, chosenTrack, isOwned, progress, save, secondCar, secondModel } from '../racing/progress';
import { addTrackCard } from '../racing/trackCard';
import { COLORS } from '../theme';
import { addArrow, addBackground, addButton, addText, restartOnResize, safeArea } from '../ui';
import { resetWins } from './DuelHudScene';

/** Gra we dwóch: wybór aut, poziomu i trasy. */
export class DuelScene extends Phaser.Scene {
  constructor() {
    super('duel');
  }

  create(): void {
    const { width, height } = this.scale;
    const area = safeArea(this);
    const x = width / 2;
    const top = area.top + 85;
    addBackground(this);
    addButton(this, x - 400, top, 220, 'Wróć', () => this.scene.start('mode'), { height: 110 });
    addText(this, x + 60, top + 5, 'Gra we dwóch', 96, { color: COLORS.title });

    // Wolne miejsce na wysokich ekranach dzielimy między części.
    const gap = Math.min(80, Math.max(0, height - area.top - area.bottom - 1880) / 5);
    let y = top + 85 + gap;
    addText(this, x, y + 50, 'Połóżcie telefon między sobą.\nGracz 2 siada naprzeciwko.', 48);
    y += 130 + gap;
    this.addPlayer(x - 265, y, 'Gracz 1', chosenModel(), chosenCar(), (car) => (progress.car = car.id));
    this.addPlayer(x + 265, y, 'Gracz 2', secondModel(), secondCar(), (car) => (progress.secondCar = car.id));
    y += 660 + gap;

    LEVELS.forEach((level, i) => {
      const choose = () => {
        progress.level = level.id;
        this.redraw();
      };
      addButton(this, x + (i - 1) * 335, y + 70, 315, level.name, choose, { selected: level === chosenLevel() });
    });
    y += 170 + gap;

    const track = chosenTrack();
    addTrackCard(this, x, y + 160, 460, track, true, () => this.scene.start('tracks'));
    const change = (step: number) => () => {
      changeTrack(step);
      this.redraw();
    };
    addArrow(this, x - 400, y + 160, -1, change(-1));
    addArrow(this, x + 400, y + 160, 1, change(1));
    y += 350 + gap;

    const start = () => {
      resetWins();
      this.scene.start('race');
    };
    addButton(this, x, y + 110, 800, 'START!', start, { height: 180, fontSize: 100, primary: true });
    restartOnResize(this);
  }

  private redraw(): void {
    save();
    this.scene.restart();
  }

  private addPlayer(x: number, top: number, title: string, model: CarSpec, spec: CarSpec, choose: (car: CarSpec) => void): void {
    this.add.graphics().fillStyle(0x000000, 0.22).fillRoundedRect(x - 250, top, 500, 640, 44);
    addText(this, x, top + 55, title, 62, { color: COLORS.title });
    addTurntable(this, x, top + 265, spec, 2.1);
    addText(this, x, top + 440, t(model.name), 52);
    // Do wyboru są auta z garażu, wspólne dla obu graczy.
    const owned = CARS.filter(isOwned);
    const change = (step: number) => () => {
      choose(owned[(owned.indexOf(model) + step + owned.length) % owned.length]!);
      this.redraw();
    };
    addArrow(this, x - 120, top + 548, -1, change(-1));
    addArrow(this, x + 120, top + 548, 1, change(1));
  }
}
