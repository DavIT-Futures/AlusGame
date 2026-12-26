import * as Phaser from 'phaser';
import { keepScreenOn } from '../keepScreenOn';
import { breakStreak, chosenCar, chosenLevel, chosenTrack, progress, recordKey, save, scoreCup, secondCar, TEMPO, tempo } from '../racing/progress';
import { seededRandom } from '../racing/random';
import { buzz, sound } from '../racing/sound';
import { carModel, drawCar, drawShadow, type CarModel } from '../racing/carModel';
import { CARS, type CarSpec } from '../racing/cars';
import { ghostAt, loadGhost, saveGhost, type Ghost, type GhostPlace } from '../racing/ghost';
import { room, type RaceMessage } from '../online/room';
import { LEVELS } from '../racing/levels';
import { heightAt } from '../racing/features';
import { project, TILT } from '../racing/iso';
import { addRoad } from '../racing/road';
import { bushTexture, groundTexture, itemTextures, moundTexture } from '../racing/textures';
import type { Rocket } from '../racing/rocket';
import { Track, TRACKS, type Point } from '../racing/track';
import { COUNTDOWN, World, type Car, type Controls, type Item, type WorldEvent } from '../racing/world';
import { addText } from '../ui';
import type { HudScene } from './HudScene';

/** Co ile sekund telefony mówią sobie, gdzie są auta. */
const SEND_EVERY = 1 / 15;
/** Chwila na wczytanie trasy, zanim zacznie się odliczanie na obu telefonach. */
const ONLINE_LOADING = 0.8;

const ZOOM = 0.92;
const DUEL_ZOOM = 0.78;
/** Środek obrazu, trochę wyżej niż środek ekranu, bo na dole są przyciski. */
const CENTER_Y = 0.46;
/** Jak daleko kamera wybiega przed auto przy pełnej prędkości, w poziomie i w pionie. */
const LOOK_AHEAD = { x: 290, y: 330 };
/** Kolejność rysowania: podłoże, ślady, płaskie plamy, a potem wszystko, co stoi, od najdalszego. */
const DEPTH = { ground: 0, mounds: 0.5, road: 1, skids: 1.5, flat: 2, standing: 10_000, effects: 90_000, text: 100_000 };
/** Tyle śladów opon zostaje na torze. Najstarsze znikają. */
const MAX_SKIDS = 900;
/** Od takiej prędkości poślizgu w bok opony zostawiają ślad. */
const SKID_SPEED = 85;

/** Duch jest blady, żeby nie mylił się z rywalami. */
const GHOST_COLOR = '#c8ecff';

const color = (css: string) => Phaser.Display.Color.HexStringToColor(css).color;

export interface RaceResult {
  ending: 'finish' | 'fuel' | 'crash';
  place: number;
  time: number;
  coins: number;
  record: boolean;
  /** Najlepszy czas na tej trasie. */
  best: number | undefined;
  /** Pierwszy zapisany przejazd na tej trasie. */
  firstGhost: boolean;
  /** Auto zdobyte w nagrodę za wygrane mistrzostw. */
  reward?: CarSpec | null;
  /** Jak skończył się wyścig przez internet: left to wyjście drugiego gracza, a broken to zerwane połączenie. */
  online?: 'won' | 'lost' | 'draw' | 'left' | 'broken';
}

interface CarImage {
  model: CarModel;
  body: Phaser.GameObjects.Graphics;
  shadow: Phaser.GameObjects.Graphics;
  pitch: number;
  roll: number;
  /** Wysokość z poprzedniej klatki i różnica, którą auto łagodnie nadrabia po wjechaniu na próg. */
  z: number;
  jolt: number;
}

/** Rysuje wyścig. Zasady jazdy są w racing/world.ts, a liczniki i przyciski w HudScene. */
export class RaceScene extends Phaser.Scene {
  world!: World;
  controls: Controls = { steer: 0, gas: true, brake: false };
  /** Przyciski drugiego gracza. */
  controls2: Controls = { steer: 0, gas: true, brake: false };
  result: RaceResult | null = null;
  private carImages = new Map<Car, CarImage>();
  private itemImages = new Map<Item, Phaser.GameObjects.Image>();
  private rocketImages = new Map<Rocket, Phaser.GameObjects.Image>();
  private puffs!: Phaser.GameObjects.Particles.ParticleEmitter;
  /** Smugi pocisków z działka. */
  private tracers!: Phaser.GameObjects.Graphics;
  /** Ogień wybuchów. */
  private flames!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  /** Najlepszy zapisany przejazd i jego półprzezroczyste auto. */
  private ghost: Ghost | null = null;
  private ghostCar: { model: CarModel; body: Phaser.GameObjects.Graphics } | null = null;
  /** Gdzie duch jest teraz, także dla mapki. */
  ghostPlace: GhostPlace | null = null;
  /** Kamera każdego gracza i to, jak daleko wybiega przed auto. */
  private views: { car: Car; camera: Phaser.Cameras.Scene2D.Camera; look: Point }[] = [];
  private skids: Phaser.GameObjects.Image[] = [];
  private nextSkid = 0;
  /** Gdzie ostatnio były tylne koła ślizgającego się auta. */
  private skidding = new Map<Car, Point[]>();
  private nextPuff = 0;
  /** Ile razy szybciej niż w rzeczywistości toczy się ten wyścig. */
  private pace = 1;
  private nextSend = 0;
  /** Wyścig przez internet ma już wynik. */
  private isOver = false;
  /** Napis nad autem drugiego gracza. */
  private friendLabel: Phaser.GameObjects.Text | null = null;

  /** Dwóch graczy na podzielonym ekranie. */
  get duel(): boolean {
    return this.world.humans.length > 1;
  }

  /** Klucz ekranu z licznikami, który pasuje do tego wyścigu. */
  get hudKey(): string {
    return this.world.online ? 'onlinehud' : this.duel ? 'duelhud' : 'hud';
  }

  constructor() {
    super('race');
  }

  create(): void {
    const online = progress.mode === 'online' && room.friend ? { friend: room.friend, isHost: room.isHost } : null;
    const { setup } = room;
    const track = new Track(online ? TRACKS.find(({ id }) => id === setup.track)! : chosenTrack());
    const level = online ? LEVELS.find(({ id }) => id === setup.level)! : chosenLevel();
    this.world = new World(track, level, chosenCar(), seededRandom(track.spec.seed), progress.mode === 'duel' ? secondCar() : null, online);
    this.pace = online ? TEMPO[setup.tempo] : tempo();
    this.nextSend = 0;
    this.isOver = false;
    this.friendLabel = online ? addText(this, 0, 0, 'Drugi gracz', 40, { color: '#ffd166', stroke: '#10183a', strokeThickness: 10 }).setDepth(DEPTH.text) : null;
    if (online) {
      room.on(this, 'message', (message) => this.hear(message));
      room.on(this, 'change', () => room.status !== 'ready' && this.finishOnline('broken'));
    }
    this.controls = { steer: 0, gas: true, brake: false };
    this.controls2 = { ...this.controls };
    this.result = null;
    this.carImages.clear();
    this.itemImages.clear();
    this.rocketImages.clear();
    this.nextPuff = 0;
    this.skids = [];
    this.nextSkid = 0;
    this.skidding.clear();
    this.views = this.world.humans.map((car, i) => {
      const ahead = project(Math.cos(car.angle), Math.sin(car.angle));
      const camera = i === 0 ? this.cameras.main : this.cameras.add();
      return { car, camera, look: { x: ahead.x * LOOK_AHEAD.x * 0.5, y: ahead.y * LOOK_AHEAD.y * 0.5 } };
    });

    this.drawTrack(track);
    this.addItems(track);
    for (const car of this.world.cars) {
      this.carImages.set(car, { model: carModel(car.spec), shadow: this.add.graphics(), body: this.add.graphics(), pitch: 0, roll: 0, z: 0, jolt: 0 });
    }
    this.ghost = this.duel || online ? null : loadGhost(recordKey());
    this.ghostPlace = null;
    const ghostSpec = CARS.find((car) => car.id === this.ghost?.car);
    this.ghostCar = this.ghost && ghostSpec && progress.ghost
      ? { model: carModel({ ...ghostSpec, color: GHOST_COLOR }), body: this.add.graphics() }
      : null;
    this.puffs = this.add
      .particles(0, 0, 'puff', { emitting: false, lifespan: 600, speed: { min: 10, max: 60 }, scale: { start: 0.5, end: 1.5 }, alpha: { start: 0.6, end: 0 } })
      .setDepth(DEPTH.effects);
    this.tracers = this.add.graphics().setDepth(DEPTH.effects);
    this.flames = this.add
      .particles(0, 0, 'flame', { emitting: false, lifespan: 420, speed: { min: 20, max: 190 }, scale: { start: 0.75, end: 0.1 }, alpha: { start: 0.95, end: 0 }, tint: [0xffd166, 0xff8c2b, 0xff5a3c] })
      .setDepth(DEPTH.effects);
    this.sparks = this.add
      .particles(0, 0, 'puff', { emitting: false, lifespan: 400, speed: { min: 150, max: 420 }, scale: { start: 0.35, end: 0 }, tint: [0xffd166, 0xff8c2b, 0xffffff] })
      .setDepth(DEPTH.effects);

    this.show(0);
    const hud = this.hudKey;
    this.scene.launch(hud);
    const letScreenSleep = keepScreenOn();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      letScreenSleep();
      sound.stopEngine();
      this.scene.stop(hud);
    });
  }

  override update(_time: number, delta: number): void {
    const isEarly = this.world.online !== null && this.talk();
    const events = this.world.update(isEarly ? 0 : (delta / 1000) * this.pace, this.controls, this.controls2);
    for (const event of events) this.react(event);
    if (this.world.racing) sound.engine(Math.max(...this.world.humans.map((car) => Math.hypot(car.vx, car.vy))));
    this.addSmoke();
    for (const car of this.world.cars) this.addSkids(car);
    this.show(delta / 1000);
  }

  /** Wysyła drugiemu telefonowi, gdzie są auta. Zwraca true, gdy mój wyścig wyprzedza wspólny zegar i musi poczekać. */
  private talk(): boolean {
    const { world } = this;
    const real = (performance.now() - room.startedAt) / 1000 - ONLINE_LOADING;
    const target = real * this.pace - COUNTDOWN;
    world.catchUp(target);
    if (world.time >= 0 && real >= this.nextSend) {
      this.nextSend = real + SEND_EVERY;
      room.send({ kind: 'cars', time: world.time, cars: world.packCars() });
    }
    return world.time > target + 0.05;
  }

  private hear(message: RaceMessage): void {
    const { world } = this;
    const { friend } = world;
    if (!friend) return;
    if (message.kind === 'cars') world.unpackCars(message.time, message.cars);
    else if (message.kind === 'quit') this.finishOnline('left');
    else if (message.kind === 'fire') {
      world.friendFires(message.weapon, message.target);
      if (message.weapon === 'rocket') sound.rocket();
    } else {
      friend.ending = message.ending;
      if (message.ending === 'finish') friend.finishedAt = message.time;
      if (message.ending === 'crash') this.explode(friend);
      if (world.over) this.finishOnline();
    }
  }

  private drawTrack(track: Track): void {
    const { minX, minY, maxX, maxY } = track.bounds;
    const { theme, half, seed } = track.spec;
    const margin = 2000;
    const left = project(minX, maxY).x - margin;
    const right = project(maxX, minY).x + margin;
    const top = project(minX, minY).y - margin;
    const bottom = project(maxX, maxY).y + margin;
    this.add
      .tileSprite(left, top, right - left, bottom - top, groundTexture(this, theme))
      .setOrigin(0)
      .setTileScale(1, TILT)
      .setDepth(DEPTH.ground);

    const random = seededRandom(seed + 1);
    for (let i = 0; i < 60; i++) {
      const x = minX - 1100 + random() * (maxX - minX + 2200);
      const y = minY - 1100 + random() * (maxY - minY + 2200);
      if (track.distanceToRoad(x, y) < half + 400) continue;
      const spot = project(x, y);
      this.add
        .image(spot.x, spot.y, moundTexture(this, theme))
        .setScale(0.6 + random() * 0.7)
        .setDepth(DEPTH.mounds + (spot.y - top) / 1e6);
    }
    for (const image of addRoad(this, track, this.world.features)) image.setDepth(DEPTH.road);
  }

  private addItems(track: Track): void {
    itemTextures(this);
    bushTexture(this, track.spec.theme);
    for (const item of this.world.items) this.addItem(track, item);
  }

  private addItem(track: Track, item: Item): void {
    const { kind, size } = item;
    const { theme } = track.spec;
    const height = kind === 'decor' ? 0 : heightAt(track, this.world.features, item.distance, item.offset);
    const spot = project(item.x, item.y, height);
    const texture = kind === 'bush' ? bushTexture(this, theme) : `item-${kind === 'decor' ? theme.decor : kind}`;
    const image = this.add.image(spot.x, spot.y, texture);
    if (kind === 'hole' || kind === 'oil') image.setScale(0.95, 0.95 * TILT).setDepth(DEPTH.flat);
    else {
      // Stojące przedmioty dotykają ziemi dolną krawędzią, a moneta wisi nad drogą.
      const [scale, originY] = kind === 'decor' ? [1.05, theme.decor === 'crater' ? 0.5 : 0.86] : kind === 'coin' ? [0.85, 1.05] : [0.95, 0.78];
      image.setOrigin(0.5, originY).setScale(scale * size).setDepth(DEPTH.standing + project(item.x, item.y).y);
    }
    this.itemImages.set(item, image);
  }

  private show(seconds: number): void {
    const { player, time } = this.world;
    this.views.forEach((_, i) => this.moveCamera(i, seconds));

    for (const [car, image] of this.carImages) this.showCar(car, image, seconds);
    this.showGhost(this.world.seen(player));
    const { friend } = this.world;
    if (friend) {
      const seen = this.world.seen(friend);
      const spot = project(seen.x, seen.y, seen.z);
      this.friendLabel?.setPosition(spot.x, spot.y - 105);
    }
    for (const spill of this.world.spills) if (!this.itemImages.has(spill)) this.addItem(this.world.track, spill);
    this.showRockets();
    this.showShells();
    for (const [item, image] of this.itemImages) {
      image.setVisible(time >= item.hiddenUntil);
      if (item.kind === 'coin') image.scaleX = 0.85 * Math.cos(time * 3 + item.distance);
    }
  }

  private showShells(): void {
    this.tracers.clear();
    for (const { x, y, z, angle, age } of this.world.shells) {
      const head = project(x, y, z);
      const length = Math.min(130, age * 2600);
      const tail = project(x - Math.cos(angle) * length, y - Math.sin(angle) * length, z);
      this.tracers.lineStyle(13, 0xff9a3d, 0.5).lineBetween(tail.x, tail.y, head.x, head.y).lineStyle(5, 0xfffbe0).lineBetween(tail.x, tail.y, head.x, head.y);
    }
  }

  private showRockets(): void {
    const { rockets } = this.world;
    for (const [rocket, image] of this.rocketImages) {
      if (rockets.includes(rocket)) continue;
      image.destroy();
      this.rocketImages.delete(rocket);
    }
    for (const rocket of rockets) {
      const image = this.rocketImages.get(rocket) ?? this.add.image(0, 0, 'rocket');
      this.rocketImages.set(rocket, image);
      const { x, y, z } = this.world.seenRocket(rocket);
      const spot = project(x, y, z);
      const ahead = project(Math.cos(rocket.angle), Math.sin(rocket.angle));
      image.setPosition(spot.x, spot.y).setRotation(Math.atan2(ahead.y, ahead.x)).setDepth(DEPTH.standing + project(x, y).y + 20);
      const tail = project(x - Math.cos(rocket.angle) * 45, y - Math.sin(rocket.angle) * 45, z);
      this.puffs.setParticleTint(0xffc27a);
      this.puffs.emitParticleAt(tail.x, tail.y, 1);
    }
  }

  /** Tor zawsze stoi tak samo, a obraca się tylko auto. Kamera wybiega w stronę jazdy, żeby było widać drogę. */
  private moveCamera(player: number, seconds: number): void {
    const { car, camera, look } = this.views[player]!;
    const { width } = this.scale;
    const height = this.duel ? this.scale.height / 2 : this.scale.height;
    const reach = this.duel ? 0.65 : 1;
    const ease = Math.min(1, seconds * 2.6);
    const speed = project(car.vx / car.spec.speed, car.vy / car.spec.speed);
    look.x += (speed.x * LOOK_AHEAD.x * reach - look.x) * ease;
    look.y += (speed.y * LOOK_AHEAD.y * reach - look.y) * ease;
    const seen = this.world.seen(car);
    const center = project(seen.x, seen.y, seen.z * 0.6);
    // Drugi gracz siedzi naprzeciwko, więc jego górna połowa ekranu jest odwrócona.
    const flipped = player === 1;
    const originY = flipped ? 1 - CENTER_Y : CENTER_Y;
    const top = this.duel && !flipped ? height : 0;
    if (camera.y !== top || camera.width !== width || camera.height !== height) camera.setViewport(0, top, width, height);
    camera
      .setOrigin(0.5, originY)
      .setZoom(this.duel ? DUEL_ZOOM : ZOOM)
      .setRotation(flipped ? Math.PI : 0)
      .setScroll(center.x + look.x - width / 2, center.y + look.y - height * originY);
  }

  private showGhost(player: Point): void {
    if (!this.ghost || !this.ghostCar) return;
    const { model, body } = this.ghostCar;
    const place = ghostAt(this.ghost, this.world.seenTime);
    this.ghostPlace = place;
    body.clear();
    if (!place) return;
    const spot = project(place.x, place.y, place.z);
    // Tuż przy graczu duch prawie znika, żeby nie zasłaniał auta.
    const near = Math.min(1, Math.hypot(place.x - player.x, place.y - player.y) / 260);
    body.setPosition(spot.x, spot.y).setDepth(DEPTH.standing + project(place.x, place.y).y - 1).setAlpha(0.1 + 0.45 * near);
    drawCar(body, model, { angle: place.angle, pitch: place.pitch });
  }

  private showCar(car: Car, image: CarImage, seconds: number): void {
    const { world } = this;
    const speed = Math.hypot(car.vx, car.vy);
    // Auto pochyla się zgodnie z drogą, a w powietrzu zgodnie z torem lotu.
    // Próg skoczni albo rowu nie liczy się jako pochyłość, bo auto kiwałoby się w miejscu.
    const middle = world.heightAt(car);
    const ground = (ahead: number, aside: number) => {
      const height = world.heightAt(car, ahead, aside);
      return Math.abs(height - middle) > 28 ? middle : height;
    };
    const pitch = car.flying ? Math.atan2(car.vz, Math.max(300, speed)) * 0.8 : Math.atan((ground(40, 0) - ground(-40, 0)) / 80);
    const lean = (car.steer * Math.min(1, speed / 700)) * 0.07;
    const roll = car.flying ? 0 : -Math.atan((ground(0, 30) - ground(0, -30)) / 60) - lean;
    const ease = seconds === 0 ? 1 : Math.min(1, seconds * 14);
    image.pitch += (Math.max(-0.6, Math.min(0.6, pitch)) - image.pitch) * ease;
    image.roll += (roll - image.roll) * ease;

    const seen = world.seen(car);
    const climb = seen.z - image.z;
    const usual = speed * this.pace * seconds * 0.8 + 3;
    if (!car.flying && Math.abs(climb) > usual) image.jolt -= climb - Math.sign(climb) * usual;
    image.jolt *= Math.exp(-seconds * 16);
    image.z = seen.z;

    const depth = DEPTH.standing + project(seen.x, seen.y).y;
    const body = project(seen.x, seen.y, seen.z + image.jolt);
    const shadow = project(seen.x, seen.y, seen.ground);
    image.body.clear().setPosition(body.x, body.y).setDepth(depth);
    image.shadow.clear().setPosition(shadow.x, shadow.y).setDepth(DEPTH.flat + 1);
    drawShadow(image.shadow, { angle: seen.angle });
    drawCar(image.body, image.model, { angle: seen.angle, pitch: image.pitch, roll: image.roll });
  }

  /** Opony rysują ślady przy poślizgu w bok i przy ostrym hamowaniu gracza. */
  private addSkids(car: Car): void {
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    const forward = car.vx * cos + car.vy * sin;
    const sideways = Math.abs(car.vy * cos - car.vx * sin);
    const braking = forward > 150 && ((car === this.world.humans[0] && this.controls.brake) || (car === this.world.humans[1] && this.controls2.brake));
    if (car.flying || car.z - car.ground > 14 || (sideways < SKID_SPEED && !braking)) {
      this.skidding.delete(car);
      return;
    }
    const wheels = [-24, 24].map((side) => {
      const ground = this.world.heightAt(car, -40, side);
      return project(car.x - cos * 40 - sin * side, car.y - sin * 40 + cos * side, ground);
    });
    const last = this.skidding.get(car);
    if (last) {
      const moved = Math.hypot(wheels[0]!.x - last[0]!.x, wheels[0]!.y - last[0]!.y);
      // Zbieramy dłuższe odcinki. Daleki przeskok to powrót na drogę, nie poślizg.
      if (moved < 14) return;
      if (moved < 120) wheels.forEach((wheel, i) => this.addSkid(last[i]!, wheel));
    }
    this.skidding.set(car, wheels);
  }

  private addSkid(from: Point, to: Point): void {
    let skid = this.skids[this.nextSkid];
    if (!skid) {
      skid = this.add.image(0, 0, '__WHITE').setTint(color(this.world.track.spec.surface.rut)).setAlpha(0.38).setDepth(DEPTH.skids);
      this.skids[this.nextSkid] = skid;
    }
    this.nextSkid = (this.nextSkid + 1) % MAX_SKIDS;
    skid
      .setPosition((from.x + to.x) / 2, (from.y + to.y) / 2)
      .setRotation(Math.atan2(to.y - from.y, to.x - from.x))
      .setDisplaySize(Math.hypot(to.x - from.x, to.y - from.y) + 1, 9);
  }

  private addSmoke(): void {
    const { humans, cars, time, racing } = this.world;
    if (!racing || time < this.nextPuff) return;
    this.nextPuff = time + 0.05;
    for (const car of cars) if (car.spec.flies && car.z - car.ground > 20) this.addThrust(car);
    for (const car of humans) if (!car.flying) this.addCarSmoke(car);
  }

  /** Ogień z dysz i podmuch kurzu pod unoszącym się odrzutowcem. */
  private addThrust(car: Car): void {
    const { x, y, z, ground, angle } = car;
    const tail = project(x - Math.cos(angle) * 105, y - Math.sin(angle) * 105, z + 14);
    this.puffs.setParticleTint(0xff9a3d);
    this.puffs.emitParticleAt(tail.x, tail.y, 3);
    const below = project(x, y, ground);
    this.puffs.setParticleTint(0xffffff);
    this.puffs.emitParticleAt(below.x + Phaser.Math.Between(-60, 60), below.y + Phaser.Math.Between(-20, 20), 1);
  }

  private addCarSmoke(player: Car): void {
    const speed = Math.hypot(player.vx, player.vy);
    const at = (back: number) => {
      const spot = project(player.x - Math.cos(player.angle) * back, player.y - Math.sin(player.angle) * back, player.z + 14);
      return [spot.x, spot.y] as const;
    };
    if (player.overheated) {
      // Para spod maski.
      this.puffs.setParticleTint(0xffffff);
      this.puffs.emitParticleAt(...at(-50), 3);
    }
    if (player.health < 40) {
      this.puffs.setParticleTint(player.health < 20 ? 0x222222 : 0x777777);
      this.puffs.emitParticleAt(...at(-45), 1);
    }
    const { surface, half } = this.world.track.spec;
    const offRoad = Math.abs(player.offset) > half + 15;
    if (player.z - player.ground > 14) return;
    if (speed > 300 && !offRoad && surface.dust) {
      this.puffs.setParticleTint(color(surface.dust));
      this.puffs.emitParticleAt(...at(60), 1);
    }
    if (speed > 150 && offRoad) {
      this.puffs.setParticleTint(color(this.world.track.spec.theme.groundSpot));
      this.puffs.emitParticleAt(...at(60), 2);
    }
  }

  private react(event: WorldEvent): void {
    if (event.type === 'shot' || event.type === 'spark') {
      const spot = project(event.x, event.y, event.z);
      const isMine = this.world.humans.includes(event.car) || (event.type === 'spark' && this.world.humans.includes(event.target));
      if (event.type === 'shot') {
        this.puffs.setParticleTint(0xffe08a);
        this.puffs.emitParticleAt(spot.x, spot.y, 1);
        if (isMine) sound.shot();
      } else {
        this.sparks.emitParticleAt(spot.x, spot.y, 6);
        if (isMine) sound.ricochet();
        if (this.world.humans.includes(event.target)) buzz(20);
      }
      return;
    }
    if (event.type === 'boom') {
      this.showBoom(event);
      return;
    }
    const { camera } = this.views[this.world.humans.indexOf(event.car)]!;
    const spot = project(event.x, event.y, event.car.z + 25);
    switch (event.type) {
      case 'beep':
      case 'go':
        sound[event.type]();
        break;
      case 'jump':
        sound.jump();
        this.popText(event.car, spot.x, spot.y, 'Hop!', '#ffffff');
        break;
      case 'hot':
        sound.beep();
        if (!this.duel) (this.scene.get('hud') as HudScene).warnAboutHeat();
        break;
      case 'overheat':
        sound.lose();
        break;
      case 'land':
        sound.bump();
        buzz(25);
        camera.shake(120, 0.004);
        break;
      case 'hit':
        sound.crash(event.power);
        buzz(Math.min(120, 30 + event.power / 8));
        this.sparks.emitParticleAt(spot.x, spot.y, 8 + Math.round(event.power / 40));
        camera.shake(200, Math.min(0.015, event.power / 40000));
        break;
      case 'item':
        this.reactToItem(event.car, event.item);
        break;
      case 'fire':
        if (event.weapon === 'rocket') sound.rocket();
        else if (event.weapon === 'oil') sound.slip();
        else if (event.weapon === 'hover') sound.thrust();
        // Unoszenie widać po wysokości auta, więc nie trzeba o nim mówić.
        if (this.world.online && event.weapon !== 'hover') room.send({ kind: 'fire', weapon: event.weapon, target: event.target ? this.world.carNumber(event.target) : -1 });
        break;
      case 'end':
        if (this.duel) this.finishDuel(event.car, event.ending);
        else if (this.world.online) this.endOnline(event.ending);
        else this.finish(event.ending);
        break;
    }
  }

  private showBoom({ x, y, z, car, target }: Extract<WorldEvent, { type: 'boom' }>): void {
    const spot = project(x, y, z);
    this.flames.emitParticleAt(spot.x, spot.y, 16);
    this.sparks.emitParticleAt(spot.x, spot.y, 26);
    this.puffs.setParticleTint(0x555555);
    this.puffs.emitParticleAt(spot.x, spot.y, 10);
    for (const view of this.views) {
      const isMe = view.car === target;
      // Wybuch daleko od gracza słychać cicho.
      const near = Math.max(0, 1 - Math.hypot(view.car.x - x, view.car.y - y) / 2200);
      if (isMe) buzz(150);
      if (isMe || near > 0.3) view.camera.shake(isMe ? 350 : 180, isMe ? 0.014 : 0.006 * near);
      sound.crash(100 + 500 * near);
    }
    if (target && this.world.humans.includes(car)) {
      const seen = this.world.seen(car);
      const mine = project(seen.x, seen.y, seen.z + 60);
      this.popText(car, mine.x, mine.y, 'Trafiony!', '#ffd166');
    }
  }

  private reactToItem(car: Car, item: Item): void {
    const { kind } = item;
    const { x, y } = project(item.x, item.y, car.z + 40);
    if (kind === 'coin') {
      sound.coin();
      this.popText(car, x, y, '+1', '#ffd166');
    } else if (kind === 'fuel' || kind === 'repair') {
      sound.pickup();
      this.popText(car, x, y, kind === 'fuel' ? 'Paliwo!' : 'Naprawione!', '#a8ffb0');
    } else if (kind === 'oil') {
      sound.slip();
    } else if (kind === 'bush') {
      sound.rustle();
      buzz(25);
      this.puffs.setParticleTint(color(this.world.track.spec.theme.bush[1]));
      this.puffs.emitParticleAt(x, y, 8);
    } else {
      sound.bump();
      buzz(50);
      this.views[this.world.humans.indexOf(car)]!.camera.shake(150, 0.006);
      if (kind === 'cone') this.sparks.emitParticleAt(x, y, 8);
    }
  }

  /** Napis nad autem widzi tylko jego kierowca. */
  private popText(car: Car, x: number, y: number, text: string, color: string): void {
    const label = addText(this, x, y, text, 64, { color, stroke: '#10183a', strokeThickness: 12 }).setDepth(DEPTH.text);
    const flipped = car === this.world.humans[1];
    label.setRotation(flipped ? Math.PI : 0);
    for (const view of this.views) if (view.car !== car) view.camera.ignore(label);
    this.tweens.add({
      targets: label,
      y: y + (flipped ? 140 : -140),
      alpha: { from: 1, to: 0, ease: 'Quad.easeIn' },
      duration: 900,
      onComplete: () => label.destroy(),
    });
  }

  private finishDuel(car: Car, ending: RaceResult['ending']): void {
    if (ending === 'finish') sound.win();
    else sound.lose();
    if (ending === 'crash') this.explode(car);
    if (!this.world.over) return;
    sound.stopEngine();
    const { humans, time } = this.world;
    // Monety z wyścigu trafiają do wspólnej kasy.
    const coins = humans.reduce((sum, human) => sum + human.coins + this.prize(human), 0);
    progress.coins += coins;
    save();
    this.time.delayedCall(1300, () => {
      this.result = { ending, place: this.world.place(car), time, coins, record: false, best: undefined, firstGhost: false };
      this.scene.get('duelhud').scene.restart();
    });
  }

  /** Moja jazda się skończyła. Wynik jest dopiero wtedy, gdy skończy też drugi gracz. */
  private endOnline(ending: RaceResult['ending']): void {
    const { player } = this.world;
    room.send({ kind: 'end', ending, time: player.finishedAt ?? this.world.time });
    if (ending === 'finish') sound.win();
    else sound.lose();
    if (ending === 'crash') this.explode(player);
    if (this.world.over) this.finishOnline();
  }

  private finishOnline(reason?: 'left' | 'broken'): void {
    // Ten sam wyścig kończy się tylko raz, nawet gdy zaraz potem urwie się połączenie.
    if (this.isOver) return;
    this.isOver = true;
    sound.stopEngine();
    const { world } = this;
    const { player, friend, time } = world;
    const best = world.winner(player, friend!);
    const online = reason ?? (best === null ? 'draw' : best === player ? 'won' : 'lost');
    if (online === 'won' || online === 'left') room.wins[0]++;
    if (online === 'lost') room.wins[1]++;
    const place = world.place(player);
    const coins = player.coins + this.prize(player);
    progress.coins += coins;
    save();
    const ending = player.ending ?? 'finish';
    this.time.delayedCall(reason ? 300 : 1300, () => {
      this.result = { ending, place, time: player.finishedAt ?? time, coins, record: false, best: undefined, firstGhost: false, online };
      this.scene.get('onlinehud').scene.restart();
    });
  }

  private prize(car: Car): number {
    return car.ending === 'finish' ? Math.round([30, 20, 12, 6][this.world.place(car) - 1]! * this.world.level.reward) : 0;
  }

  private explode(car: Car): void {
    const spot = project(car.x, car.y, car.z + 20);
    this.sparks.emitParticleAt(spot.x, spot.y, 60);
    this.puffs.setParticleTint(0x333333);
    this.puffs.emitParticleAt(spot.x, spot.y, 25);
  }

  private finish(ending: RaceResult['ending']): void {
    const { player, time } = this.world;
    const { coins } = player;
    const place = this.world.place(player);
    sound.stopEngine();
    const finished = ending === 'finish';
    const prize = this.prize(player);
    const best = progress.best[recordKey()];
    const record = finished && (best === undefined || time < best);
    if (record) progress.best[recordKey()] = time;
    const firstGhost = finished && !this.ghost;
    if (finished && (!this.ghost || time < this.ghost.time)) saveGhost(recordKey(), { time, car: player.spec.id, trail: this.world.trail });
    // Zebrane monety zostają także po przegranej.
    progress.coins += prize + coins;
    save();
    if (!finished) breakStreak();
    const reward = !finished || progress.mode !== 'cup' ? null : scoreCup(this.world.ranking().map((car) => this.world.cars.indexOf(car)));

    if (finished && place === 1) sound.win();
    else sound.lose();
    if (ending === 'crash') this.explode(player);
    this.time.delayedCall(1300, () => {
      this.result = { ending, place, time, coins: prize + coins, record, best: record ? time : best, firstGhost, reward };
      this.scene.get('hud').scene.restart();
    });
  }
}
