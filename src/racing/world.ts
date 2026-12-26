import { RIVALS, type CarSpec } from './cars';
import { findFeatures, GRAVITY, heightAt, type Bank, type Features } from './features';
import type { Level } from './levels';
import { handling } from './surfaces';
import { angleDiff, type Track } from './track';

/** Cała symulacja wyścigu, bez rysowania. Ekran wyścigu tylko pokazuje to, co tu się dzieje. */

export const LAPS = 3;
const STEP = 1 / 60;
const COUNTDOWN = 3;
/** Auto bliżej ziemi niż tyle pikseli wciąż ma przyczepność. */
const TOUCH = 6;
/** Od takiej temperatury silnik jest gorący, a przy 100 się przegrzewa. */
export const HOT = 75;
/** Jak szybko auto obraca się w powietrzu, w radianach na sekundę, i ile monet daje pełny obrót. */
const SPIN_SPEED = 9;
const SPIN_COINS = 3;
/** Auto to dwa koła zderzeniowe: z przodu i z tyłu. */
const CIRCLE_OFFSET = 32;
const CIRCLE_RADIUS = 35;

export type ItemKind = 'cone' | 'tires' | 'rock' | 'hole' | 'oil' | 'fuel' | 'repair' | 'coin' | 'decor';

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
}

export interface Controls {
  steer: number;
  gas: boolean;
  brake: boolean;
}

export interface Car {
  spec: CarSpec;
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
  /** Tempo obracania w powietrzu i kąt, o jaki auto obróciło się w tym skoku. */
  spinSpeed: number;
  spin: number;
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
  /** Położenie krok wcześniej, do płynnego rysowania między krokami. */
  before: Place;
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
  | { type: 'beep' | 'go' | 'jump' | 'land' | 'respawn' | 'lap' | 'hot' | 'overheat'; x: number; y: number }
  | { type: 'spin'; x: number; y: number; coins: number }
  | { type: 'hit'; x: number; y: number; power: number }
  | { type: 'item'; x: number; y: number; item: Item }
  | { type: 'end'; x: number; y: number; ending: Ending };

const ITEM_RADIUS: Record<ItemKind, number> = {
  cone: 26, tires: 40, rock: 44, hole: 44, oil: 62, fuel: 48, repair: 48, coin: 44, decor: 46,
};
const SOLID: ReadonlySet<ItemKind> = new Set(['tires', 'rock', 'decor']);

export class World {
  time = -COUNTDOWN;
  readonly player: Car;
  readonly rivals: Car[];
  readonly cars: Car[];
  readonly items: Item[] = [];
  readonly features: Features;
  /** Trzy pasy, po których jeżdżą rywale i na których leżą przedmioty. */
  private readonly lanes: readonly number[];
  coins = 0;
  ending: Ending | null = null;
  private events: WorldEvent[] = [];
  private leftover = 0;
  private nextCarHit = 0;

  constructor(
    readonly track: Track,
    readonly level: Level,
    playerSpec: CarSpec,
    private readonly random: () => number = Math.random,
  ) {
    this.rivals = RIVALS.map((spec, i) => this.placeCar(spec, -140 - i * 170, i % 2 ? 80 : -80));
    this.player = this.placeCar(playerSpec, -140 - RIVALS.length * 170, 80);
    this.cars = [this.player, ...this.rivals];
    this.features = findFeatures(track);
    const lane = track.spec.half * 0.6;
    this.lanes = [-lane, 0, lane];
    this.placeItems();
    this.placeDecor();
  }

  get racing(): boolean {
    return this.time >= 0 && this.ending === null;
  }

  get lap(): number {
    return Math.min(LAPS, Math.max(1, Math.floor(this.player.progress / this.track.length) + 1));
  }

  get place(): number {
    const mine = this.player;
    const ahead = this.rivals.filter((rival) =>
      mine.finishedAt !== null
        ? rival.finishedAt !== null && rival.finishedAt < mine.finishedAt
        : rival.finishedAt !== null || rival.progress > mine.progress,
    );
    return ahead.length + 1;
  }

  /** Auta w kolejności od pierwszego miejsca. */
  ranking(): Car[] {
    return [...this.cars].sort((a, b) => (a.finishedAt ?? 1e9) - (b.finishedAt ?? 1e9) || b.progress - a.progress);
  }

  /** Czy gracz jedzie pod prąd. */
  get wrongWay(): boolean {
    const { vx, vy, progress, angle } = this.player;
    const road = this.track.angleAt(progress);
    return (
      Math.hypot(vx, vy) > 120 &&
      vx * Math.cos(road) + vy * Math.sin(road) < -80 &&
      Math.abs(angleDiff(angle, road)) > 1.8
    );
  }

  /** Przesuwa świat o podany czas i zwraca, co się w tym czasie wydarzyło. */
  update(seconds: number, controls: Controls): WorldEvent[] {
    this.events = [];
    // Po zacięciu telefonu nie nadrabiamy całej przerwy naraz.
    this.leftover = Math.min(this.leftover + seconds, STEP * 9);
    while (this.leftover >= STEP) {
      this.leftover -= STEP;
      this.step(controls);
    }
    return this.events;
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

  private step(controls: Controls): void {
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

    const idle: Controls = { steer: 0, gas: false, brake: false };
    this.drive(this.player, this.ending === null ? controls : idle);
    for (const rival of this.rivals) this.drive(rival, this.autopilot(rival));

    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) this.collideCars(this.cars[i]!, this.cars[j]!);
    }
    for (const car of this.cars) this.touchItems(car);
    if (this.ending === null) this.checkEnding();
  }

  private drive(car: Car, controls: Controls): void {
    const { spec } = car;
    const isPlayer = car === this.player;
    const oldAngle = car.angle;
    const cos = Math.cos(oldAngle);
    const sin = Math.sin(oldAngle);
    let forward = car.vx * cos + car.vy * sin;
    let sideways = -car.vx * sin + car.vy * cos;

    car.steer += (controls.steer - car.steer) * Math.min(1, STEP * 9);

    if (car.flying) {
      // W powietrzu silnik szybko stygnie.
      car.heat = Math.max(0, car.heat - 20 * STEP);
      if (isPlayer && car.jumped) this.spinInAir(car, controls);
    } else {
      // Pod górę auto zwalnia, a z górki się rozpędza.
      const slope = (this.heightAt(car, 20) - this.heightAt(car, -20)) / 40;
      forward -= slope * 420 * STEP;
      const slipping = this.time < car.slipUntil;
      const onRoad = Math.abs(car.offset) < this.track.spec.half + 15;
      const hasFuel = car.fuel > 0;
      // Mocno uszkodzone auto jedzie wolniej.
      const condition = car.health > 40 ? 1 : 0.8 + car.health / 200;
      const surface = handling(this.track.spec.surface, spec);
      const top = spec.speed * surface.speed * condition * (car.overheated ? 0.55 : 1) * (onRoad ? 1 : spec.offroad);

      if (isPlayer) this.warm(car, controls, forward / top);
      if (controls.gas && hasFuel) {
        if (forward < top) forward = Math.min(top, forward + spec.accel * surface.accel * (1.15 - 0.75 * Math.max(0, forward / top)) * STEP);
        if (isPlayer) car.fuel = Math.max(0, car.fuel - (100 / (this.level.fuelSeconds * spec.tank)) * STEP);
      } else if (!controls.brake) {
        forward -= Math.sign(forward) * Math.min(Math.abs(forward), (hasFuel ? 200 : 120) * STEP);
      }
      if (controls.brake) {
        if (forward > 0) forward = Math.max(0, forward - 1100 * STEP);
        else if (!controls.gas && hasFuel) forward = Math.max(-240, forward - 420 * STEP);
      }
      if (forward > top) forward = Math.max(top, forward - (onRoad ? 300 : 1300) * STEP);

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

  /** W powietrzu strzałki obracają auto. Po ich puszczeniu ustawia się ono samo w stronę lotu. */
  private spinInAir(car: Car, controls: Controls): void {
    const back = angleDiff(car.angle, Math.atan2(car.vy, car.vx));
    const wanted = controls.steer ? controls.steer * SPIN_SPEED : back * 5;
    car.spinSpeed += (wanted - car.spinSpeed) * Math.min(1, STEP * 8);
    car.angle += car.spinSpeed * STEP;
    car.spin += car.spinSpeed * STEP;
  }

  /** Pełny obrót przed lądowaniem to dodatkowe monety. Nie musi być idealnie równy. */
  private finishSpin(car: Car): void {
    const turns = Math.floor((Math.abs(car.spin) + 0.9) / (Math.PI * 2));
    if (turns > 0 && this.ending === null) {
      const coins = turns * SPIN_COINS;
      this.coins += coins;
      this.events.push({ type: 'spin', x: car.x, y: car.y, coins });
    }
    car.spin = 0;
    car.spinSpeed = 0;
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

  /** Wysokość ziemi pod autem albo kawałek przed nim i obok niego. */
  heightAt(car: Car, ahead = 0, aside = 0): number {
    const turn = car.angle - this.track.angleAt(car.progress);
    const along = ahead * Math.cos(turn) - aside * Math.sin(turn);
    const across = ahead * Math.sin(turn) + aside * Math.cos(turn);
    return heightAt(this.track, this.features, car.progress + along, car.offset + across);
  }

  /** Auto jedzie po ziemi, a gdy ona opada szybciej, niż auto spada, odrywa się i leci. */
  private followGround(car: Car, previousGround: number): void {
    const climb = (car.ground - previousGround) / STEP;
    const fall = car.vz - GRAVITY * this.track.spec.theme.gravity * STEP;
    const z = car.z + fall * STEP;
    if (z > car.ground) {
      car.z = z;
      car.vz = fall;
    } else {
      if (car.flying && car === this.player && climb - car.vz > 190) this.emit('land', car);
      car.z = car.ground;
      car.vz = Math.max(-600, Math.min(600, climb));
    }
    car.flying = car.z - car.ground > TOUCH;
    if (!car.flying) {
      if (car.jumped) this.finishSpin(car);
      car.jumped = false;
    } else if (!car.jumped && car.z - car.ground > 26) {
      car.jumped = true;
      if (car === this.player) this.emit('jump', car);
    }
  }

  /** Kto wjedzie na górną krawędź rampy, wyskakuje w górę jak na deskorolce i ląduje z powrotem na drodze. */
  private launch(car: Car): void {
    const bank = this.bankAt(car.progress);
    const { half, theme } = this.track.spec;
    const speed = Math.hypot(car.vx, car.vy);
    if (!bank || car.flying || speed < 260 || Math.abs(car.offset) > half + 15 || car.offset * bank.outer < half * 0.8) return;
    const road = this.track.angleAt(car.progress);
    const along = car.vx * Math.cos(road) + car.vy * Math.sin(road);
    const outward = (car.vy * Math.cos(road) - car.vx * Math.sin(road)) * bank.outer;
    if (outward < 40) return;
    const gravity = GRAVITY * theme.gravity;
    car.vz = 230 * Math.sqrt(theme.gravity) + speed * 0.38;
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
    if (car === this.player && lap > Math.floor(previous / length) && lap > 0 && lap < LAPS) this.emit('lap', car);
    if (car.progress >= LAPS * length && car.finishedAt === null) car.finishedAt = this.time;

    // Kto zgubi drogę, wraca na nią po chwili.
    if (Math.abs(car.offset) < this.track.spec.half + 305) car.lostSince = null;
    else if (car.lostSince === null) car.lostSince = this.time;
    else if (this.time - car.lostSince > 1.2) this.respawn(car);
  }

  private respawn(car: Car): void {
    const spot = this.track.at(car.progress);
    Object.assign(car, { x: spot.x, y: spot.y, vx: 0, vy: 0, vz: 0, flying: false, jumped: false, spinSpeed: 0, spin: 0, offset: 0, lostSince: null, stuckSince: null });
    car.angle = this.track.angleAt(car.progress);
    car.ground = this.heightAt(car);
    car.z = car.ground;
    car.before = { x: car.x, y: car.y, z: car.z, ground: car.ground, angle: car.angle };
    if (car === this.player) this.emit('respawn', car);
  }

  /** Kierowca komputerowy: patrzy przed siebie, zwalnia przed zakrętem i omija przeszkody. */
  autopilot(car: Car): Controls {
    const speed = Math.hypot(car.vx, car.vy);
    this.chooseLane(car);
    const target = this.track.at(car.progress + 170 + speed * 0.22, car.lane);
    const turn = angleDiff(car.angle, Math.atan2(target.y - car.y, target.x - car.x));
    const bend = Math.abs(this.track.bend(car.progress + 60, car.progress + 520));
    const pace = car === this.player ? 1 : this.level.rivalPace * this.rubberBand(car);
    const wanted = car.spec.speed * handling(this.track.spec.surface, car.spec).speed * pace * (1 - Math.min(0.4, bend * 0.25));
    return {
      steer: Math.max(-1, Math.min(1, turn * 3)),
      gas: speed < wanted,
      brake: speed > wanted * 1.2,
    };
  }

  /** Rywale lekko czekają na gracza albo go gonią, żeby wyścig był ciekawy. */
  private rubberBand(car: Car): number {
    if (car.finishedAt !== null) return 0.6;
    const lead = car.progress - this.player.progress;
    return 1 - Math.max(-0.08, Math.min(0.14, lead / 9000));
  }

  private chooseLane(car: Car): void {
    const { length } = this.track;
    const ahead = this.items.filter((item) => {
      if (item.kind === 'decor' || this.time < item.hiddenUntil) return false;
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
        else if (car === this.player) sum -= item.kind === 'fuel' ? 2 : 1;
      }
      return sum;
    };
    car.lane = [car.lane, ...this.lanes].reduce((best, lane) => (cost(lane) < cost(best) ? lane : best));
  }

  private collideCars(a: Car, b: Car): void {
    if (Math.abs(a.z - b.z) > 30 || Math.hypot(a.x - b.x, a.y - b.y) > 150) return;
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
    a.x -= nx * deepest * share;
    a.y -= ny * deepest * share;
    b.x += nx * deepest * (1 - share);
    b.y += ny * deepest * (1 - share);
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing <= 0) return;
    const push = closing * 1.5;
    a.vx -= nx * push * share;
    a.vy -= ny * push * share;
    b.vx += nx * push * (1 - share);
    b.vy += ny * push * (1 - share);

    const player = a === this.player ? a : b === this.player ? b : null;
    // Przy ocieraniu się uszkodzenia nie sumują się w każdej klatce.
    if (player && closing > 60 && this.time > this.nextCarHit) {
      this.nextCarHit = this.time + 0.5;
      this.damage(player, closing * 0.03);
      this.events.push({ type: 'hit', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, power: closing });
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
        if (car === this.player && this.ending === null) this.collect(car, item);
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
    if (item.kind === 'coin') this.coins++;
    // Moneta jest jedna na wyścig, paliwo i naprawa wracają na następne okrążenie.
    item.hiddenUntil = item.kind === 'coin' ? Infinity : this.time + 9;
    this.events.push({ type: 'item', x: item.x, y: item.y, item });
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
    if (item.kind === 'oil') car.slipUntil = this.time + 1;
    car.vx *= slow;
    car.vy *= slow;
    if (car === this.player) this.events.push({ type: 'item', x: item.x, y: item.y, item });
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
    if (car === this.player) this.events.push({ type: 'hit', x: circle.x, y: circle.y, power: closing });
  }

  private damage(car: Car, amount: number): void {
    // Rywale odbijają się i zwalniają, ale zawsze dojeżdżają do mety.
    if (car !== this.player || this.ending !== null) return;
    car.health = Math.max(0, car.health - (amount * this.level.damage) / car.spec.armor);
  }

  private checkEnding(): void {
    const car = this.player;
    if (car.finishedAt !== null) this.ending = 'finish';
    else if (car.health <= 0) this.ending = 'crash';
    else if (car.fuel <= 0 && !car.flying && Math.hypot(car.vx, car.vy) < 25) this.ending = 'fuel';
    if (this.ending) this.events.push({ type: 'end', x: car.x, y: car.y, ending: this.ending });
  }

  private emit(type: 'beep' | 'go' | 'jump' | 'land' | 'respawn' | 'lap' | 'hot' | 'overheat', car: Car): void {
    this.events.push({ type, x: car.x, y: car.y });
  }

  private placeCar(spec: CarSpec, progress: number, offset: number): Car {
    const spot = this.track.at(progress, offset);
    const angle = this.track.angleAt(progress);
    return {
      spec, x: spot.x, y: spot.y, angle, vx: 0, vy: 0, z: 0, ground: 0, flying: false, jumped: false, spinSpeed: 0, spin: 0, vz: 0, steer: 0,
      fuel: 100, health: 100, progress, offset, slipUntil: 0, lostSince: null, stuckSince: null, heat: 0, overheated: false, finishedAt: null,
      lane: offset, touching: new Set(), before: { x: spot.x, y: spot.y, z: 0, ground: 0, angle },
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
      const isClear = [0, 70, 140].every((back) => this.track.distanceToRoad(x - back, y - back) > this.track.spec.half + (back ? 60 : 180));
      if (!isClear) continue;
      const size = between(0.8, 1.3);
      this.items.push({ kind: 'decor', x, y, radius: ITEM_RADIUS.decor * size, distance: 0, offset: 0, hiddenUntil: -Infinity, size });
    }
  }
}

function circles(car: Car): { x: number; y: number }[] {
  const dx = Math.cos(car.angle) * CIRCLE_OFFSET;
  const dy = Math.sin(car.angle) * CIRCLE_OFFSET;
  return [{ x: car.x + dx, y: car.y + dy }, { x: car.x - dx, y: car.y - dy }];
}
