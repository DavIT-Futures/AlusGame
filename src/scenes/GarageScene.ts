import * as Phaser from 'phaser';
import { CARS, type CarSpec } from '../racing/cars';
import { LEVELS } from '../racing/levels';
import { buy, chosenCar, chosenLevel, chosenTrack, isOwned, progress, recordKey, save } from '../racing/progress';
import { carTexture, itemTextures } from '../racing/textures';
import { Track, TRACKS, type TrackSpec } from '../racing/track';
import { COLORS } from '../theme';
import { addButton, addText, formatTime, onTap, restartOnResize, safeArea } from '../ui';

/** Garaż: wybór auta, poziomu trudności i toru. */
export class GarageScene extends Phaser.Scene {
  /** Oglądane auto. Można obejrzeć też takie, którego jeszcze nie ma. */
  private shown = 0;

  constructor() {
    super('garage');
  }

  init(data: { fresh?: boolean }): void {
    if (data.fresh !== false) this.shown = CARS.indexOf(chosenCar());
  }

  create(): void {
    const { width, height } = this.scale;
    const area = safeArea(this);
    itemTextures(this);
    this.add
      .graphics()
      .fillGradientStyle(COLORS.skyTop, COLORS.skyTop, COLORS.skyBottom, COLORS.skyBottom)
      .fillRect(0, 0, width, height);

    const x = width / 2;
    const free = Math.max(0, height - area.top - area.bottom - 1880);
    // Wolne miejsce na wysokich ekranach dzielimy między części garażu.
    const gap = Math.min(70, free / 5);
    let y = area.top + (free - gap * 4) / 2;

    addButton(this, x - 400, y + 85, 220, 'Wróć', () => this.scene.start('title'), { height: 110 });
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
    const spec = CARS[this.shown]!;
    const owned = isOwned(spec);

    this.add.ellipse(x, top + 250, 480, 420, 0xffffff, 0.1);
    this.add.ellipse(x + 12, top + 262, 220, 390, 0x000000, 0.3);
    const car = this.add.image(x, top + 245, carTexture(this, spec)).setScale(1.35);
    if (!owned) car.setTint(0x8890a8);
    else this.tweens.add({ targets: car, scale: 1.4, duration: 800, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });

    this.addArrow(x - 400, top + 245, -1);
    this.addArrow(x + 400, top + 245, 1);
    addText(this, x, top + 520, spec.name, 76);

    const best = (pick: (car: CarSpec) => number) => pick(spec) / Math.max(...CARS.map(pick));
    const stats: [string, number][] = [
      ['Prędkość', (spec.speed - 550) / 380],
      ['Trzyma się drogi', best((c) => c.grip)],
      ['Wytrzymałość', best((c) => c.armor)],
      ['Bak paliwa', best((c) => c.tank)],
    ];
    stats.forEach(([label, value], i) => {
      const y = top + 605 + i * 56;
      addText(this, x - 40, y, label, 44).setOrigin(1, 0.5);
      this.add
        .graphics()
        .fillStyle(0x000000, 0.35)
        .fillRoundedRect(x, y - 16, 420, 28, 14)
        .fillStyle(COLORS.buttonBorder)
        .fillRoundedRect(x, y - 16, Math.max(28, 420 * Math.min(1, value)), 28, 14);
    });
  }

  private addArrow(x: number, y: number, step: number): void {
    const back = this.add.circle(0, 0, 78, COLORS.button).setStrokeStyle(6, COLORS.buttonBorder);
    const arrow = this.add.triangle(0, 0, step * 34, 0, step * -24, -40, step * -24, 40, 0xffffff).setOrigin(0);
    const button = this.add.container(x, y, [back, arrow]).setSize(180, 260).setInteractive();
    onTap(button, () => {
      this.shown = (this.shown + step + CARS.length) % CARS.length;
      const spec = CARS[this.shown]!;
      if (isOwned(spec)) {
        progress.car = spec.id;
        save();
      }
      this.redraw();
    });
  }

  private addLevels(x: number, top: number): void {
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
    TRACKS.forEach((spec, i) => this.addTrackCard(x + (i - 1) * 335, top + 160, spec));
    const record = progress.best[recordKey()];
    addText(this, x, top + 365, record ? `Rekord: ${formatTime(record)}` : 'Jeszcze bez rekordu', 46);
  }

  private addTrackCard(x: number, y: number, spec: TrackSpec): void {
    const chosen = spec === chosenTrack();
    const color = (css: string) => Phaser.Display.Color.HexStringToColor(css).color;
    const card = this.add
      .graphics()
      .fillStyle(color(spec.ground))
      .fillRoundedRect(-157, -150, 315, 300, 36)
      .lineStyle(chosen ? 12 : 6, chosen ? COLORS.accent : COLORS.buttonBorder)
      .strokeRoundedRect(-157, -150, 315, 300, 36);
    const { points, bounds } = new Track(spec);
    const scale = Math.min(225 / (bounds.maxX - bounds.minX), 170 / (bounds.maxY - bounds.minY));
    const outline = points.map(
      (p) =>
        new Phaser.Math.Vector2(
          (p.x - (bounds.minX + bounds.maxX) / 2) * scale,
          (p.y - (bounds.minY + bounds.maxY) / 2) * scale - 38,
        ),
    );
    card.lineStyle(18, color(spec.road)).strokePoints(outline, true, true);
    const name = addText(this, 0, 108, spec.name, 48, { color: COLORS.titleOutline });
    const button = this.add.container(x, y, [card, name]).setSize(315, 300).setInteractive();
    onTap(button, () => {
      progress.track = spec.id;
      save();
      this.redraw();
    });
  }

  private addStart(x: number, y: number): void {
    const spec = CARS[this.shown]!;
    if (isOwned(spec)) {
      addButton(this, x, y, 800, 'START!', () => this.scene.start('race'), { height: 180, fontSize: 100, primary: true });
      return;
    }
    const missing = spec.price - progress.coins;
    if (missing > 0) {
      const button = addButton(this, x, y, 960, `Kosztuje ${spec.price}, brakuje ${missing} monet`, () => {}, { height: 180, fontSize: 56 });
      button.setAlpha(0.75);
      return;
    }
    const unlock = () => {
      if (!buy(spec)) return;
      progress.car = spec.id;
      save();
      this.redraw();
    };
    addButton(this, x, y, 800, `Kup za ${spec.price} monet`, unlock, { height: 180, fontSize: 72, primary: true });
  }
}
