import * as Phaser from 'phaser';
import { t } from '../i18n';
import { customId, isReady, MIN_LENGTH, shapeTrack, SLOTS, WIDTHS, type CustomTrack, type Shape } from '../racing/customTracks';
import { project, unproject } from '../racing/iso';
import { forgetRecords, progress, save } from '../racing/progress';
import { SURFACES, type SurfaceId } from '../racing/surfaces';
import { THEMES, type ThemeId } from '../racing/themes';
import { COLORS } from '../theme';
import { addBackground, addButton, addText, onTap, restartOnResize, safeArea } from '../ui';

const THEME_NAMES: Record<ThemeId, string> = {
  laka: 'Łąka', jesien: 'Jesień', farma: 'Farma', pustynia: 'Pustynia', plaza: 'Plaża', zima: 'Zima', miasto: 'Miasto', wulkan: 'Wulkan', ksiezyc: 'Księżyc',
};

/** Ile pikseli trasy mieści się w jednym pikselu planszy. */
const SCALE = 4.7;
const GRAB = 62;

const START: CustomTrack = {
  revision: 0,
  points: ([[-340, -60], [-300, -260], [-60, -290], [120, -170], [330, -220], [370, 40], [240, 260], [-30, 180], [-260, 250]] as const).map(([x, y]) => {
    const p = unproject(x * SCALE, y * SCALE);
    return [p.x, p.y];
  }),
  theme: 'laka',
  surface: 'asfalt',
  half: 190,
};

/** Edytor tras: drogę rysuje się palcem, a potem poprawia, przesuwając punkty. */
export class EditorScene extends Phaser.Scene {
  private slot = 0;
  private track!: CustomTrack;
  private shape!: Shape;
  private history: [number, number][][] = [];
  private board = { x: 0, y: 0, width: 0, height: 0 };
  private road!: Phaser.GameObjects.Graphics;
  private hint!: Phaser.GameObjects.Text;
  private drive!: Phaser.GameObjects.Container;
  private grabbed: number | null = null;
  private drawing: { x: number; y: number }[] | null = null;

  constructor() {
    super('editor');
  }

  init(data: { slot?: number }): void {
    if (data.slot !== undefined && data.slot !== this.slot) this.history = [];
    this.slot = data.slot ?? this.slot;
  }

  create(): void {
    const { width, height } = this.scale;
    const area = safeArea(this);
    const x = width / 2;
    const top = area.top + 75;
    this.grabbed = null;
    this.drawing = null;
    this.track = structuredClone(progress.custom[this.slot] ?? START);
    addBackground(this);
    addButton(this, x - 400, top, 220, 'Wróć', () => this.scene.start('mode'), { height: 104 });
    addText(this, x + 60, top + 5, 'Edytor tras', 88, { color: COLORS.title });

    for (let i = 0; i < SLOTS; i++) {
      addButton(this, x + (i - (SLOTS - 1) / 2) * 258, top + 118, 240, t('Trasa {number}', { number: i + 1 }), () => this.scene.restart({ slot: i }), {
        height: 92, fontSize: 46, selected: i === this.slot,
      });
    }

    const bottom = height - area.bottom;
    const boardTop = top + 180;
    const boardHeight = Math.min(1150, bottom - boardTop - 690);
    this.board = { x, y: boardTop + boardHeight / 2, width: 1040, height: boardHeight };
    const ground = Phaser.Display.Color.HexStringToColor(THEMES[this.track.theme].ground).color;
    this.add
      .graphics()
      .fillStyle(ground)
      .fillRoundedRect(x - 520, boardTop, 1040, boardHeight, 40)
      .lineStyle(6, COLORS.buttonBorder)
      .strokeRoundedRect(x - 520, boardTop, 1040, boardHeight, 40);
    this.road = this.add.graphics();
    const y = boardTop + boardHeight;
    this.hint = addText(this, x, y + 42, '', 42, { color: COLORS.title });

    this.addChooser(y + 135, 'Krajobraz', Object.keys(THEMES) as ThemeId[], this.track.theme, (id) => THEME_NAMES[id], (theme) => this.change({ theme }));
    this.addChooser(y + 260, 'Nawierzchnia', Object.keys(SURFACES) as SurfaceId[], this.track.surface, (id) => SURFACES[id].name, (surface) => this.change({ surface }));
    WIDTHS.forEach(({ name, half }, i) => {
      addButton(this, x + (i - 1) * 345, y + 385, 325, name, () => this.change({ half }), { height: 104, fontSize: 50, selected: half === this.track.half });
    });
    addButton(this, x - 320, y + 555, 380, 'Cofnij', () => this.undo(), { height: 150, fontSize: 62 });
    this.drive = addButton(this, x + 205, y + 555, 610, 'Jedź!', () => this.start(), { height: 170, fontSize: 92, primary: true });

    this.reshape();
    this.listen();
    restartOnResize(this);
  }

  private addChooser<T extends string>(y: number, title: string, all: T[], current: T, name: (id: T) => string, choose: (id: T) => void): void {
    const x = this.scale.width / 2;
    this.add.graphics().fillStyle(COLORS.button, 0.85).fillRoundedRect(x - 510, y - 54, 1020, 108, 34);
    addText(this, x - 475, y + 3, title, 46, { color: COLORS.title }).setOrigin(0, 0.5);
    const label = addText(this, x + 190, y + 3, name(current), 52);
    label.setScale(Math.min(1, 340 / label.width));
    for (const step of [-1, 1]) {
      const arrow = this.add.triangle(0, 0, step * 26, 0, step * -18, -32, step * -18, 32, 0xffffff).setOrigin(0);
      const button = this.add.container(x + 190 + step * 245, y, [arrow]).setSize(150, 108).setInteractive();
      onTap(button, () => choose(all[(all.indexOf(current) + step + all.length) % all.length]!));
    }
  }

  private listen(): void {
    const local = (pointer: Phaser.Input.Pointer) => ({ x: pointer.worldX - this.board.x, y: pointer.worldY - this.board.y });
    const inside = ({ x, y }: { x: number; y: number }) => Math.abs(x) < this.board.width / 2 && Math.abs(y) < this.board.height / 2;
    const clamp = ({ x, y }: { x: number; y: number }) => {
      const [w, h] = [this.board.width / 2 - 45, this.board.height / 2 - 45];
      return { x: Phaser.Math.Clamp(x, -w, w), y: Phaser.Math.Clamp(y, -h, h) };
    };

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const spot = local(pointer);
      if (this.grabbed !== null || this.drawing || !inside(spot)) return;
      const distances = this.track.points.map((p) => {
        const q = this.toBoard(p);
        return Math.hypot(q.x - spot.x, q.y - spot.y);
      });
      const nearest = distances.indexOf(Math.min(...distances));
      if (distances[nearest]! < GRAB) {
        this.remember();
        this.grabbed = nearest;
      } else this.drawing = [spot];
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!pointer.isDown) return;
      const spot = clamp(local(pointer));
      if (this.grabbed !== null) {
        this.track.points[this.grabbed] = this.toWorld(spot);
        this.reshape();
      } else if (this.drawing) {
        const last = this.drawing.at(-1)!;
        if (Math.hypot(spot.x - last.x, spot.y - last.y) < 12) return;
        this.drawing.push(spot);
        this.draw();
      }
    });
    const release = () => {
      if (this.grabbed !== null) this.store();
      else if (this.drawing) this.finishDrawing(this.drawing);
      this.grabbed = null;
      this.drawing = null;
      this.draw();
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
  }

  /** Narysowana kreska zamienia się w pętlę z kilkunastoma punktami do przesuwania. */
  private finishDrawing(line: { x: number; y: number }[]): void {
    const steps = line.map((p, i) => {
      const next = line[(i + 1) % line.length]!;
      return Math.hypot(next.x - p.x, next.y - p.y);
    });
    const total = steps.reduce((sum, step) => sum + step, 0);
    if (total < 700) return;
    const count = Phaser.Math.Clamp(Math.round(total / 150), 8, 26);
    const points: [number, number][] = [];
    let passed = 0;
    let i = 0;
    for (let k = 0; k < count; k++) {
      const target = (k / count) * total;
      while (passed + steps[i]! < target) passed += steps[i++]!;
      const [a, b] = [line[i]!, line[(i + 1) % line.length]!];
      const share = (target - passed) / steps[i]!;
      points.push(this.toWorld({ x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share }));
    }
    this.remember();
    this.track.points = points;
    this.store();
    this.reshape();
  }

  private toBoard([x, y]: readonly [number, number]): { x: number; y: number } {
    const p = project(x, y);
    return { x: p.x / SCALE, y: p.y / SCALE };
  }

  private toWorld({ x, y }: { x: number; y: number }): [number, number] {
    const p = unproject(x * SCALE, y * SCALE);
    return [Math.round(p.x), Math.round(p.y)];
  }

  private remember(): void {
    this.history.push(this.track.points.map(([x, y]) => [x, y]));
    if (this.history.length > 30) this.history.shift();
  }

  private undo(): void {
    const points = this.history.pop();
    if (!points) return;
    this.track.points = points;
    this.store();
    this.reshape();
  }

  private change(part: Partial<CustomTrack>): void {
    Object.assign(this.track, part);
    this.store();
    this.scene.restart({ slot: this.slot });
  }

  /** Każda zmiana zapisuje się od razu. */
  private store(): void {
    const wasChosen = progress.track === customId(this.slot, this.track);
    forgetRecords(customId(this.slot, this.track));
    this.track.revision++;
    progress.custom[this.slot] = structuredClone(this.track);
    if (wasChosen) progress.track = customId(this.slot, this.track);
    save();
  }

  private start(): void {
    if (!isReady(this.shape)) return;
    if (!progress.custom[this.slot]) this.store();
    progress.mode = 'single';
    progress.track = customId(this.slot, this.track);
    save();
    this.scene.start('garage');
  }

  private reshape(): void {
    this.shape = shapeTrack(this.track.points, this.track.half);
    const { length, bad } = this.shape;
    const ready = isReady(this.shape);
    const text = ready
      ? 'Rysuj palcem nową trasę albo przesuwaj kropki'
      : bad.length > 0
        ? 'Za ciasno! Rozsuń czerwone miejsca'
        : length < MIN_LENGTH
          ? 'Trasa jest za krótka. Narysuj większą'
          : 'Trasa jest za długa. Narysuj krótszą';
    this.hint.setText(t(text)).setColor(ready ? COLORS.title : '#ff9a9a');
    this.drive.setAlpha(ready ? 1 : 0.4);
    this.draw();
  }

  private draw(): void {
    const { x, y } = this.board;
    const { surface, half } = this.track;
    const spots = (points: { x: number; y: number }[]) => points.map((p) => new Phaser.Math.Vector2(p.x + x, p.y + y));
    const color = Phaser.Display.Color.HexStringToColor(SURFACES[surface].road).color;
    this.road.clear();
    if (this.drawing) {
      const line = spots(this.drawing);
      this.road.lineStyle(30, color, 0.9).strokePoints(line);
      for (const p of line) this.road.fillStyle(color, 0.9).fillCircle(p.x, p.y, 15);
      return;
    }

    const { path, bad } = this.shape;
    const line = spots(path.map((p) => this.toBoard([p.x, p.y])));
    const thickness = (half * 2 * 0.8) / SCALE;
    const sparse = line.filter((_, i) => i % 3 === 0);
    this.road.lineStyle(thickness + 12, 0xffffff, 0.75).strokePoints(sparse, true, true);
    this.road.lineStyle(thickness, color).strokePoints(sparse, true, true);
    for (const p of spots(bad.map((q) => this.toBoard([q.x, q.y])))) this.road.fillStyle(0xff2e2e, 0.75).fillCircle(p.x, p.y, thickness / 2);

    // Biała kreska to start, a strzałka pokazuje kierunek jazdy.
    const [a, b] = [line[0]!, line[12 % line.length]!];
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const w = thickness / 2 + 4;
    this.road.lineStyle(12, 0xffffff).lineBetween(a.x - sin * w, a.y + cos * w, a.x + sin * w, a.y - cos * w);
    const point = (along: number, side: number) => [a.x + cos * along - sin * side, a.y + sin * along + cos * side] as const;
    this.road.fillStyle(0xffffff).fillTriangle(...point(62, 0), ...point(22, -22), ...point(22, 22));

    this.track.points.forEach((p, i) => {
      const q = this.toBoard(p);
      const held = i === this.grabbed;
      this.road.fillStyle(COLORS.skyTop).fillCircle(q.x + x, q.y + y, held ? 34 : 23);
      this.road.fillStyle(COLORS.accent).fillCircle(q.x + x, q.y + y, held ? 27 : 17);
    });
  }
}
