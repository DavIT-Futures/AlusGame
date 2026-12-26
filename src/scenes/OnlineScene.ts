import * as Phaser from 'phaser';
import { version } from '../../package.json';
import { t } from '../i18n';
import { keepScreenOn } from '../keepScreenOn';
import { CODE_LENGTH, room } from '../online/room';
import { addCarView, addTurntable } from '../racing/carView';
import { CARS, type CarSpec } from '../racing/cars';
import { LEVELS } from '../racing/levels';
import { chosenCar, chosenModel, isOwned, progress, save } from '../racing/progress';
import { TRACKS } from '../racing/track';
import { addTrackCard } from '../racing/trackCard';
import { COLORS } from '../theme';
import { addArrow, addBackground, addButton, addText, restartOnResize } from '../ui';

/** Gra przez internet: zakładanie pokoju, wpisywanie kodu i wspólny wybór trasy. */
export class OnlineScene extends Phaser.Scene {
  /** Wpisany kod albo null, gdy gracz go nie wpisuje. */
  private typed: string | null = null;

  constructor() {
    super('online');
  }

  init(data: { typed?: string | null }): void {
    this.typed = data.typed ?? null;
  }

  create(): void {
    const { width, height } = this.scale;
    const x = width / 2;
    addBackground(this);
    addButton(this, x - 400, 85, 220, 'Wróć', () => this.back(), { height: 110 });
    addText(this, x + 60, 90, 'Dwa telefony', 92, { color: COLORS.title });

    const middle = height / 2;
    switch (room.status) {
      case 'off':
        if (this.typed === null) this.addMenu(x, middle);
        else this.addKeypad(x, middle, this.typed);
        break;
      case 'waiting':
        addText(this, x, middle - 330, 'Podaj ten kod drugiej osobie', 60);
        addText(this, x, middle - 130, room.code.split('').join(' '), 230, { color: COLORS.title });
        addText(this, x, middle + 90, 'Druga osoba wybiera „Dołącz”\ni wpisuje kod.', 52);
        this.addWaiting(x, middle + 330, 'Czekam');
        break;
      case 'opening':
      case 'joining':
        this.addWaiting(x, middle, 'Łączę z internetem');
        break;
      case 'knocking':
        this.addWaiting(x, middle, 'Szukam pokoju');
        break;
      case 'failed':
        addText(this, x, middle - 200, room.problem, 64);
        addButton(this, x, middle + 80, 760, 'Dobrze', () => room.leave(), { height: 160, fontSize: 76, primary: true });
        break;
      case 'ready':
        this.addLobby(x);
    }

    addText(this, x, height - 60, t('Wersja {version}', { version }), 40);
    room.on(this, 'change', () => this.scene.restart());
    room.on(this, 'start', () => this.scene.start('race'));
    // Gdy ekran zgaśnie, telefon przestaje czekać na drugiego gracza.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, keepScreenOn());
    restartOnResize(this);
  }

  /** Cofa o jeden krok: z pokoju i z wpisywania kodu do wyboru, a stamtąd do trybów. */
  back(): void {
    if (room.status !== 'off') room.leave();
    else if (this.typed !== null) this.scene.restart();
    else this.scene.start('mode');
  }

  private addMenu(x: number, middle: number): void {
    addText(this, x, middle - 720, 'Oba telefony muszą mieć internet', 50);
    addTurntable(this, x, middle - 430, chosenCar(), 3);
    addText(this, x, middle - 190, t(chosenModel().name), 64);
    addArrow(this, x - 400, middle - 430, -1, () => this.changeCar(-1));
    addArrow(this, x + 400, middle - 430, 1, () => this.changeCar(1));
    const big = { height: 200, fontSize: 88, primary: true };
    addButton(this, x, middle + 40, 860, 'Stwórz pokój', () => void room.host(), big);
    addText(this, x, middle + 185, 'Dostaniesz kod dla drugiej osoby', 50);
    addButton(this, x, middle + 390, 860, 'Dołącz', () => this.scene.restart({ typed: '' }), big);
    addText(this, x, middle + 535, 'Wpisz kod od drugiej osoby', 50);
  }

  private changeCar(step: number): void {
    const owned = CARS.filter(isOwned);
    progress.car = owned[(owned.indexOf(chosenModel()) + step + owned.length) % owned.length]!.id;
    save();
    room.sendCar();
    this.scene.restart();
  }

  private addKeypad(x: number, middle: number, typed: string): void {
    addText(this, x, middle - 640, 'Wpisz kod', 76, { color: COLORS.title });
    for (let i = 0; i < CODE_LENGTH; i++) {
      const left = x + (i - (CODE_LENGTH - 1) / 2) * 180;
      this.add.graphics().fillStyle(0x000000, 0.35).fillRoundedRect(left - 78, middle - 540, 156, 190, 30);
      addText(this, left, middle - 440, typed[i] ?? '', 140, { color: COLORS.title });
    }
    const press = (key: string) => {
      const next = typed + key;
      if (next.length === CODE_LENGTH) void room.join(next);
      else this.scene.restart({ typed: next });
    };
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '←'].forEach((key, i) => {
      if (!key) return;
      const erase = () => this.scene.restart({ typed: typed.slice(0, -1) });
      addButton(this, x + ((i % 3) - 1) * 300, middle - 210 + Math.floor(i / 3) * 210, 270, key, key === '←' ? erase : () => press(key), { height: 185, fontSize: 100 });
    });
  }

  private addWaiting(x: number, y: number, text: string): void {
    const label = addText(this, x, y, text, 64, { color: COLORS.title });
    let dots = 0;
    this.time.addEvent({ delay: 450, loop: true, callback: () => label.setText(t(text) + '.'.repeat(++dots % 4)) });
  }

  private addLobby(x: number): void {
    const { height } = this.scale;
    const gap = Math.min(80, (height - 1880) / 5);
    let y = 200 + gap;
    this.addPlayer(x - 265, y, 'Ty', chosenCar(), true);
    this.addPlayer(x + 265, y, 'Drugi gracz', room.friend!, false);
    y += 720 + gap;

    const { isHost, setup } = room;
    LEVELS.forEach((level, i) => {
      const choose = () => isHost && room.changeSetup({ level: level.id });
      const button = addButton(this, x + (i - 1) * 335, y + 70, 315, level.name, choose, { selected: level.id === setup.level });
      if (!isHost && level.id !== setup.level) button.setAlpha(0.4);
    });
    y += 170 + gap;

    const at = TRACKS.findIndex((track) => track.id === setup.track);
    addTrackCard(this, x, y + 160, 460, TRACKS[at]!, true, () => {});
    if (isHost) {
      const change = (step: number) => () => room.changeSetup({ track: TRACKS[(at + step + TRACKS.length) % TRACKS.length]!.id });
      addArrow(this, x - 400, y + 160, -1, change(-1));
      addArrow(this, x + 400, y + 160, 1, change(1));
    }
    y += 350 + gap;

    if (isHost) addButton(this, x, y + 110, 800, 'START!', () => room.start(), { height: 180, fontSize: 100, primary: true });
    else this.addWaiting(x, y + 110, 'Druga osoba wybiera trasę');
  }

  private addPlayer(x: number, top: number, title: string, spec: CarSpec, mine: boolean): void {
    this.add.graphics().fillStyle(0x000000, 0.22).fillRoundedRect(x - 250, top, 500, 690, 44);
    addText(this, x, top + 55, title, 58, { color: COLORS.title });
    addText(this, x, top + 125, t('Wygrane: {count}', { count: room.wins[mine ? 0 : 1] }), 42);
    addCarView(this, x, top + 310, spec, 2.1, -0.4);
    addText(this, x, top + 480, t(spec.name), 52);
    if (!mine) return;
    addArrow(this, x - 120, top + 590, -1, () => this.changeCar(-1));
    addArrow(this, x + 120, top + 590, 1, () => this.changeCar(1));
  }
}
