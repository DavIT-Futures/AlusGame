import * as Phaser from 'phaser';
import { t } from '../i18n';
import { project } from '../racing/iso';
import { sound } from '../racing/sound';
import { CARS, type CarSpec } from '../racing/cars';
import { breakStreak, changeTrack, clock, isOwned, progress, shownSpeed } from '../racing/progress';
import { hasWeapon, HOT, LAPS, RELOAD, type Car, type Weapon, type World } from '../racing/world';
import { COLORS } from '../theme';
import { addButton, addText, formatTime, restartOnResize } from '../ui';
import type { RaceResult, RaceScene } from './RaceScene';

export type Pedal = 'left' | 'right' | 'brake';

const WEAPON_COLORS: Record<Weapon, number> = { rocket: 0xc0392b, oil: 0x7b5cff, cannon: 0xe07b1a, hover: 0x2f8fd6 };

/** Okrągły przycisk broni. Cień na nim pokazuje, ile jeszcze trzeba poczekać. */
export interface WeaponButton {
  weapon: Weapon;
  area: Phaser.Geom.Circle;
  box: Phaser.GameObjects.Container;
  shade: Phaser.GameObjects.Graphics;
}

/** Co gra ma teraz do powiedzenia kierowcy tego auta. */
export function carMessage(world: World, car: Car): string {
  if (car.ending === 'finish') return 'Meta!';
  if (car.ending === 'crash') return 'Auto zepsute!';
  if (car.ending === 'fuel' || car.fuel <= 0) return 'Brak paliwa!';
  if (world.isWrongWay(car)) return 'Zawróć!';
  if (car.lostSince !== null) return 'Wróć na drogę!';
  if (car.overheated) return 'Silnik przegrzany!';
  return '';
}

/** Liczniki, przyciski do jazdy, pauza i wynik wyścigu. */
export class HudScene extends Phaser.Scene {
  protected race!: RaceScene;
  private pedals: { pedal: Pedal; area: Phaser.Geom.Rectangle; image: Phaser.GameObjects.Container }[] = [];
  private weapons: WeaponButton[] = [];
  protected keys: Record<string, Phaser.Input.Keyboard.Key> = {};
  private place!: Phaser.GameObjects.Text;
  private lap!: Phaser.GameObjects.Text;
  private coins!: Phaser.GameObjects.Text;
  private speed!: Phaser.GameObjects.Text;
  private message!: Phaser.GameObjects.Text;
  private bars!: Phaser.GameObjects.Graphics;
  private map!: Phaser.GameObjects.Graphics;
  private mapSpot = { x: 0, y: 0, scale: 1 };
  protected readonly top = 24;
  private goUntil = 0;
  private hotUntil = 0;
  private shownLap = 1;
  private lastLapUntil = 0;
  /** Odliczanie po pauzie. Zero oznacza, że nic nie odlicza. */
  protected resumeIn = 0;
  private help: Phaser.GameObjects.Container | null = null;

  constructor(key = 'hud') {
    super(key);
  }

  init(data: { resumeIn?: number }): void {
    this.resumeIn = data.resumeIn ?? 0;
  }

  create(): void {
    this.race = this.scene.get('race') as RaceScene;
    this.pedals = [];
    this.weapons = [];
    this.hotUntil = 0;
    this.shownLap = this.race.world.lap(this.race.world.player);
    this.lastLapUntil = 0;
    this.help = null;
    this.keys = (this.input.keyboard?.addKeys('LEFT,RIGHT,DOWN,UP,ENTER,SPACE,SHIFT,A,D,S,W,E,Q,R') ?? {}) as typeof this.keys;

    this.addGauges();
    restartOnResize(this);
    if (this.race.result) {
      this.addResult(this.race.result);
      return;
    }
    this.addPedals();
    if (this.scene.isPaused('race') && !this.resumeIn) this.addPauseMenu();
    else this.addPauseButton();

    if (this.resumeIn) this.time.addEvent({ delay: 600, repeat: this.resumeIn - 1, callback: () => this.countResume() });
    this.addFirstHelp();

    // Po wyjściu z gry wyścig czeka na gracza.
    const hidden = () => this.pause();
    this.game.events.on(Phaser.Core.Events.HIDDEN, hidden);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.HIDDEN, hidden));
  }

  protected addPauseButton(): void {
    addButton(this, this.scale.width - 100, this.top + 345, 150, 'II', () => this.pause(), { height: 110, fontSize: 60 });
  }

  /** Przy pierwszych wyścigach podpowiadamy, co jest czym. */
  protected addFirstHelp(): void {
    const isFirst = Object.keys(progress.best).length === 0;
    if (this.race.world.time < 0 && isFirst && !this.scene.isPaused('race')) this.help = this.addHelp(this.scale.height - 1040);
  }

  override update(): void {
    const { world } = this.race;
    this.readControls();

    this.place.setText(t('{place}. miejsce', { place: world.place(world.player) }));
    this.lap.setText(t('Okrążenie {lap}/{all}', { lap: world.lap(world.player), all: LAPS }));
    this.coins.setText(String(world.player.coins));
    this.speed.setText(String(shownSpeed(Math.hypot(world.player.vx, world.player.vy))));
    this.drawBars();
    this.drawMap();
    if (!this.race.result) this.showMessage();
    if (this.help && world.time > 4) {
      this.help.destroy();
      this.help = null;
    }
  }

  /** Cofnięcie w telefonie albo klawisz Escape. */
  back(): void {
    if (this.race.result) this.race.scene.start(progress.mode === 'cup' && this.race.result.ending === 'finish' ? 'cup' : 'garage');
    else if (this.scene.isPaused('race') && !this.resumeIn) this.resume();
    else this.pause();
  }

  private resume(): void {
    if (this.race.world.time < 0) {
      // Przed startem i tak trwa odliczanie.
      this.scene.resume('race');
      this.scene.restart();
      return;
    }
    // Chwila na ułożenie palców na strzałkach.
    sound.beep();
    this.scene.restart({ resumeIn: 3 });
  }

  private countResume(): void {
    this.resumeIn--;
    if (this.resumeIn) sound.beep();
    else this.scene.resume('race');
  }

  /** Co oznaczają znaczki na trasie. */
  private addHelp(top: number): Phaser.GameObjects.Container {
    const { width } = this.scale;
    const box = this.add.container(width / 2, top, [
      this.add.graphics().fillStyle(COLORS.skyTop, 0.85).fillRoundedRect(-510, 0, 1020, 405, 40),
      addText(this, 0, 55, 'Auto jedzie samo. Skręcaj strzałkami.', 48, { color: COLORS.title }),
    ]);
    [['fuel', 'Dolewa paliwa'], ['repair', 'Naprawia auto'], ['coin', 'Na auta i tuning'], ['heat', 'Pilnuj temperatury'], ['rocket', 'Goni pierwszego'], ['oil', 'Zostaje za tobą']].forEach(([icon, text], i) => {
      const x = i % 2 ? 10 : -480;
      const y = 145 + Math.floor(i / 2) * 95;
      box.add([this.add.image(x + 40, y, `item-${icon}`).setScale(icon === 'oil' ? 0.5 : 0.68), addText(this, x + 95, y + 3, text!, 42).setOrigin(0, 0.5)]);
    });
    return box;
  }

  protected addGauges(): void {
    const { width } = this.scale;
    this.add.graphics().fillStyle(COLORS.skyTop, 0.72).fillRoundedRect(20, this.top, 600, 342, 36);
    this.place = addText(this, 50, this.top + 46, '', 60, { color: COLORS.title }).setOrigin(0, 0.5);
    this.lap = addText(this, 595, this.top + 48, '', 44).setOrigin(1, 0.5);
    this.add.image(68, this.top + 124, 'item-fuel').setScale(0.58);
    this.add.image(68, this.top + 204, 'item-repair').setScale(0.58);
    this.add.image(68, this.top + 284, 'item-heat').setScale(0.58);
    this.bars = this.add.graphics();

    this.add.graphics().fillStyle(COLORS.skyTop, 0.72).fillRoundedRect(20, this.top + 358, 190, 96, 30).fillRoundedRect(226, this.top + 358, 394, 96, 30);
    this.add.image(66, this.top + 406, 'item-coin').setScale(0.62);
    this.coins = addText(this, 108, this.top + 409, '0', 52, { color: COLORS.title }).setOrigin(0, 0.5);
    this.speed = addText(this, 440, this.top + 410, '0', 84, { color: COLORS.title }).setOrigin(1, 0.5);
    addText(this, 460, this.top + 418, progress.units === 'mph' ? 'mph' : 'km/h', 52).setOrigin(0, 0.5);

    // Mapka jest obrócona tak samo jak widok z gry.
    const outline = this.race.world.track.points.map((p) => project(p.x, p.y));
    const [minX, maxX] = [Math.min(...outline.map((p) => p.x)), Math.max(...outline.map((p) => p.x))];
    const [minY, maxY] = [Math.min(...outline.map((p) => p.y)), Math.max(...outline.map((p) => p.y))];
    this.add.graphics().fillStyle(COLORS.skyTop, 0.72).fillRoundedRect(width - 340, this.top, 320, 262, 36);
    const scale = Math.min(270 / (maxX - minX), 205 / (maxY - minY));
    this.mapSpot = { x: width - 180 - ((minX + maxX) / 2) * scale, y: this.top + 131 - ((minY + maxY) / 2) * scale, scale };
    this.map = this.add.graphics();

    this.message = addText(this, width / 2, this.scale.height * 0.33, '', 150, { color: COLORS.title, stroke: COLORS.titleOutline, strokeThickness: 26 });
  }

  /** Ostrzeżenie o gorącym silniku widać tylko przez chwilę. */
  warnAboutHeat(): void {
    this.hotUntil = this.race.world.time + 1.6;
  }

  private drawBars(): void {
    const { fuel, health, heat, overheated } = this.race.world.player;
    this.bars.clear();
    [fuel, health].forEach((value, i) => {
      const y = this.top + 108 + i * 80;
      const low = value < 25;
      // Pasek miga, gdy zostało mało.
      const blink = low && Math.floor(this.time.now / 250) % 2 === 0;
      this.bars.fillStyle(0x000000, 0.5).fillRoundedRect(115, y, 480, 36, 18);
      const color = blink ? 0xffffff : low ? 0xff5a5a : value < 50 ? 0xffb347 : 0x5fd068;
      if (value > 0) this.bars.fillStyle(color).fillRoundedRect(115, y, Math.max(36, 4.8 * value), 36, 18);
    });
    // Temperatura działa odwrotnie: im dłuższy pasek, tym gorzej.
    const y = this.top + 268;
    const isHot = overheated || heat >= HOT;
    const blink = isHot && Math.floor(this.time.now / 200) % 2 === 0;
    this.bars.fillStyle(0x000000, 0.5).fillRoundedRect(115, y, 480, 36, 18);
    const color = blink ? 0xffffff : isHot ? 0xff5a5a : heat > 45 ? 0xffb347 : 0x58b7f0;
    if (heat > 1) this.bars.fillStyle(color).fillRoundedRect(115, y, Math.max(36, 4.8 * heat), 36, 18);
  }

  private drawMap(): void {
    const { track, player, rivals } = this.race.world;
    const { x, y, scale } = this.mapSpot;
    const spot = (p: { x: number; y: number }) => {
      const { x: px, y: py } = project(p.x, p.y);
      return new Phaser.Math.Vector2(x + px * scale, y + py * scale);
    };
    this.map.clear().lineStyle(12, 0xffffff, 0.55).strokePoints(track.points.filter((_, i) => i % 6 === 0).map(spot), true, true);
    const { ghostPlace } = this.race;
    if (ghostPlace) {
      const { x: gx, y: gy } = spot(ghostPlace);
      this.map.lineStyle(5, 0xffffff, 0.9).strokeCircle(gx, gy, 11);
    }
    const { friend } = this.race.world;
    if (friend) {
      const { x: fx, y: fy } = spot(friend);
      this.map.fillStyle(COLORS.accent).fillCircle(fx, fy, 15);
    }
    for (const car of [...rivals, ...(friend ? [friend] : []), player]) {
      const { x: cx, y: cy } = spot(car);
      const mine = car === player;
      if (mine) this.map.fillStyle(0xffffff).fillCircle(cx, cy, 17);
      this.map.fillStyle(Phaser.Display.Color.HexStringToColor(mine ? '#e63946' : car.spec.color).color).fillCircle(cx, cy, mine ? 12 : 9);
    }
  }

  private showMessage(): void {
    const { world } = this.race;
    const { time, player } = world;
    const { ending } = player;
    const lap = world.lap(player);
    if (time < 0) this.goUntil = 0.9;
    if (lap > this.shownLap) {
      this.shownLap = lap;
      if (lap === LAPS && !ending) {
        this.lastLapUntil = time + 1.8;
        sound.pickup();
      }
    }
    let text = '';
    if (this.resumeIn) text = String(this.resumeIn);
    else if (time < 0) text = String(Math.min(3, Math.ceil(-time)));
    else if (time < this.goUntil) text = 'START!';
    else if (ending && !world.over) text = 'Czekaj na\ndrugiego gracza';
    else if (carMessage(world, player)) text = carMessage(world, player);
    else if (time < this.hotUntil) text = 'Gorący silnik!\nPrzyhamuj';
    else if (time < this.lastLapUntil) text = 'Ostatnie\nokrążenie!';
    this.message.setText(t(text));
    this.message.setFontSize(text.length > 10 ? 105 : text.length === 1 ? 300 : 150);
  }

  protected addPedals(): void {
    const { width, height } = this.scale;
    const y = height - 330;
    const add = (pedal: Pedal, x: number, w: number, color: number) => {
      const image = this.addPedal(pedal, x + w / 2, y + 140, w, 280, color);
      // Pole dotyku jest większe niż przycisk, żeby łatwo było trafić kciukiem.
      this.pedals.push({ pedal, image, area: new Phaser.Geom.Rectangle(x - 8, y - 60, w + 16, height - y + 60) });
    };
    // Strzałki są po bokach, pod oba kciuki. Gazu nie ma, bo auto przyspiesza samo.
    add('left', 28, 340, COLORS.button);
    add('brake', width / 2 - 130, 260, 0xc0392b);
    add('right', width - 368, 340, COLORS.button);
    this.weapons = this.addWeapons(this.race.world.player, 135, y - 165, 100);
  }

  /** Rakieta po prawej, olej po lewej, a nad nimi działko i lot, jeśli auto je ma. */
  protected addWeapons({ spec }: Car, side: number, y: number, radius: number): WeaponButton[] {
    const right = this.scale.width - side;
    const above = y - radius * 2 - 30;
    const places: [Weapon, number, number][] = [['oil', side, y], ['rocket', right, y], ['hover', side, above], ['cannon', right, above]];
    return places.filter(([weapon]) => hasWeapon(spec, weapon)).map(([weapon, x, top]) => this.addWeapon(weapon, x, top, radius));
  }

  private addWeapon(weapon: Weapon, x: number, y: number, radius: number): WeaponButton {
    const back = this.add.graphics().fillStyle(WEAPON_COLORS[weapon], 0.8).fillCircle(0, 0, radius).lineStyle(6, 0xffffff, 0.8).strokeCircle(0, 0, radius);
    const icon = this.add.image(0, 0, `item-${weapon}`).setDisplaySize(radius * 1.45, radius * 1.45);
    const shade = this.add.graphics();
    return { weapon, area: new Phaser.Geom.Circle(x, y, radius + 15), box: this.add.container(x, y, [back, icon, shade]), shade };
  }

  /** Odświeża przyciski broni i zwraca tę, której gracz teraz używa. */
  protected readWeapons(buttons: WeaponButton[], car: Car, isDown: (button: WeaponButton) => boolean): Weapon | null {
    let used: Weapon | null = null;
    for (const button of buttons) {
      const { weapon, area, box, shade } = button;
      const wait = Math.max(0, Math.min(1, (car.readyAt[weapon] - this.race.world.time) / RELOAD[weapon]));
      const down = isDown(button);
      if (down && wait === 0) used = weapon;
      box.setScale(down ? 0.93 : 1).setAlpha(wait ? 0.75 : 1);
      shade.clear();
      if (wait) shade.fillStyle(COLORS.skyTop, 0.75).slice(0, 0, area.radius - 15, -Math.PI / 2, -Math.PI / 2 + wait * Math.PI * 2).fillPath();
    }
    return used;
  }

  protected addPedal(pedal: Pedal, x: number, y: number, w: number, h: number, color: number): Phaser.GameObjects.Container {
    const back = this.add
      .graphics()
      .fillStyle(color, 0.8)
      .fillRoundedRect(-w / 2, -h / 2, w, h, 44)
      .lineStyle(6, 0xffffff, 0.8)
      .strokeRoundedRect(-w / 2, -h / 2, w, h, 44);
    const side = pedal === 'left' ? -1 : 1;
    const label =
      pedal === 'brake'
        ? addText(this, 0, 4, 'STOP', 66)
        : this.add.triangle(0, 0, side * 58, 0, side * -42, -68, side * -42, 68, 0xffffff).setOrigin(0);
    return this.add.container(x, y, [back, label]);
  }

  protected readControls(): void {
    const { controls } = this.race;
    // Kilka palców naraz; palec można też przesunąć z jednej strzałki na drugą.
    const fingers = this.input.manager.pointers.filter((pointer) => pointer.isDown);
    const pressed = new Set<Pedal>();
    for (const { pedal, area, image } of this.pedals) {
      const down = fingers.some((finger) => area.contains(finger.x, finger.y));
      if (down) pressed.add(pedal);
      image.setScale(down ? 0.93 : 1).setAlpha(down ? 1 : 0.8);
    }
    const key = (...names: string[]) => names.some((name) => this.keys[name]?.isDown);
    const left = pressed.has('left') || key('LEFT', 'A');
    const right = pressed.has('right') || key('RIGHT', 'D');
    controls.steer = Number(right) - Number(left);
    controls.brake = pressed.has('brake') || key('DOWN', 'S');
    controls.gas = !controls.brake;
    const weaponKeys: Record<Weapon, boolean> = { rocket: key('UP', 'W'), oil: key('ENTER', 'E'), cannon: key('SPACE', 'R'), hover: key('SHIFT', 'Q') };
    controls.weapon = this.readWeapons(this.weapons, this.race.world.player, ({ weapon, area }) => weaponKeys[weapon] || fingers.some(({ x, y }) => area.contains(x, y)));
  }

  protected pause(): void {
    if (this.race.result || this.race.world.over || (this.scene.isPaused('race') && !this.resumeIn)) return;
    this.scene.pause('race');
    sound.stopEngine();
    this.scene.restart();
  }

  protected addPanel(title: string, panelHeight: number): { x: number; top: number } {
    const { width, height } = this.scale;
    const x = width / 2;
    const top = (height - panelHeight) / 2;
    // Przyciemnienie zasłania też przyciski do jazdy.
    this.add.rectangle(0, 0, width, height, 0x000000, 0.45).setOrigin(0).setInteractive();
    this.pedals = [];
    this.weapons = [];
    this.add
      .graphics()
      .fillStyle(COLORS.skyTop, 0.96)
      .fillRoundedRect(x - 470, top, 940, panelHeight, 60)
      .lineStyle(8, COLORS.buttonBorder)
      .strokeRoundedRect(x - 470, top, 940, panelHeight, 60);
    addText(this, x, top + 120, title, 110, { color: COLORS.title });
    return { x, top };
  }

  private addPauseMenu(): void {
    // Wyjście w trakcie wyścigu mistrzostw kasuje serię wygranych, więc menu o tym uprzedza.
    const atStake = progress.mode === 'cup' && this.race.world.time > 0 ? progress.streak : 0;
    const panelHeight = atStake ? 950 : 880;
    const { x, top } = this.addPanel('Pauza', panelHeight);
    const toggleSound = () => {
      sound.toggle();
      this.scene.restart();
    };
    addButton(this, x, top + 300, 760, 'Jedź dalej', () => this.resume(), { height: 160, fontSize: 76, primary: true });
    addButton(this, x, top + 480, 760, progress.muted ? 'Włącz dźwięk' : 'Wycisz dźwięk', toggleSound);
    const leave = (go: () => void) => () => {
      if (this.race.world.time > 0) breakStreak();
      go();
    };
    if (atStake) addText(this, x, top + 890, t('Wyjście przerwie serię wygranych: {count}', { count: atStake }), 44, { color: COLORS.title });
    addButton(this, x, top + 630, 760, 'Od nowa', leave(() => this.race.scene.restart()));
    addButton(this, x, top + 780, 760, progress.mode === 'duel' ? 'Zmień auta' : 'Garaż', leave(() => this.race.scene.start(progress.mode === 'duel' ? 'duel' : 'garage')));
    this.addHelp(top + panelHeight + 30);
  }

  protected addResult({ ending, place, time, coins, record, best, firstGhost, reward }: RaceResult): void {
    const finished = ending === 'finish';
    const next = finished && progress.mode === 'single';
    const title = ending === 'fuel' ? 'Brak paliwa!' : ending === 'crash' ? 'Auto zepsute!' : t('{place}. miejsce!', { place });
    const { x, top } = this.addPanel(title, next ? 1070 : 920);
    if (finished && place === 1) this.addConfetti();
    if (firstGhost && progress.ghost) addText(this, x, top + (next ? 1070 : 920) + 95, 'Następnym razem ścigasz się\nze swoim duchem!', 56, { color: COLORS.title, stroke: COLORS.titleOutline, strokeThickness: 14 });
    const hint = ending === 'fuel' ? 'Zbieraj czerwone kanistry,\nzanim skończy się paliwo.' : 'Zbieraj zielone klucze\ni omijaj kamienie.';
    const details = finished ? t('Czas: {time}', { time: formatTime(clock(time)) }) + `\n${record || best === undefined ? t('Nowy rekord!') : t('Rekord: {time}', { time: formatTime(clock(best)) })}` : hint;
    addText(this, x, top + 275, details, 56);
    this.add.image(x - 60, top + 430, 'item-coin');
    addText(this, x + 5, top + 433, `+${coins}`, 76, { color: COLORS.title }).setOrigin(0, 0.5);
    const main = { height: 160, fontSize: 76, primary: true };
    if (finished && progress.mode === 'cup') {
      // W mistrzostwach ukończony wyścig już się liczy, więc nie da się go powtórzyć.
      addButton(this, x, top + 660, 760, 'Tabela', () => this.race.scene.start('cup'), main);
      this.addStreak(x, top + 825, reward ?? null);
      return;
    }
    const again = () => this.race.scene.restart();
    if (next) {
      const drive = () => {
        changeTrack(1);
        again();
      };
      addButton(this, x, top + 600, 760, 'Następna trasa', drive, main);
      addButton(this, x, top + 770, 760, 'Jeszcze raz', again);
    } else addButton(this, x, top + 600, 760, 'Jeszcze raz', again, main);
    addButton(this, x, top + (next ? 920 : 780), 760, 'Garaż', () => this.race.scene.start('garage'));
  }

  /** Ile wygranych z rzędu brakuje jeszcze do auta w nagrodę. */
  private addStreak(x: number, y: number, reward: CarSpec | null): void {
    const next = CARS.find((car) => car.wins && !isOwned(car));
    if (reward) addText(this, x, y, t('Nagroda: {name}!\nCzeka w garażu.', { name: t(reward.name) }), 60, { color: COLORS.title });
    else if (next) addText(this, x, y, t('Wygrane z rzędu: {count} z {wins}\nNagroda: {name}', { count: progress.streak, wins: next.wins!, name: t(next.name) }), 48);
  }

  /** Konfetti za pierwsze miejsce. */
  protected addConfetti(): void {
    const { width } = this.scale;
    this.add.particles(0, 0, '__WHITE', {
      x: { min: 0, max: width }, y: -30, lifespan: 4500, frequency: 45, duration: 5000,
      speedX: { min: -90, max: 90 }, speedY: { min: 260, max: 520 }, gravityY: 90,
      scaleX: { min: 3, max: 6 }, scaleY: { min: 2, max: 4 }, rotate: { start: 0, end: 720 }, tint: COLORS.fireworks,
    });
  }
}
