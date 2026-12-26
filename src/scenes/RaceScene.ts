import * as Phaser from 'phaser';
import { chosenCar, chosenLevel, chosenTrack, progress, recordKey, save, scoreCup } from '../racing/progress';
import { seededRandom } from '../racing/random';
import { sound } from '../racing/sound';
import { addRoad, CAR_TEXTURE_LENGTH, carTexture, groundTexture, itemTextures } from '../racing/textures';
import { Track, type Point } from '../racing/track';
import { World, type Car, type Controls, type Item, type WorldEvent } from '../racing/world';
import { addText } from '../ui';

const CAR_SCALE = 136 / CAR_TEXTURE_LENGTH;
const ZOOM = 0.8;
/** Środek obrazu, trochę wyżej niż środek ekranu, bo na dole są przyciski. */
const CENTER_Y = 0.46;
/** Jak daleko kamera wybiega przed auto przy pełnej prędkości, w poziomie i w pionie. */
const LOOK_AHEAD = { x: 330, y: 480 };
/** Tyle śladów opon zostaje na torze. Najstarsze znikają. */
const MAX_SKIDS = 900;
/** Od takiej prędkości poślizgu w bok opony zostawiają ślad. */
const SKID_SPEED = 85;

const color = (css: string) => Phaser.Display.Color.HexStringToColor(css).color;

export interface RaceResult {
  ending: 'finish' | 'fuel' | 'crash';
  place: number;
  time: number;
  coins: number;
  record: boolean;
}

/** Rysuje wyścig. Zasady jazdy są w racing/world.ts, a liczniki i przyciski w HudScene. */
export class RaceScene extends Phaser.Scene {
  world!: World;
  controls: Controls = { steer: 0, gas: true, brake: false };
  result: RaceResult | null = null;
  private carImages = new Map<Car, { body: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image }>();
  private itemImages = new Map<Item, Phaser.GameObjects.Image>();
  private puffs!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private look = { x: 0, y: 0 };
  private skids: Phaser.GameObjects.Image[] = [];
  private nextSkid = 0;
  /** Gdzie ostatnio były tylne koła ślizgającego się auta. */
  private skidding = new Map<Car, Point[]>();
  private nextPuff = 0;

  constructor() {
    super('race');
  }

  create(): void {
    const track = new Track(chosenTrack());
    this.world = new World(track, chosenLevel(), chosenCar(), seededRandom(track.spec.seed));
    this.controls = { steer: 0, gas: true, brake: false };
    this.result = null;
    this.carImages.clear();
    this.itemImages.clear();
    this.nextPuff = 0;
    this.skids = [];
    this.nextSkid = 0;
    this.skidding.clear();
    const { angle } = this.world.player;
    this.look = { x: Math.cos(angle) * LOOK_AHEAD.x * 0.5, y: Math.sin(angle) * LOOK_AHEAD.y * 0.5 };

    this.drawTrack(track);
    this.addItems(track);
    for (const car of this.world.cars) {
      const key = carTexture(this, car.spec);
      const shadow = this.add.image(0, 0, key).setTint(0x000000).setTintMode(Phaser.TintModes.FILL).setAlpha(0.28).setDepth(3);
      this.carImages.set(car, { shadow, body: this.add.image(0, 0, key) });
    }
    this.puffs = this.add
      .particles(0, 0, 'puff', { emitting: false, lifespan: 600, speed: { min: 10, max: 60 }, scale: { start: 0.5, end: 1.5 }, alpha: { start: 0.6, end: 0 } })
      .setDepth(7);
    this.sparks = this.add
      .particles(0, 0, 'puff', { emitting: false, lifespan: 400, speed: { min: 150, max: 420 }, scale: { start: 0.35, end: 0 }, tint: [0xffd166, 0xff8c2b, 0xffffff] })
      .setDepth(9);

    this.show(0);
    this.scene.launch('hud');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      sound.stopEngine();
      this.scene.stop('hud');
    });
  }

  override update(_time: number, delta: number): void {
    const events = this.world.update(delta / 1000, this.controls);
    for (const event of events) this.react(event);
    if (this.world.racing) sound.engine(Math.hypot(this.world.player.vx, this.world.player.vy));
    this.addSmoke();
    for (const car of this.world.cars) this.addSkids(car);
    this.show(delta / 1000);
  }

  private drawTrack(track: Track): void {
    const { minX, minY, maxX, maxY } = track.bounds;
    const margin = 2500;
    this.add
      .tileSprite(minX - margin, minY - margin, maxX - minX + margin * 2, maxY - minY + margin * 2, groundTexture(this, track.spec.theme))
      .setOrigin(0);
    for (const image of addRoad(this, track, this.world.features)) image.setDepth(1);
  }

  private addItems(track: Track): void {
    itemTextures(this);
    const scales: Partial<Record<Item['kind'], number>> = { oil: 0.95, hole: 0.85, tires: 0.9, rock: 0.95, decor: 0.85 };
    for (const item of this.world.items) {
      const flat = item.kind === 'hole' || item.kind === 'oil';
      const key = `item-${item.kind === 'decor' ? track.spec.theme.decor : item.kind}`;
      const image = this.add
        .image(item.x, item.y, key)
        .setScale((scales[item.kind] ?? 1) * item.size)
        .setDepth(flat ? 2 : item.kind === 'decor' ? 6 : 4);
      this.itemImages.set(item, image);
    }
  }

  private show(seconds: number): void {
    const { player, time } = this.world;
    const { width, height } = this.scale;

    // Tor zawsze stoi tak samo, a obraca się tylko auto. Kamera wybiega w stronę jazdy, żeby było widać drogę.
    const ease = Math.min(1, seconds * 2);
    this.look.x += ((player.vx / player.spec.speed) * LOOK_AHEAD.x - this.look.x) * ease;
    this.look.y += ((player.vy / player.spec.speed) * LOOK_AHEAD.y - this.look.y) * ease;
    this.cameras.main
      .setOrigin(0.5, CENTER_Y)
      .setZoom(ZOOM)
      .setScroll(player.x + this.look.x - width / 2, player.y + this.look.y - height * CENTER_Y);

    for (const [car, { body, shadow }] of this.carImages) {
      const scale = CAR_SCALE * (1 + car.z / 260);
      const angle = car.angle + Math.PI / 2;
      body.setPosition(car.x, car.y).setRotation(angle).setScale(scale).setDepth(car.z > 0 ? 8 : 5);
      // Cień odsuwa się od auta w powietrzu.
      const away = 8 + car.z * 1.1;
      shadow
        .setPosition(car.x + away * 0.6, car.y + away * 0.8)
        .setRotation(angle)
        .setScale(CAR_SCALE);
    }
    for (const [item, image] of this.itemImages) {
      image.setVisible(time >= item.hiddenUntil);
      if (item.kind === 'coin') image.scaleX = Math.cos(time * 3 + item.distance);
    }
  }

  /** Opony rysują ślady przy poślizgu w bok i przy ostrym hamowaniu gracza. */
  private addSkids(car: Car): void {
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    const forward = car.vx * cos + car.vy * sin;
    const sideways = Math.abs(car.vy * cos - car.vx * sin);
    const braking = car === this.world.player && this.controls.brake && forward > 150;
    if (car.z > 0 || (sideways < SKID_SPEED && !braking)) {
      this.skidding.delete(car);
      return;
    }
    const wheels = [-24, 24].map((side) => ({ x: car.x - cos * 40 - sin * side, y: car.y - sin * 40 + cos * side }));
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
      skid = this.add.image(0, 0, '__WHITE').setTint(color(this.world.track.spec.surface.rut)).setAlpha(0.38).setDepth(1.5);
      this.skids[this.nextSkid] = skid;
    }
    this.nextSkid = (this.nextSkid + 1) % MAX_SKIDS;
    skid
      .setPosition((from.x + to.x) / 2, (from.y + to.y) / 2)
      .setRotation(Math.atan2(to.y - from.y, to.x - from.x))
      .setDisplaySize(Math.hypot(to.x - from.x, to.y - from.y) + 1, 12);
  }

  private addSmoke(): void {
    const { player, time, racing } = this.world;
    if (!racing || time < this.nextPuff || player.z > 0) return;
    this.nextPuff = time + 0.05;
    const speed = Math.hypot(player.vx, player.vy);
    const at = (back: number) => [player.x - Math.cos(player.angle) * back, player.y - Math.sin(player.angle) * back] as const;
    if (player.health < 40) {
      this.puffs.setParticleTint(player.health < 20 ? 0x222222 : 0x777777);
      this.puffs.emitParticleAt(...at(-45), 1);
    }
    const { surface, half } = this.world.track.spec;
    const offRoad = Math.abs(player.offset) > half + 15;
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
    const camera = this.cameras.main;
    switch (event.type) {
      case 'beep':
      case 'go':
        sound[event.type]();
        break;
      case 'jump':
        sound.jump();
        this.popText(event.x, event.y, 'Hop!', '#ffffff');
        break;
      case 'land':
        sound.bump();
        camera.shake(120, 0.004);
        break;
      case 'hit':
        sound.crash(event.power);
        this.sparks.emitParticleAt(event.x, event.y, 8 + Math.round(event.power / 40));
        camera.shake(200, Math.min(0.015, event.power / 40000));
        break;
      case 'item':
        this.reactToItem(event.item);
        break;
      case 'end':
        this.finish(event.ending);
        break;
    }
  }

  private reactToItem(item: Item): void {
    const { x, y, kind } = item;
    if (kind === 'coin') {
      sound.coin();
      this.popText(x, y, '+1', '#ffd166');
    } else if (kind === 'fuel' || kind === 'repair') {
      sound.pickup();
      this.popText(x, y, kind === 'fuel' ? 'Paliwo!' : 'Naprawione!', '#a8ffb0');
    } else if (kind === 'oil') {
      sound.slip();
    } else {
      sound.bump();
      this.cameras.main.shake(150, 0.006);
      if (kind === 'cone') this.sparks.emitParticleAt(x, y, 8);
    }
  }

  private popText(x: number, y: number, text: string, color: string): void {
    const label = addText(this, x, y, text, 64, { color, stroke: '#10183a', strokeThickness: 12 }).setDepth(10);
    this.tweens.add({
      targets: label,
      y: y - 140,
      alpha: { from: 1, to: 0, ease: 'Quad.easeIn' },
      duration: 900,
      onComplete: () => label.destroy(),
    });
  }

  private finish(ending: RaceResult['ending']): void {
    const { player, place, level, coins, time } = this.world;
    sound.stopEngine();
    const finished = ending === 'finish';
    const prize = finished ? Math.round([30, 20, 12, 6][place - 1]! * level.reward) : 0;
    const best = progress.best[recordKey()];
    const record = finished && (best === undefined || time < best);
    if (record) progress.best[recordKey()] = time;
    // Zebrane monety zostają także po przegranej.
    progress.coins += prize + coins;
    save();
    if (finished && progress.mode === 'cup') scoreCup(this.world.ranking().map((car) => this.world.cars.indexOf(car)));

    if (finished && place === 1) sound.win();
    else sound.lose();
    if (ending === 'crash') {
      this.sparks.emitParticleAt(player.x, player.y, 60);
      this.puffs.setParticleTint(0x333333);
      this.puffs.emitParticleAt(player.x, player.y, 25);
    }
    this.time.delayedCall(1300, () => {
      this.result = { ending, place, time, coins: prize + coins, record };
      this.scene.get('hud').scene.restart();
    });
  }
}
