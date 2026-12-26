import { RIVALS, type CarSpec } from './cars';
import { findFeatures, GRAVITY, heightAt, type Bank, type Features } from './features';
import type { Level } from './levels';
import { addToTrail, TRAIL_STEP } from './ghost';
import { launchRocket, moveRocket, ROCKET_SPEED, type Rocket } from './rocket';
import { handling } from './surfaces';
import { angleDiff, type Track } from './track';

/** Cała symulacja wyścigu, bez rysowania. Ekran wyścigu tylko pokazuje to, co tu się dzieje. */

export const LAPS = 3;
const STEP = 1 / 60;
export const COUNTDOWN = 3;
/** Auto bliżej ziemi niż tyle pikseli wciąż ma przyczepność. */
const TOUCH = 6;
/** O tyle najwyżej zwalnia auto na pierwszym miejscu. */
const LEADER_DRAG = 0.09;
/** Najszybciej, jak pagórek może wyrzucić auto w górę. Poza drogą skarpa nie wyrzuca wcale. */
const MAX_LIFT = 200;
/** Tak daleko za krawędzią drogi auto jeszcze nie zwalnia, a od drugiej liczby pobocze hamuje w pełni. */
const COAST = [150, 300] as const;
/** Od takiej temperatury silnik jest gorący, a przy 100 się przegrzewa. */
export const HOT = 75;
/** Jak szybko auto obraca się w powietrzu, w radianach na sekundę. */
const SPIN_SPEED = 2.4;
/** Auto to dwa koła zderzeniowe: z przodu i z tyłu. */
const CIRCLE_OFFSET = 32;
const CIRCLE_RADIUS = 35;

export type ItemKind = 'cone' | 'tires' | 'rock' | 'hole' | 'oil' | 'fuel' | 'repair' | 'coin' | 'bush' | 'decor';
/** To, czego gracz używa przeciwko innym. */
export type Weapon = 'rocket' | 'oil' | 'cannon' | 'hover';
/** Tylko latające auto ma działko i umie się unosić. */
const FOR_FLYERS: ReadonlySet<Weapon> = new Set(['cannon', 'hover']);
export const hasWeapon = (spec: CarSpec, weapon: Weapon): boolean => !!spec.flies || !FOR_FLYERS.has(weapon);
/** Co ile sekund broń jest znowu gotowa. */
export const RELOAD: Record<Weapon, number> = { rocket: 9, oil: 6, cannon: 3.5, hover: 9 };
/** Na początku wyścigu wszyscy jadą w tłoku, więc broń czeka. */
const FIRST_SHOT = 3;
/** Rozlany olej wysycha. */
const OIL_SECONDS = 20;
const ROCKET_DAMAGE = 16;
const MIN_HEALTH = 8;
/** Lot odrzutowca: ile sekund trwa, jak wysoko i ile sekund zajmuje lądowanie. */
const HOVER = { seconds: 4.5, height: 85, landing: 0.6 };
/** Seria z działka. Pocisk leci prosto, ale działko samo lekko celuje w auto przed sobą. */
const CANNON = { shells: 12, every: 0.07, speed: 2600, seconds: 0.38, aim: 0.4, hit: 60, slow: 0.95, damage: 1.2 };

export interface Item {
  kind: ItemKind;
  x: number;
  y: number;
  radius: number;
  /** Położenie na torze; ozdoby poza drogą go nie mają. */
  distance: number;
  offset: number;
  /** Czas wyścigu, do którego przedmiot jest schowany po zebraniu lub potrąceniu. */
  hiddenUntil: number;
  size: number;
  /** Kto rozlał ten olej. Rywale go nie widzą, więc w niego wjeżdżają. */
  owner?: Car;
}

export interface Controls {
  steer: number;
  gas: boolean;
  brake: boolean;
  weapon?: Weapon | null;
}

export interface Car {
  spec: CarSpec;
  /** Autem kieruje człowiek. Tylko takie auta zużywają paliwo, psują się i zbierają monety. */
  human: boolean;
  /** Autem steruje drugi telefon. Tutaj tylko odtwarzamy jego jazdę. */
  remote: RemoteCar | null;
  coins: number;
  ending: Ending | null;
  nextHit: number;
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  /** Wysokość auta i ziemi pod nim. W powietrzu te dwie się różnią. */
  z: number;
  ground: number;
  /** Koła są w powietrzu. */
  flying: boolean;
  /** Czy ten lot jest na tyle wysoki, że gra już go ogłosiła. */
  jumped: boolean;
  /** Tempo obracania w powietrzu. */
  spinSpeed: number;
  vz: number;
  steer: number;
  fuel: number;
  health: number;
  /** Droga przejechana od linii startu, przez wszystkie okrążenia. */
  progress: number;
  offset: number;
  slipUntil: number;
  lostSince: number | null;
  stuckSince: number | null;
  /** Temperatura silnika od 0 do 100. Przegrzany jedzie wolno, aż ostygnie. */
  heat: number;
  overheated: boolean;
  finishedAt: number | null;
  lane: number;
  touching: Set<Item>;
  /** Do tej chwili odrzutowiec się unosi. */
  hoverUntil: number;
  /** Ile pocisków zostało w serii z działka i kiedy wyleci następny. */
  shells: number;
  nextShell: number;
  /** Czas wyścigu, od którego broń jest gotowa. */
  readyAt: Record<Weapon, number>;
  /** Położenie krok wcześniej, do płynnego rysowania między krokami. */
  before: Place;
}

/** Pocisk z działka. */
export interface Shell {
  owner: Car;
  x: number;
  y: number;
  z: number;
  angle: number;
  age: number;
}

/** Ostatnia wiadomość o aucie z drugiego telefonu, przesuwana dalej z jego prędkością. */
interface RemoteCar {
  x: number;
  y: number;
  z: number;
  angle: number;
  vx: number;
  vy: number;
  /** Kąt z wiadomości i to, jak szybko auto się obraca, w radianach na sekundę. */
  sentAngle: number;
  turn: number;
  flying: boolean;
  progress: number;
  /** Czas wyścigu, z którego pochodzi wiadomość, i to, ile minęło od jej przyjścia. */
  time: number;
  age: number;
}

/** Wyścig przez internet: auto drugiego gracza i to, kto liczy ruch rywali. */
export interface Online {
  friend: CarSpec;
  isHost: boolean;
}

export interface Place {
  x: number;
  y: number;
  z: number;
  ground: number;
  angle: number;
}

export type Ending = 'finish' | 'fuel' | 'crash';
export type WorldEvent =
  | { type: 'beep' | 'go' | 'jump' | 'land' | 'respawn' | 'lap' | 'hot' | 'overheat'; x: number; y: number; car: Car }
  | { type: 'hit'; x: number; y: number; car: Car; power: number }
  | { type: 'item'; x: number; y: number; car: Car; item: Item }
  | { type: 'fire'; x: number; y: number; car: Car; weapon: Weapon; target: Car | null }
  | { type: 'shot'; x: number; y: number; z: number; car: Car }
  | { type: 'spark'; x: number; y: number; z: number; car: Car; target: Car }
  | { type: 'boom'; x: number; y: number; z: number; car: Car; target: Car | null }
  | { type: 'end'; x: number; y: number; car: Car; ending: Ending };

/** Po tylu sekundach bez wiadomości auto z drugiego telefonu zwalnia i czeka. */
const REMOTE_PATIENCE = 0.6;

/** Nad drogą nawierzchnia nie ma znaczenia. */
const IN_AIR = { grip: 0.85, speed: 1, accel: 1 };

const IDLE: Controls = { steer: 0, gas: false, brake: false };

const ITEM_RADIUS: Record<ItemKind, number> = {
  cone: 26, tires: 40, rock: 44, hole: 44, oil: 62, fuel: 48, repair: 48, coin: 44, bush: 58, decor: 46,
};
const SOLID: ReadonlySet<ItemKind> = new Set(['tires', 'rock', 'decor']);

export class World {
  time = -COUNTDOWN;
  readonly player: Car;
  /** Gracz, a w grze we dwóch obaj gracze. */
  readonly humans: Car[];
  /** Drugi gracz w wyścigu przez internet. */
  readonly friend: Car | null = null;
  readonly rivals: Car[];
  readonly cars: Car[];
  readonly items: Item[] = [];
  /** Olej rozlany przez graczy, też należy do items. */
  readonly spills: Item[] = [];
  rockets: Rocket[] = [];
  shells: Shell[] = [];
  readonly features: Features;
  /** Trzy pasy, po których jeżdżą rywale i na których leżą przedmioty. */
  private readonly lanes: readonly number[];
  /** Przejazd gracza, zapisywany co TRAIL_STEP sekundy. */
  readonly trail: number[] = [];
  private nextTrail = 0;
  private events: WorldEvent[] = [];
  private dryAt = new Map<Item, number>();
  private leftover = 0;

  constructor(
    readonly track: Track,
    readonly level: Level,
    playerSpec: CarSpec,
    private readonly random: () => number = Math.random,
    secondSpec: CarSpec | null = null,
    readonly online: Online | null = null,
  ) {
    // Na starcie stoją zawsze cztery auta.
    const rivals = secondSpec || online ? RIVALS.slice(0, 2) : RIVALS;
    this.rivals = rivals.map((spec, i) => this.placeCar(spec, -140 - i * 170, i % 2 ? 80 : -80));
    // Na obu telefonach te same auta stoją w tych samych miejscach.
    const side = online && !online.isHost ? -80 : 80;
    this.player = this.placeCar(playerSpec, -140 - rivals.length * 170, side, true);
    this.humans = [this.player];
    if (secondSpec) this.humans.push(this.placeCar(secondSpec, -140 - rivals.length * 170, -80, true));
    if (online) {
      this.friend = this.placeCar(online.friend, -140 - rivals.length * 170, -side);
      for (const car of online.isHost ? [this.friend] : [this.friend, ...this.rivals]) car.remote = standing(car);
    }
    this.cars = [...this.humans, ...(this.friend ? [this.friend] : []), ...this.rivals];
    this.features = findFeatures(track);
    const lane = track.spec.half * 0.6;
    this.lanes = [-lane, 0, lane];
    this.placeItems();
    this.placeDecor();
    this.placeBushes();
  }

  /** Wyścig trwa, dopóki jedzie choć jeden gracz. */
  get racing(): boolean {
    return this.time >= 0 && !this.over;
  }

  get over(): boolean {
    return this.humans.every((car) => car.ending !== null) && (!this.friend || this.friend.ending !== null);
  }

  lap(car: Car): number {
    return Math.min(LAPS, Math.max(1, Math.floor(car.progress / this.track.length) + 1));
  }

  place(car: Car): number {
    return this.ranking().indexOf(car) + 1;
  }

  /** Auta w kolejności od pierwszego miejsca. */
  ranking(): Car[] {
    return [...this.cars].sort((a, b) => (a.finishedAt ?? 1e9) - (b.finishedAt ?? 1e9) || b.progress - a.progress);
  }

  /** Czy auto jedzie pod prąd. */
  isWrongWay({ vx, vy, progress, angle }: Car): boolean {
    const road = this.track.angleAt(progress);
    return (
      Math.hypot(vx, vy) > 120 &&
      vx * Math.cos(road) + vy * Math.sin(road) < -80 &&
      Math.abs(angleDiff(angle, road)) > 1.8
    );
  }

  /** Przesuwa świat o podany czas i zwraca, co się w tym czasie wydarzyło. */
  update(seconds: number, ...controls: Controls[]): WorldEvent[] {
    this.events = [];
    // Po zacięciu telefonu nie nadrabiamy całej przerwy naraz.
    this.leftover = Math.min(this.leftover + seconds, STEP * 9);
    while (this.leftover >= STEP) {
      this.leftover -= STEP;
      this.step(controls);
    }
    return this.events;
  }

  /** Czas, z którego pochodzi miejsce zwracane przez seen. */
  get seenTime(): number {
    return this.time - STEP + this.leftover;
  }

  /** Gdzie auto widać teraz: między ostatnim a poprzednim krokiem. Ekran odświeża się w innym rytmie niż kroki. */
  seen(car: Car): Place {
    const t = this.leftover / STEP;
    const { before } = car;
    const between = (a: number, b: number) => a + (b - a) * t;
    return {
      x: between(before.x, car.x),
      y: between(before.y, car.y),
      z: between(before.z, car.z),
      ground: between(before.ground, car.ground),
      angle: before.angle + angleDiff(before.angle, car.angle) * t,
    };
  }

  /** To samo dla rakiety. */
  seenRocket({ x, y, z, angle }: Rocket): Pick<Place, 'x' | 'y' | 'z'> {
    const back = (STEP - this.leftover) * ROCKET_SPEED;
    return { x: x - Math.cos(angle) * back, y: y - Math.sin(angle) * back, z };
  }

  private step(controls: Controls[]): void {
    for (const car of this.cars) {
      const { x, y, z, ground, angle } = car;
      car.before = { x, y, z, ground, angle };
    }
    const before = Math.ceil(this.time);
    this.time += STEP;
    if (this.time < 0) {
      if (Math.ceil(this.time) !== before) this.emit('beep', this.player);
      return;
    }
    if (this.time < STEP) this.emit('go', this.player);

    this.humans.forEach((car, i) => this.drive(car, (car.ending === null && controls[i]) || IDLE));
    for (const car of this.cars) if (car.remote) this.follow(car, car.remote);
    for (const rival of this.rivals) if (!rival.remote) this.drive(rival, this.autopilot(rival));

    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) this.collideCars(this.cars[i]!, this.cars[j]!);
    }
    this.humans.forEach((car, i) => {
      const weapon = controls[i]?.weapon;
      if (weapon && car.ending === null && hasWeapon(car.spec, weapon) && this.time >= car.readyAt[weapon]) this.fire(car, weapon);
    });
    for (const car of this.cars) if (car.shells > 0 && this.time >= car.nextShell) this.shoot(car);
    this.shells = this.shells.filter((shell) => this.moveShell(shell));
    this.rockets = this.rockets.filter((rocket) => {
      const isOver = moveRocket(rocket, this.track, (distance, offset) => heightAt(this.track, this.features, distance, offset), STEP);
      if (isOver) this.explode(rocket);
      return !isOver;
    });
    for (const [spill, time] of this.dryAt) if (this.time > time) spill.hiddenUntil = Infinity;
    for (const car of this.cars) if (!car.remote) this.touchItems(car);
    if (this.time >= this.nextTrail) {
      this.nextTrail += TRAIL_STEP;
      addToTrail(this.trail, this.player);
    }
    for (const car of this.humans) if (car.ending === null) this.checkEnding(car);
  }

  private fire(car: Car, weapon: Weapon): void {
    car.readyAt[weapon] = this.time + RELOAD[weapon];
    const target = weapon === 'rocket' ? this.prey(car) : null;
    this.use(car, weapon, target);
    this.events.push({ type: 'fire', x: car.x, y: car.y, car, weapon, target });
  }

  /** Rakieta goni auto na pierwszym miejscu, a rakieta lidera to, które jest tuż za nim. */
  private prey(car: Car): Car | null {
    return this.ranking().find((other) => other !== car && other.finishedAt === null && other.ending === null) ?? null;
  }

  /** Wypuszcza rakietę albo olej. Tak samo robi drugi telefon, gdy dostanie o tym wiadomość. */
  use(car: Car, weapon: Weapon, target: Car | null): void {
    if (weapon === 'rocket') {
      this.rockets.push(launchRocket(car, target));
      return;
    }
    if (weapon === 'cannon') {
      car.shells = CANNON.shells;
      car.nextShell = this.time;
      return;
    }
    if (weapon === 'hover') {
      car.hoverUntil = this.time + HOVER.seconds;
      return;
    }
    const x = car.x - Math.cos(car.angle) * 150;
    const y = car.y - Math.sin(car.angle) * 150;
    const { distance, offset } = this.track.locate(x, y, car.progress);
    const spill: Item = { kind: 'oil', x, y, radius: ITEM_RADIUS.oil, distance, offset, hiddenUntil: -Infinity, size: 1, owner: car };
    this.items.push(spill);
    this.spills.push(spill);
    this.dryAt.set(spill, this.time + OIL_SECONDS);
  }

  private shoot(car: Car): void {
    car.shells--;
    car.nextShell = this.time + CANNON.every;
    // Raz z lewej, raz z prawej lufy.
    const side = car.shells % 2 ? 15 : -15;
    const x = car.x + Math.cos(car.angle) * 75 - Math.sin(car.angle) * side;
    const y = car.y + Math.sin(car.angle) * 75 + Math.cos(car.angle) * side;
    const z = car.z + 22;
    this.shells.push({ owner: car, x, y, z, angle: this.aim(car, x, y), age: 0 });
    this.events.push({ type: 'shot', x, y, z, car });
  }

  /** Kierunek na najbliższe auto z przodu, z poprawką na jego ruch, albo po prostu przed siebie. */
  private aim(car: Car, x: number, y: number): number {
    let best = CANNON.speed * CANNON.seconds;
    let angle = car.angle;
    for (const other of this.cars) {
      const distance = Math.hypot(other.x - x, other.y - y);
      if (other === car || distance > best) continue;
      const time = distance / CANNON.speed;
      const wanted = Math.atan2(other.y + other.vy * time - y, other.x + other.vx * time - x);
      if (Math.abs(angleDiff(car.angle, wanted)) > CANNON.aim) continue;
      best = distance;
      angle = wanted;
    }
    return angle;
  }

  /** Zwraca false, gdy pocisk trafił albo doleciał do końca. */
  private moveShell(shell: Shell): boolean {
    shell.age += STEP;
    shell.x += Math.cos(shell.angle) * CANNON.speed * STEP;
    shell.y += Math.sin(shell.angle) * CANNON.speed * STEP;
    const target = this.cars.find((car) => car !== shell.owner && Math.hypot(car.x - shell.x, car.y - shell.y) < CANNON.hit);
    if (!target) return shell.age < CANNON.seconds;
    this.events.push({ type: 'spark', x: target.x, y: target.y, z: target.z + 25, car: shell.owner, target });
    if (target.remote) return false;
    target.vx *= CANNON.slow;
    target.vy *= CANNON.slow;
    this.wound(target, CANNON.damage);
    return false;
  }

  /** Broń uszkadza auto, ale nigdy nie psuje go do końca. */
  private wound(car: Car, amount: number): void {
    const { health } = car;
    this.damage(car, amount);
    car.health = Math.max(car.health, Math.min(health, MIN_HEALTH));
  }

  private explode({ x, y, z, owner, target }: Rocket): void {
    const isHit = target !== null && target.finishedAt === null && Math.hypot(target.x - x, target.y - y) < 200;
    this.events.push({ type: 'boom', x, y, z, car: owner, target: isHit ? target : null });
    // Auto z drugiego telefonu odczuje trafienie tam.
    if (!isHit || target.remote) return;
    target.vx *= 0.3;
    target.vy *= 0.3;
    target.vz = 260;
    target.slipUntil = this.time + 1.3;
    this.wound(target, ROCKET_DAMAGE);
  }

  /** Kto wygrał ten pojedynek. Kto dojechał, wygrywa z tym, kto nie dojechał. Null oznacza remis. */
  winner(a: Car, b: Car): Car | null {
    if (a.ending !== 'finish' && b.ending !== 'finish') return null;
    return this.place(a) < this.place(b) ? a : b;
  }

  /** Auta, o których drugi telefon musi wiedzieć ode mnie: moje, a od założyciela pokoju także rywale. */
  packCars(): number[][] {
    return (this.online?.isHost ? [this.player, ...this.rivals] : [this.player]).map((car) => packCar(car, this.isHovering(car)));
  }

  /** Numer auta, który na obu telefonach znaczy to samo: założyciel pokoju, gość, a potem rywale. */
  carNumber(car: Car): number {
    return this.sharedCars().indexOf(car);
  }

  /** Drugi gracz użył broni na swoim telefonie. */
  friendFires(weapon: Weapon, target: number): void {
    if (this.friend) this.use(this.friend, weapon, this.sharedCars()[target] ?? null);
  }

  private sharedCars(): Car[] {
    const friend = this.friend ? [this.friend] : [];
    return [...(this.online?.isHost === false ? [...friend, this.player] : [this.player, ...friend]), ...this.rivals];
  }

  /** Przyjmuje miejsca aut z drugiego telefonu. */
  unpackCars(time: number, packed: number[][]): void {
    if (!this.friend) return;
    const cars = this.online?.isHost ? [this.friend] : [this.friend, ...this.rivals];
    cars.forEach((car, i) => {
      if (packed[i] && car.remote && time > car.remote.time) unpackCar(car, car.remote, time, Math.max(0, Math.min(0.4, this.time - time)), packed[i]);
    });
  }

  /** Wyścig przez internet nie czeka na nikogo. Kto na chwilę wyszedł z gry, wraca do bieżącego czasu. */
  catchUp(time: number): void {
    if (time - this.time > 0.4) this.time = time;
  }

  /** Auto z drugiego telefonu płynie do miejsca z ostatniej wiadomości. */
  private follow(car: Car, remote: RemoteCar): void {
    remote.age += STEP;
    const isLive = remote.age < REMOTE_PATIENCE;
    if (isLive) {
      remote.x += remote.vx * STEP;
      remote.y += remote.vy * STEP;
      if (remote.age < 0.2) remote.angle += remote.turn * STEP;
    }
    car.vx = isLive ? remote.vx : 0;
    car.vy = isLive ? remote.vy : 0;
    const isFar = Math.hypot(remote.x - car.x, remote.y - car.y) > 400;
    const ease = isFar ? 1 : 0.14;
    car.x += car.vx * STEP;
    car.y += car.vy * STEP;
    car.x += (remote.x - car.x) * ease;
    car.y += (remote.y - car.y) * ease;
    car.angle += angleDiff(car.angle, remote.angle) * Math.max(ease, 0.2);
    const spot = this.track.locate(car.x, car.y, isFar ? remote.progress : car.progress);
    car.progress = spot.distance;
    car.offset = spot.offset;
    car.ground = this.heightAt(car);
    car.flying = remote.flying;
    car.z = remote.flying ? Math.max(car.ground, car.z + (remote.z - car.z) * 0.25) : car.ground + (car.z - car.ground) * 0.6;
    if (isFar) car.before = { x: car.x, y: car.y, z: car.z, ground: car.ground, angle: car.angle };
  }

  private drive(car: Car, controls: Controls): void {
    const { spec } = car;
    const oldAngle = car.angle;
    const cos = Math.cos(oldAngle);
    const sin = Math.sin(oldAngle);
    let forward = car.vx * cos + car.vy * sin;
    let sideways = -car.vx * sin + car.vy * cos;

    car.steer += (controls.steer - car.steer) * Math.min(1, STEP * 9);

    if (car.flying) {
      // W powietrzu silnik szybko stygnie.
      car.heat = Math.max(0, car.heat - 20 * STEP);
      if (car.human && car.jumped) this.spinInAir(car, controls);
    } else {
      // Pod górę auto zwalnia, a z górki się rozpędza.
      const hovering = this.isHovering(car);
      const slope = hovering ? 0 : (this.heightAt(car, 20) - this.heightAt(car, -20)) / 40;
      forward -= slope * 420 * STEP;
      const slipping = !hovering && this.time < car.slipUntil;
      const rough = hovering ? 0 : Math.max(0, Math.min(1, (this.beside(car) - COAST[0]) / (COAST[1] - COAST[0])));
      const hasFuel = car.fuel > 0;
      // Mocno uszkodzone auto jedzie wolniej.
      const condition = car.health > 40 ? 1 : 0.8 + car.health / 200;
      const surface = hovering ? IN_AIR : handling(this.track.spec.surface, spec);
      const top = spec.speed * surface.speed * condition * (car.overheated ? 0.55 : 1) * this.leaderDrag(car) * (1 - rough * (1 - spec.offroad));

      if (car.human) this.warm(car, controls, forward / top);
      if (controls.gas && hasFuel) {
        if (forward < top) forward = Math.min(top, forward + spec.accel * surface.accel * (1.15 - 0.75 * Math.max(0, forward / top)) * STEP);
        if (car.human) car.fuel = Math.max(0, car.fuel - (100 / (this.level.fuelSeconds * spec.tank)) * STEP);
      } else if (!controls.brake) {
        forward -= Math.sign(forward) * Math.min(Math.abs(forward), (hasFuel ? 200 : 120) * STEP);
      }
      if (controls.brake) {
        if (forward > 0) forward = Math.max(0, forward - 1100 * STEP);
        else if (!controls.gas && hasFuel) forward = Math.max(-240, forward - 420 * STEP);
      }
      if (forward > top) forward = Math.max(top, forward - (300 + 700 * rough) * STEP);

      const grip = 7.5 * spec.grip * surface.grip * (slipping ? 0.12 : 1);
      sideways *= Math.exp(-grip * STEP);

      const turning = Math.min(1, Math.abs(forward) / 260) * Math.sign(forward);
      car.angle += car.steer * turning * 2.5 * Math.sqrt(spec.grip) * STEP;
      if (slipping) car.angle += Math.sin(this.time * 13) * 2.2 * STEP;
    }

    car.vx = forward * cos - sideways * sin;
    car.vy = forward * sin + sideways * cos;
    car.x += car.vx * STEP;
    car.y += car.vy * STEP;
    this.trackProgress(car);
    this.rescue(car, controls);
  }

  private isHovering(car: Car): boolean {
    return this.time < car.hoverUntil;
  }

  /** W powietrzu strzałki obracają auto. Po ich puszczeniu ustawia się ono samo w stronę lotu. */
  private spinInAir(car: Car, controls: Controls): void {
    const back = angleDiff(car.angle, Math.atan2(car.vy, car.vx));
    const wanted = controls.steer ? controls.steer * SPIN_SPEED : Math.max(-SPIN_SPEED, Math.min(SPIN_SPEED, back * 5));
    car.spinSpeed += (wanted - car.spinSpeed) * Math.min(1, STEP * 6);
    car.angle += car.spinSpeed * STEP;
  }

  /** Silnik grzeje się od jazdy z pełną prędkością, a stygnie przy hamowaniu i w zakrętach. */
  private warm(car: Car, controls: Controls, load: number): void {
    const before = car.heat;
    if (controls.brake) car.heat -= 40 * STEP;
    else if (car.overheated) car.heat -= 16 * STEP;
    else if (load > 0.8) car.heat += (100 / (this.level.heatSeconds * car.spec.cooling)) * STEP;
    else car.heat -= 5 * STEP;
    car.heat = Math.max(0, Math.min(100, car.heat));
    if (car.heat <= 45) car.overheated = false;
    if (car.overheated || car.heat <= before) return;
    if (car.heat >= 100) {
      car.overheated = true;
      this.emit('overheat', car);
    } else if (car.heat >= HOT && before < HOT) this.emit('hot', car);
  }

  /** Kto dodaje gazu i stoi, bo o coś się zaparł, wraca na środek drogi. */
  private rescue(car: Car, controls: Controls): void {
    const moving = Math.hypot(car.vx, car.vy) > 50;
    if (!controls.gas || moving || car.fuel <= 0) car.stuckSince = null;
    else if (car.stuckSince === null) car.stuckSince = this.time;
    else if (this.time - car.stuckSince > 1.5) this.respawn(car);
  }

  /** Jak daleko auto jest za krawędzią drogi. Ujemne na drodze. */
  private beside(car: Car): number {
    return Math.abs(car.offset) - this.track.spec.half - 15;
  }

  /** Wysokość ziemi pod autem albo kawałek przed nim i obok niego. */
  heightAt(car: Car, ahead = 0, aside = 0): number {
    const turn = car.angle - this.track.angleAt(car.progress);
    const along = ahead * Math.cos(turn) - aside * Math.sin(turn);
    const across = ahead * Math.sin(turn) + aside * Math.cos(turn);
    return heightAt(this.track, this.features, car.progress + along, car.offset + across);
  }

  /** Auto jedzie po ziemi, a gdy ona opada szybciej, niż auto spada, odrywa się i leci. */
  private followGround(car: Car, previousGround: number): void {
    if (this.isHovering(car)) {
      // Odrzutowiec płynnie wznosi się i ląduje, a skręca tak jak na ziemi.
      const height = HOVER.height * Math.min(1, (car.hoverUntil - this.time) / HOVER.landing);
      car.z += (car.ground + height - car.z) * Math.min(1, STEP * 7);
      Object.assign(car, { vz: 0, flying: false, jumped: false, spinSpeed: 0 });
      return;
    }
    const climb = (car.ground - previousGround) / STEP;
    const fall = car.vz - GRAVITY * this.track.spec.theme.gravity * STEP;
    const z = car.z + fall * STEP;
    if (z > car.ground) {
      car.z = z;
      car.vz = fall;
    } else {
      if (car.flying && car.human && climb - car.vz > 190) this.emit('land', car);
      car.z = car.ground;
      car.vz = Math.max(-600, Math.min(this.beside(car) > 0 ? 0 : MAX_LIFT, climb));
    }
    car.flying = car.z - car.ground > TOUCH;
    if (!car.flying) {
      car.jumped = false;
      car.spinSpeed = 0;
    } else if (!car.jumped && car.z - car.ground > 26) {
      car.jumped = true;
      if (car.human) this.emit('jump', car);
    }
  }

  /** Kto wjedzie na górną krawędź rampy, wyskakuje w górę jak na deskorolce i ląduje z powrotem na drodze. */
  private launch(car: Car): void {
    const bank = this.bankAt(car.progress);
    const { half, theme } = this.track.spec;
    const speed = Math.hypot(car.vx, car.vy);
    if (!bank || car.flying || this.isHovering(car) || speed < 260 || Math.abs(car.offset) > half + 15 || car.offset * bank.outer < half * 0.8) return;
    const road = this.track.angleAt(car.progress);
    const along = car.vx * Math.cos(road) + car.vy * Math.sin(road);
    const outward = (car.vy * Math.cos(road) - car.vx * Math.sin(road)) * bank.outer;
    // Lekkie zawadzenie o krawędź nie wybija auta, trzeba na nią wjechać.
    if (outward < 90) return;
    const gravity = GRAVITY * theme.gravity;
    car.vz = (210 + speed * 0.27) * Math.sqrt(theme.gravity);
    // Droga w tym czasie skręca, więc lot jest lekko do środka zakrętu. Kierunek auta się nie zmienia.
    const curve = Math.abs(this.track.bend(car.progress, car.progress + 200)) / 200;
    const inward = Math.min(speed * 0.6, 30 + (along * along * curve * car.vz) / gravity) * bank.outer;
    car.vx = along * Math.cos(road) + inward * Math.sin(road);
    car.vy = along * Math.sin(road) - inward * Math.cos(road);
  }

  private bankAt(progress: number): Bank | null {
    const { length } = this.track;
    const here = ((progress % length) + length) % length;
    return this.features.banks.find((bank) => here > bank.from && here < bank.to) ?? null;
  }

  private trackProgress(car: Car): void {
    const { length } = this.track;
    const previous = car.progress;
    const place = this.track.locate(car.x, car.y, previous);
    car.progress = place.distance;
    car.offset = place.offset;

    const previousGround = car.ground;
    car.ground = this.heightAt(car);
    this.launch(car);
    this.followGround(car, previousGround);

    const lap = Math.floor(car.progress / length);
    if (car.human && lap > Math.floor(previous / length) && lap > 0 && lap < LAPS) this.emit('lap', car);
    if (car.progress >= LAPS * length && car.finishedAt === null) car.finishedAt = this.time;

    // Kto zgubi drogę, wraca na nią po chwili.
    if (Math.abs(car.offset) < this.track.spec.half + 305) car.lostSince = null;
    else if (car.lostSince === null) car.lostSince = this.time;
    else if (this.time - car.lostSince > 1.2) this.respawn(car);
  }

  private respawn(car: Car): void {
    const spot = this.track.at(car.progress);
    Object.assign(car, { x: spot.x, y: spot.y, vx: 0, vy: 0, vz: 0, flying: false, jumped: false, spinSpeed: 0, hoverUntil: 0, offset: 0, lostSince: null, stuckSince: null });
    car.angle = this.track.angleAt(car.progress);
    car.ground = this.heightAt(car);
    car.z = car.ground;
    car.before = { x: car.x, y: car.y, z: car.z, ground: car.ground, angle: car.angle };
    if (car.human) this.emit('respawn', car);
  }

  /** Kierowca komputerowy: patrzy przed siebie, zwalnia przed zakrętem i omija przeszkody. */
  autopilot(car: Car): Controls {
    const speed = Math.hypot(car.vx, car.vy);
    this.chooseLane(car);
    const target = this.track.at(car.progress + 170 + speed * 0.22, car.lane);
    const turn = angleDiff(car.angle, Math.atan2(target.y - car.y, target.x - car.x));
    const bend = Math.abs(this.track.bend(car.progress + 60, car.progress + 520));
    const pace = car.human ? 1 : this.level.rivalPace * this.rubberBand(car) * this.leaderDrag(car);
    const wanted = car.spec.speed * handling(this.track.spec.surface, car.spec).speed * pace * (1 - Math.min(0.4, bend * 0.25));
    return {
      steer: Math.max(-1, Math.min(1, turn * 3)),
      gas: speed < wanted,
      brake: speed > wanted * 1.2,
    };
  }

  /** Pierwsze auto jedzie trochę wolniej, tym bardziej, im dalej uciekło, żeby reszta mogła je dogonić. */
  private leaderDrag(car: Car): number {
    if (car.finishedAt !== null) return 1;
    let second = -Infinity;
    for (const other of this.cars) if (other !== car && other.finishedAt === null && other.ending === null) second = Math.max(second, other.progress);
    const lead = car.progress - second;
    return lead > 0 && second > -Infinity ? 1 - LEADER_DRAG * Math.min(1, (lead + 200) / 1200) : 1;
  }

  /** Rywale lekko czekają na gracza albo go gonią, żeby wyścig był ciekawy. */
  private rubberBand(car: Car): number {
    if (car.finishedAt !== null) return 0.6;
    const lead = car.progress - Math.max(this.friend?.progress ?? -Infinity, ...this.humans.map((human) => human.progress));
    return 1 - Math.max(-0.16, Math.min(0.2, lead / 5000));
  }

  private chooseLane(car: Car): void {
    const { length } = this.track;
    const ahead = this.items.filter((item) => {
      if (item.kind === 'decor' || item.kind === 'bush' || (item.owner && !car.human) || this.time < item.hiddenUntil) return false;
      const gap = (((item.distance - car.progress) % length) + length) % length;
      return gap < 520;
    });
    // Komputer jadący za gracza (w testach) zbiera przedmioty, rywale zostawiają je graczowi.
    const isGood = (item: Item) => item.kind === 'fuel' || item.kind === 'repair' || item.kind === 'coin';
    const cost = (lane: number) => {
      let sum = Math.abs(lane - car.lane) * 0.004;
      for (const item of ahead) {
        if (Math.abs(item.offset - lane) > item.radius + 42) continue;
        if (!isGood(item)) sum += 3;
        else if (car.human) sum -= item.kind === 'fuel' ? 2 : 1;
      }
      return sum;
    };
    car.lane = [car.lane, ...this.lanes].reduce((best, lane) => (cost(lane) < cost(best) ? lane : best));
  }

  private collideCars(a: Car, b: Car): void {
    if ((a.remote && b.remote) || Math.abs(a.z - b.z) > 30 || Math.hypot(a.x - b.x, a.y - b.y) > 150) return;
    let deepest = 0;
    let nx = 0;
    let ny = 0;
    for (const p of circles(a)) {
      for (const q of circles(b)) {
        const distance = Math.hypot(q.x - p.x, q.y - p.y) || 1;
        const overlap = CIRCLE_RADIUS * 2 - distance;
        if (overlap > deepest) {
          deepest = overlap;
          nx = (q.x - p.x) / distance;
          ny = (q.y - p.y) / distance;
        }
      }
    }
    if (deepest === 0) return;

    // Cięższe auto mniej się odbija.
    const share = b.spec.armor / (a.spec.armor + b.spec.armor);
    // Auto z drugiego telefonu odbija się tam, a tutaj tylko moje.
    if (!a.remote) {
      a.x -= nx * deepest * share;
      a.y -= ny * deepest * share;
    }
    if (!b.remote) {
      b.x += nx * deepest * (1 - share);
      b.y += ny * deepest * (1 - share);
    }
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing <= 0) return;
    const push = closing * 1.5;
    if (!a.remote) {
      a.vx -= nx * push * share;
      a.vy -= ny * push * share;
    }
    if (!b.remote) {
      b.vx += nx * push * (1 - share);
      b.vy += ny * push * (1 - share);
    }

    for (const car of [a, b]) {
      // Przy ocieraniu się uszkodzenia nie sumują się w każdej klatce.
      if (!car.human || closing <= 60 || this.time <= car.nextHit) continue;
      car.nextHit = this.time + 0.5;
      this.damage(car, closing * 0.03);
      this.events.push({ type: 'hit', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, car, power: closing });
    }
  }

  private touchItems(car: Car): void {
    for (const item of this.items) {
      if (this.time < item.hiddenUntil) continue;
      const near = Math.hypot(item.x - car.x, item.y - car.y) < item.radius + CIRCLE_OFFSET + CIRCLE_RADIUS;
      const hit = near && circles(car).find((c) => Math.hypot(item.x - c.x, item.y - c.y) < item.radius + CIRCLE_RADIUS * 0.85);
      if (!hit) {
        car.touching.delete(item);
        continue;
      }
      if (item.kind === 'fuel' || item.kind === 'repair' || item.kind === 'coin') {
        if (car.human && car.ending === null) this.collect(car, item);
        continue;
      }
      // W powietrzu przelatuje się nad przeszkodami.
      if (car.z - car.ground > 14) continue;
      if (SOLID.has(item.kind)) this.bounce(car, item, hit);
      else if (!car.touching.has(item)) this.runOver(car, item);
      car.touching.add(item);
    }
  }

  private collect(car: Car, item: Item): void {
    if (item.kind === 'fuel') car.fuel = Math.min(100, car.fuel + 35);
    if (item.kind === 'repair') car.health = Math.min(100, car.health + 35);
    if (item.kind === 'coin') car.coins++;
    // Moneta jest jedna na wyścig, paliwo i naprawa wracają na następne okrążenie.
    // We dwóch wracają szybciej, żeby starczyło dla jadącego z tyłu.
    item.hiddenUntil = item.kind === 'coin' ? Infinity : this.time + (this.humans.length > 1 ? 1.5 : 9);
    this.events.push({ type: 'item', x: item.x, y: item.y, car, item });
  }

  private runOver(car: Car, item: Item): void {
    const speed = Math.hypot(car.vx, car.vy);
    let slow = 1;
    if (item.kind === 'cone') {
      slow = 0.88;
      this.damage(car, 2);
      item.hiddenUntil = this.time + 6;
    }
    if (item.kind === 'hole') {
      slow = 0.62;
      this.damage(car, 2 + speed * 0.007);
    }
    if (item.kind === 'oil') {
      car.slipUntil = this.time + (item.owner ? 1.4 : 1);
      if (item.owner) slow = 0.7;
    }
    if (item.kind === 'bush') slow = 0.72;
    car.vx *= slow;
    car.vy *= slow;
    if (car.human) this.events.push({ type: 'item', x: item.x, y: item.y, car, item });
  }

  private bounce(car: Car, item: Item, circle: { x: number; y: number }): void {
    const distance = Math.hypot(circle.x - item.x, circle.y - item.y) || 1;
    const nx = (circle.x - item.x) / distance;
    const ny = (circle.y - item.y) / distance;
    const overlap = item.radius + CIRCLE_RADIUS * 0.85 - distance;
    car.x += nx * overlap;
    car.y += ny * overlap;
    const closing = -(car.vx * nx + car.vy * ny);
    if (closing <= 0) return;
    const bounciness = item.kind === 'tires' ? 1.7 : 1.35;
    car.vx += nx * closing * bounciness;
    car.vy += ny * closing * bounciness;
    if (closing < 60) return;
    // Przeszkoda na drodze rozpada się po uderzeniu, żeby nikt na niej nie utknął.
    if (item.kind !== 'decor') item.hiddenUntil = this.time + 8;
    this.damage(car, closing * (item.kind === 'tires' ? 0.012 : 0.03));
    if (car.human) this.events.push({ type: 'hit', x: circle.x, y: circle.y, car, power: closing });
  }

  private damage(car: Car, amount: number): void {
    // Rywale odbijają się i zwalniają, ale zawsze dojeżdżają do mety.
    if (!car.human || car.ending !== null) return;
    car.health = Math.max(0, car.health - (amount * this.level.damage) / car.spec.armor);
  }

  private checkEnding(car: Car): void {
    if (car.finishedAt !== null) car.ending = 'finish';
    else if (car.health <= 0) car.ending = 'crash';
    else if (car.fuel <= 0 && !car.flying && Math.hypot(car.vx, car.vy) < 25) car.ending = 'fuel';
    if (car.ending) this.events.push({ type: 'end', x: car.x, y: car.y, car, ending: car.ending });
  }

  private emit(type: 'beep' | 'go' | 'jump' | 'land' | 'respawn' | 'lap' | 'hot' | 'overheat', car: Car): void {
    this.events.push({ type, x: car.x, y: car.y, car });
  }

  private placeCar(spec: CarSpec, progress: number, offset: number, human = false): Car {
    const spot = this.track.at(progress, offset);
    const angle = this.track.angleAt(progress);
    return {
      spec, human, remote: null, coins: 0, ending: null, nextHit: 0, x: spot.x, y: spot.y, angle, vx: 0, vy: 0, z: 0, ground: 0, flying: false, jumped: false, spinSpeed: 0, vz: 0, steer: 0,
      fuel: 100, health: 100, progress, offset, slipUntil: 0, lostSince: null, stuckSince: null, heat: 0, overheated: false, finishedAt: null,
      lane: offset, touching: new Set(), readyAt: { rocket: FIRST_SHOT, oil: FIRST_SHOT, cannon: FIRST_SHOT, hover: FIRST_SHOT }, hoverUntil: 0, shells: 0, nextShell: 0, before: { x: spot.x, y: spot.y, z: 0, ground: 0, angle },
    };
  }

  private placeItems(): void {
    const { length } = this.track;
    const { hills, crossings, banks } = this.features;
    const lane = () => this.lanes[Math.floor(this.random() * this.lanes.length)]!;
    const taken = (d: number) => crossings.some((crossing) => Math.abs(d - crossing) < this.track.spec.half + 155);

    // Na szczytach największych pagórków czekają monety.
    for (const { from, to } of hills) {
      if (to - from < 600) continue;
      for (const k of [0.44, 0.52, 0.6]) this.addItem('coin', from + (to - from) * k, 0);
    }
    // Monety przy wysokiej krawędzi zachęcają do jazdy po rampie.
    for (const { from, to, outer } of banks) {
      for (let d = from + 100; d < to - 60; d += 170) this.addItem('coin', d, outer * this.track.spec.half * 0.66);
    }
    // Kanistry i klucze są rozłożone równo, a na długich trasach jest ich więcej, żeby zawsze dało się dojechać.
    const supply = (kind: ItemKind, count: number, shift: number) => {
      for (let i = 0; i < count; i++) {
        let distance = (length * (i + shift)) / count;
        while (taken(distance) || this.items.some((item) => Math.abs(item.distance - distance) < 90)) distance += 40;
        this.addItem(kind, distance, lane());
      }
    };
    supply('fuel', Math.max(2, Math.round(length / 4500)), 0.6);
    supply('repair', Math.max(1, Math.round(length / 9000)), 0.55);

    const obstacles: ItemKind[] = ['cone', 'hole', 'tires', 'oil', 'hole', 'rock', 'hole', 'cone'];
    let turn = Math.floor(this.random() * obstacles.length);
    for (let d = 700; d < length - 500; d += this.level.obstacleGap * (0.8 + this.random() * 0.4)) {
      if (taken(d)) continue;
      const bank = banks.find(({ from, to }) => d > from - 150 && d < to + 60);
      if (bank) {
        // Na rampie górą jedzie się po monety, a dołem trzeba ominąć dołek.
        this.addItem('hole', d, bank.outer * this.track.spec.half * -0.6);
        continue;
      }
      if (this.items.some((item) => Math.abs(item.distance - d) < 130)) continue;
      const spot = lane();
      this.addItem(obstacles[turn++ % obstacles.length]!, d, spot);
      if (this.random() < 0.4) this.addItem('coin', d, spot === 0 ? this.lanes[this.random() < 0.5 ? 0 : 2]! : -spot);
    }
  }

  private addItem(kind: ItemKind, distance: number, offset: number): void {
    const { x, y } = this.track.at(distance, offset);
    this.items.push({ kind, x, y, radius: ITEM_RADIUS[kind], distance, offset, hiddenUntil: -Infinity, size: 1 });
  }

  private placeDecor(): void {
    const { minX, minY, maxX, maxY } = this.track.bounds;
    const between = (a: number, b: number) => a + (b - a) * this.random();
    for (let i = 0; i < 260; i++) {
      const x = between(minX - 900, maxX + 900);
      const y = between(minY - 900, maxY + 900);
      // Ozdoba stoi pionowo, więc zasłania też miejsca za sobą. Droga musi tam być wolna.
      const isClear = [0, 70, 140].every((back) => this.track.distanceToRoad(x - back, y - back) > this.track.spec.half + (back ? 60 : 260));
      if (!isClear) continue;
      const size = between(0.8, 1.3);
      this.items.push({ kind: 'decor', x, y, radius: ITEM_RADIUS.decor * size, distance: 0, offset: 0, hiddenUntil: -Infinity, size });
    }
  }

  /** Miękkie krzaki kawałek za drogą. Wyhamują auto, które wypadło z trasy, ale go nie uszkodzą. */
  private placeBushes(): void {
    const { half } = this.track.spec;
    for (let d = 60; d < this.track.length; d += 85 + this.random() * 60) {
      const side = this.random() < 0.5 ? -1 : 1;
      const offset = side * (half + 175 + this.random() * 70);
      const { x, y } = this.track.at(d, offset);
      if (this.track.distanceToRoad(x, y) < half + 150) continue;
      const size = 0.85 + this.random() * 0.35;
      this.items.push({ kind: 'bush', x, y, radius: ITEM_RADIUS.bush * size, distance: d, offset, hiddenUntil: -Infinity, size });
    }
  }
}

const standing = ({ x, y, z, angle, progress }: Car): RemoteCar => ({ x, y, z, angle, sentAngle: angle, progress, vx: 0, vy: 0, turn: 0, flying: false, time: -Infinity, age: 0 });

function packCar({ x, y, z, angle, vx, vy, flying, progress, finishedAt }: Car, isHovering: boolean): number[] {
  return [x, y, z, angle * 100, vx, vy, Number(flying || isHovering), progress, finishedAt === null ? -1 : finishedAt * 1000].map(Math.round);
}

function unpackCar(car: Car, remote: RemoteCar, time: number, delay: number, packed: number[]): void {
  const [x = 0, y = 0, z = 0, angle = 0, vx = 0, vy = 0, flying = 0, progress = 0, finishedAt = -1] = packed;
  const passed = time - remote.time;
  const turn = passed < 0.5 ? angleDiff(remote.sentAngle, angle / 100) / passed : 0;
  // Wiadomość szła chwilę, więc auto jest już kawałek dalej.
  Object.assign(remote, { x: x + vx * delay, y: y + vy * delay, z, angle: angle / 100 + turn * Math.min(delay, 0.2), sentAngle: angle / 100, vx, vy, turn, flying: flying === 1, progress, time, age: 0 });
  if (finishedAt >= 0) car.finishedAt ??= finishedAt / 1000;
}

function circles(car: Car): { x: number; y: number }[] {
  const dx = Math.cos(car.angle) * CIRCLE_OFFSET;
  const dy = Math.sin(car.angle) * CIRCLE_OFFSET;
  return [{ x: car.x + dx, y: car.y + dy }, { x: car.x - dx, y: car.y - dy }];
}
