import * as Phaser from 'phaser';
import { t } from '../i18n';
import { keepScreenOn } from '../keepScreenOn';
import { room } from '../online/room';
import { chosenLevel, chosenTrack, clock, customTracks, progress, save } from '../racing/progress';
import { TRACKS, type TrackSpec } from '../racing/track';
import { addTrackCard } from '../racing/trackCard';
import { COLORS } from '../theme';
import { addBackground, addButton, addText, formatTime, restartOnResize } from '../ui';

const COLUMNS = 3;
const CARD = { width: 325, height: 300 };
const CELL = { width: 345, height: 385 };
/** Wysokość paska z tytułem, pod który wjeżdżają mapy. */
const HEADER = 175;
/** O ile musi przesunąć się palec, żeby było to przewijanie, a nie wybór mapy. */
const DRAG = 18;

/** Wybór trasy z siatki map, którą przewija się palcem. */
export class TracksScene extends Phaser.Scene {
  private list!: Phaser.GameObjects.Container;
  private bar!: Phaser.GameObjects.Rectangle;
  /** Przesunięcie siatki i największe możliwe. */
  private scroll = 0;
  private maxScroll = 0;
  /** Prędkość, z jaką siatka jedzie dalej po puszczeniu palca, w pikselach na sekundę. */
  private speed = 0;
  /** Palec na siatce: który, gdzie zaczął i czy już przewija. */
  private finger: { id: number; y: number; scroll: number; moved: boolean; lastY: number } | null = null;

  constructor() {
    super('tracks');
  }

  create(): void {
    const { width, height } = this.scale;
    const x = width / 2;
    const online = progress.mode === 'online';
    const chosen = online ? room.setup.track : chosenTrack().id;
    this.finger = null;
    this.speed = 0;
    addBackground(this);

    // Na końcu są trasy z edytora. Drugi telefon ich nie zna, więc tam ich nie ma.
    const tracks = online ? TRACKS : [...TRACKS, ...customTracks()];
    this.list = this.add.container(0, HEADER);
    tracks.forEach((spec, i) => {
      const cardX = x + ((i % COLUMNS) - (COLUMNS - 1) / 2) * CELL.width;
      const y = 20 + CELL.height * Math.floor(i / COLUMNS) + CARD.height / 2;
      if (spec) this.addCard(cardX, y, spec, spec.id === chosen);
      else this.addEmptyCard(cardX, y, i - TRACKS.length);
    });
    this.maxScroll = Math.max(0, Math.ceil(tracks.length / COLUMNS) * CELL.height + 50 - (height - HEADER));

    this.addHeader(x, width);
    const barHeight = ((height - HEADER) * (height - HEADER)) / (height - HEADER + this.maxScroll);
    this.bar = this.add.rectangle(x + 532, HEADER, 10, barHeight, 0xffffff, 0.45).setOrigin(0.5, 0).setVisible(this.maxScroll > 0);

    // Wybrana mapa jest od razu na środku ekranu.
    const row = Math.floor(Math.max(0, tracks.findIndex((spec) => spec?.id === chosen)) / COLUMNS);
    this.scrollTo((row + 0.5) * CELL.height - (height - HEADER) / 2);
    this.listen();

    if (online) {
      room.on(this, 'change', () => room.status !== 'ready' && this.scene.start('online'));
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, keepScreenOn());
    }
    restartOnResize(this);
  }

  override update(_time: number, delta: number): void {
    if (this.finger || Math.abs(this.speed) < 20) return;
    this.scrollTo(this.scroll + (this.speed * delta) / 1000);
    this.speed *= Math.exp(-delta / 325);
  }

  private back(): void {
    this.scene.start(progress.mode === 'single' || progress.mode === 'cup' ? 'garage' : progress.mode);
  }

  /** Pasek w kolorach tła zasłania mapy i dotyk pod tytułem. */
  private addHeader(x: number, width: number): void {
    const [top, bottom] = [COLORS.skyTop, COLORS.skyBottom].map((color) => Phaser.Display.Color.IntegerToColor(color)) as [Phaser.Display.Color, Phaser.Display.Color];
    const { r, g, b } = Phaser.Display.Color.Interpolate.ColorWithColor(top, bottom, this.scale.height, HEADER);
    const edge = Phaser.Display.Color.GetColor(r, g, b);
    this.add.graphics().fillGradientStyle(COLORS.skyTop, COLORS.skyTop, edge, edge).fillRect(0, 0, width, HEADER);
    this.add.zone(0, 0, width, HEADER).setOrigin(0).setInteractive();
    addButton(this, x - 400, 85, 220, 'Wróć', () => this.back(), { height: 110 });
    addText(this, x + 40, 90, 'Wybierz trasę', 88, { color: COLORS.title });
  }

  private addCard(x: number, y: number, spec: TrackSpec, chosen: boolean): void {
    const card = addTrackCard(this, x, y, CARD.width, spec, chosen, () => {
      if (progress.mode === 'online') room.changeSetup({ track: spec.id });
      else {
        progress.track = spec.id;
        save();
      }
      this.back();
    });
    const best = progress.mode === 'single' ? progress.best[`${spec.id}/${chosenLevel().id}`] : undefined;
    const details = best === undefined ? t(spec.surface.name) : `${t(spec.surface.name)}, ${formatTime(clock(best))}`;
    const label = addText(this, 0, CARD.height / 2 + 30, details, 36, { color: chosen ? COLORS.title : COLORS.text });
    label.setScale(Math.min(1, CARD.width / label.width));
    card.add(label);
    this.list.add(card);
  }

  private addEmptyCard(x: number, y: number, slot: number): void {
    const card = addButton(this, x, y, CARD.width, '+', () => this.scene.start('editor', { slot }), { height: CARD.height, fontSize: 120 });
    card.add(addText(this, 0, CARD.height / 2 - 45, 'Narysuj trasę', 40));
    this.list.add(card);
  }

  private scrollTo(scroll: number): void {
    this.scroll = Phaser.Math.Clamp(scroll, 0, this.maxScroll);
    if (this.scroll !== scroll) this.speed = 0;
    this.list.y = HEADER - this.scroll;
    if (this.maxScroll) this.bar.y = HEADER + (this.scroll / this.maxScroll) * (this.scale.height - HEADER - this.bar.height);
    // Map poza ekranem nie trzeba rysować.
    for (const card of this.list.list as Phaser.GameObjects.Container[]) {
      card.setVisible(card.y + this.list.y > HEADER - CELL.height && card.y + this.list.y < this.scale.height + CELL.height / 2);
    }
  }

  private listen(): void {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.finger || pointer.y < HEADER) return;
      // Dotknięcie jadącej siatki tylko ją zatrzymuje.
      const moving = Math.abs(this.speed) > 150;
      this.finger = { id: pointer.id, y: pointer.y, scroll: this.scroll, moved: moving, lastY: pointer.y };
      this.speed = 0;
      if (moving) this.releaseCards();
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      const { finger } = this;
      if (!finger || pointer.id !== finger.id) return;
      if (!finger.moved && Math.abs(pointer.y - finger.y) < DRAG) return;
      if (!finger.moved) {
        finger.moved = true;
        finger.y = pointer.y;
      }
      this.releaseCards();
      this.scrollTo(finger.scroll + finger.y - pointer.y);
    });
    const release = (pointer: Phaser.Input.Pointer) => {
      if (pointer.id === this.finger?.id) this.finger = null;
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
    this.input.on('wheel', (_pointer: unknown, _over: unknown, _dx: number, dy: number) => this.scrollTo(this.scroll + dy));
    // Prędkość palca liczona co klatkę, lekko wygładzona.
    this.events.on(Phaser.Scenes.Events.UPDATE, this.measure, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.UPDATE, this.measure, this));
  }

  private measure(_time: number, delta: number): void {
    const { finger } = this;
    if (!finger?.moved) return;
    const { y } = this.input.manager.pointers[finger.id]!;
    this.speed = Phaser.Math.Clamp(this.speed * 0.6 + (((finger.lastY - y) * 1000) / Math.max(1, delta)) * 0.4, -6000, 6000);
    finger.lastY = y;
  }

  /** Wciśnięta mapa puszcza, żeby koniec przewijania jej nie wybrał. */
  private releaseCards(): void {
    for (const card of this.list.list as Phaser.GameObjects.Container[]) card.setScale(1);
  }
}
