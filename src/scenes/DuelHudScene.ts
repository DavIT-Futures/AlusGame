import * as Phaser from 'phaser';
import { t } from '../i18n';
import { progress, shownSpeed } from '../racing/progress';
import { HOT, LAPS, type Car, type Controls, type Weapon } from '../racing/world';
import { COLORS } from '../theme';
import { addButton, addText } from '../ui';
import { carMessage, HudScene, type Pedal, type WeaponButton } from './HudScene';
import type { RaceResult } from './RaceScene';

/** Wygrane kolejnych pojedynków, dopóki gracze nie wrócą do wyboru aut. */
const wins = [0, 0];
export function resetWins(): void {
  wins.fill(0);
}

/** Połowa ekranu jednego gracza. Punkt 0,0 leży na środkowej linii, a y rośnie w stronę gracza. */
interface Side {
  car: Car;
  controls: Controls;
  box: Phaser.GameObjects.Container;
  flipped: boolean;
  pedals: { pedal: Pedal; area: Phaser.Geom.Rectangle; image: Phaser.GameObjects.Container }[];
  weapons: WeaponButton[];
  keys: Record<Pedal | Weapon, string>;
  place: Phaser.GameObjects.Text;
  lap: Phaser.GameObjects.Text;
  speed: Phaser.GameObjects.Text;
  bars: Phaser.GameObjects.Graphics;
  message: Phaser.GameObjects.Text;
}

/** Liczniki i przyciski dwóch graczy na podzielonym ekranie. Pauza i odliczanie są wspólne z HudScene. */
export class DuelHudScene extends HudScene {
  private sides: Side[] = [];
  /** Wynik jest już doliczony do wygranych. Obrót ekranu nie może go doliczyć drugi raz. */
  private counted: RaceResult | null = null;

  constructor() {
    super('duelhud');
  }

  protected override addGauges(): void {
    const { width, height } = this.scale;
    this.add.rectangle(0, height / 2 - 6, width, 12, COLORS.skyTop).setOrigin(0);
    const { humans } = this.race.world;
    this.sides = [
      this.addSide(humans[0]!, this.race.controls, false, { left: 'LEFT', right: 'RIGHT', brake: 'DOWN', rocket: 'UP', oil: 'ENTER', cannon: 'SPACE', hover: 'SHIFT' }),
      this.addSide(humans[1]!, this.race.controls2, true, { left: 'A', right: 'D', brake: 'S', rocket: 'W', oil: 'E', cannon: 'R', hover: 'Q' }),
    ];
  }

  private addSide(car: Car, controls: Controls, flipped: boolean, keys: Side['keys']): Side {
    const { width, height } = this.scale;
    const box = this.add.container(flipped ? width : 0, height / 2).setRotation(flipped ? Math.PI : 0);
    const back = this.add.graphics().fillStyle(COLORS.skyTop, 0.72).fillRoundedRect(20, 24, 430, 150, 32).fillRoundedRect(width - 450, 24, 430, 150, 32);
    const place = addText(this, 45, 66, '', 54, { color: COLORS.title }).setOrigin(0, 0.5);
    const lap = addText(this, 45, 130, '', 42).setOrigin(0, 0.5);
    const speed = addText(this, 430, 130, '', 42).setOrigin(1, 0.5);
    const bars = this.add.graphics();
    const icons = ['fuel', 'repair', 'heat'].map((icon, i) => this.add.image(width - 418, 54 + i * 45, `item-${icon}`).setScale(0.36));
    const message = addText(this, width / 2, height * 0.16, '', 110, { color: COLORS.title, stroke: COLORS.titleOutline, strokeThickness: 22 });
    box.add([back, place, lap, speed, bars, ...icons, message]);
    return { car, controls, box, flipped, pedals: [], weapons: [], keys, place, lap, speed, bars, message };
  }

  protected override addPauseButton(): void {
    addButton(this, this.scale.width / 2, this.scale.height / 2, 130, 'II', () => this.pause(), { height: 110, fontSize: 56 });
  }

  protected override addFirstHelp(): void {
    // Na połowie ekranu nie ma na to miejsca. Objaśnienia są w pauzie.
  }

  protected override addPedals(): void {
    const { width, height } = this.scale;
    for (const side of this.sides) {
      const y = height / 2 - 234;
      const add = (pedal: Pedal, x: number, w: number, color: number) => {
        const image = this.addPedal(pedal, x + w / 2, y + 100, w, 200, color);
        side.box.add(image);
        side.pedals.push({ pedal, image, area: new Phaser.Geom.Rectangle(x - 8, y - 50, w + 16, height / 2 - y + 50) });
      };
      add('left', 28, 340, COLORS.button);
      add('brake', width / 2 - 130, 260, 0xc0392b);
      add('right', width - 368, 340, COLORS.button);
      side.weapons = this.addWeapons(side.car, 110, y - 115, 76);
      side.box.add(side.weapons.map(({ box }) => box));
    }
  }

  override update(): void {
    const { world } = this.race;
    this.readControls();
    for (const side of this.sides) {
      const { car } = side;
      side.place.setText(t('{place}. miejsce', { place: world.place(car) }));
      side.lap.setText(t('Okr. {lap}/{all}', { lap: world.lap(car), all: LAPS }));
      side.speed.setText(`${shownSpeed(Math.hypot(car.vx, car.vy))} ${progress.units === 'mph' ? 'mph' : 'km/h'}`);
      this.drawSideBars(side);
      if (!this.race.result) this.showSideMessage(side);
    }
  }

  private drawSideBars({ car, bars }: Side): void {
    const { width } = this.scale;
    const blink = Math.floor(this.time.now / 220) % 2 === 0;
    const isHot = car.overheated || car.heat >= HOT;
    const rows: [number, boolean, number][] = [
      [car.fuel, car.fuel < 25, 0x5fd068],
      [car.health, car.health < 25, 0x5fd068],
      [car.heat, isHot, 0x58b7f0],
    ];
    bars.clear();
    rows.forEach(([value, alarm, color], i) => {
      const y = 42 + i * 45;
      bars.fillStyle(0x000000, 0.5).fillRoundedRect(width - 385, y, 340, 24, 12);
      if (value > 1) bars.fillStyle(!alarm ? color : blink ? 0xffffff : 0xff5a5a).fillRoundedRect(width - 385, y, Math.max(24, 3.4 * value), 24, 12);
    });
  }

  private showSideMessage({ car, message }: Side): void {
    const { world } = this.race;
    let text = '';
    if (this.resumeIn) text = String(this.resumeIn);
    else if (world.time < 0) text = String(Math.ceil(-world.time));
    else if (world.time < 0.9) text = 'START!';
    else text = carMessage(world, car) || (car.heat >= HOT ? 'Gorący silnik!\nPrzyhamuj' : '');
    message.setFontSize(text.length === 1 ? 220 : text.length > 10 ? 84 : 110);
    // Kto skończył wcześniej, wie, na co czeka.
    message.setText(car.ending && !world.over ? `${t(text)}\n${t('Czekaj na drugiego gracza')}` : t(text));
    if (car.ending && !world.over) message.setFontSize(68);
  }

  protected override readControls(): void {
    const { width, height } = this.scale;
    const fingers = this.input.manager.pointers.filter((pointer) => pointer.isDown);
    for (const { car, controls, flipped, pedals, weapons, keys } of this.sides) {
      const touches = (area: Phaser.Geom.Rectangle | Phaser.Geom.Circle) =>
        fingers.some(({ x, y }) => (flipped ? area.contains(width - x, height / 2 - y) : area.contains(x, y - height / 2)));
      const pressed = new Set<Pedal>();
      for (const { pedal, area, image } of pedals) {
        const down = touches(area);
        if (down || this.keys[keys[pedal]]?.isDown) pressed.add(pedal);
        image.setScale(down ? 0.93 : 1).setAlpha(down ? 1 : 0.8);
      }
      controls.steer = Number(pressed.has('right')) - Number(pressed.has('left'));
      controls.brake = pressed.has('brake');
      controls.gas = !controls.brake;
      controls.weapon = this.readWeapons(weapons, car, ({ weapon, area }) => touches(area) || !!this.keys[keys[weapon]]?.isDown);
    }
  }

  protected override addPanel(title: string, panelHeight: number): { x: number; top: number } {
    for (const side of this.sides) {
      side.pedals = [];
      side.weapons = [];
    }
    return super.addPanel(title, panelHeight);
  }

  override back(): void {
    if (this.race.result) this.race.scene.start('duel');
    else super.back();
  }

  /** Każdy gracz widzi swój wynik po swojej stronie. */
  protected override addResult(result: RaceResult): void {
    const { width, height } = this.scale;
    const { world } = this.race;
    const [first, second] = world.humans as [Car, Car];
    const best = world.winner(first, second);
    const isDraw = best === null;
    const winner = best ? world.humans.indexOf(best) : -1;
    if (this.counted !== result) {
      this.counted = result;
      if (winner >= 0) wins[winner]!++;
    }

    this.add.rectangle(0, 0, width, height, 0x000000, 0.45).setOrigin(0).setInteractive();
    this.sides.forEach(({ flipped }, i) => {
      const box = this.add.container(flipped ? width : 0, height / 2).setRotation(flipped ? Math.PI : 0);
      const x = width / 2;
      const won = winner === i;
      const panel = this.add
        .graphics()
        .fillStyle(COLORS.skyTop, 0.96)
        .fillRoundedRect(x - 470, 40, 940, 790, 60)
        .lineStyle(8, won ? COLORS.accent : COLORS.buttonBorder)
        .strokeRoundedRect(x - 470, 40, 940, 790, 60);
      const wonText = isDraw ? 'Remis' : won ? 'Wygrana!' : 'Przegrana';
      box.add([
        panel,
        addText(this, x, 140, wonText, 120, { color: COLORS.title }),
        addText(this, x, 255, t('{place}. miejsce', { place: world.place(world.humans[i]!) }), 60),
        addText(this, x, 340, t('Wygrane: {mine} do {other}', { mine: wins[i]!, other: wins[1 - i]! }), 56),
        this.add.image(x - 60, 430, 'item-coin').setScale(0.8),
        addText(this, x - 5, 433, `+${result.coins}`, 60, { color: COLORS.title }).setOrigin(0, 0.5),
        addButton(this, x, 565, 760, 'Jeszcze raz', () => this.race.scene.restart(), { height: 150, fontSize: 72, primary: true }),
        addButton(this, x, 730, 760, 'Zmień auta', () => this.race.scene.start('duel'), { height: 120 }),
      ]);
    });
    if (!isDraw) this.addConfetti();
  }
}
