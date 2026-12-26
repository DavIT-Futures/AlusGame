import * as Phaser from 'phaser';
import { chosenCar, chosenLevel, chosenTrack, progress, recordKey, save } from '../racing/progress';
import { sound } from '../racing/sound';
import { addRoad, CAR_TEXTURE_LENGTH, carTexture, groundTexture, itemTextures } from '../racing/textures';
import { angleDiff, Track } from '../racing/track';
import { seededRandom, World, type Car, type Controls, type Item, type WorldEvent } from '../racing/world';
import { addText } from '../ui';

const CAR_SCALE = 136 / CAR_TEXTURE_LENGTH;
const ZOOM = 1.15;
/** Na jakiej wysokości ekranu jest auto gracza. Nad nim musi być miejsce, żeby widzieć drogę. */
const PLAYER_Y = 0.6;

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
  controls: Controls = { steer: 0, gas: false, brake: false };
  result: RaceResult | null = null;
  private carImages = new Map<Car, { body: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Image }>();
  private itemImages = new Map<Item, Phaser.GameObjects.Image>();
  private puffs!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private heading = 0;
  /** Obrót, przy którym obrazek w świecie gry stoi prosto na ekranie. */
  private upright = 0;
  private nextPuff = 0;

  constructor() {
    super('race');
  }

  create(): void {
    const track = new Track(chosenTrack());
    this.world = new World(track, chosenLevel(), chosenCar(), seededRandom(track.spec.seed));
    this.controls = { steer: 0, gas: false, brake: false };
    this.result = null;
    this.carImages.clear();
    this.itemImages.clear();
    this.nextPuff = 0;
    this.heading = this.world.player.angle;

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
    this.show(delta / 1000);
  }

  private drawTrack(track: Track): void {
    const { minX, minY, maxX, maxY } = track.bounds;
    const margin = 2500;
    this.add
      .tileSprite(minX - margin, minY - margin, maxX - minX + margin * 2, maxY - minY + margin * 2, groundTexture(this, track.spec))
      .setOrigin(0);
    for (const image of addRoad(this, track, this.world.hills)) image.setDepth(1);
  }

  private addItems(track: Track): void {
    itemTextures(this);
    const scales: Partial<Record<Item['kind'], number>> = { oil: 0.95, hole: 0.85, tires: 0.9, rock: 0.95, decor: 0.85 };
    for (const item of this.world.items) {
      const flat = item.kind === 'hole' || item.kind === 'oil';
      const key = `item-${item.kind === 'decor' ? track.spec.decor : item.kind}`;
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

    // Kamera obraca się razem z autem: „w lewo” na ekranie to zawsze w lewo dla kierowcy.
    this.heading += angleDiff(this.heading, player.angle) * Math.min(1, seconds * 6);
    this.upright = this.heading + Math.PI / 2;
    this.cameras.main
      .setOrigin(0.5, PLAYER_Y)
      .setZoom(ZOOM)
      .setRotation(-this.upright)
      .setScroll(player.x - width / 2, player.y - height * PLAYER_Y);

    for (const [car, { body, shadow }] of this.carImages) {
      const scale = CAR_SCALE * (1 + car.z / 260);
      const angle = car.angle + Math.PI / 2;
      body.setPosition(car.x, car.y).setRotation(angle).setScale(scale).setDepth(car.z > 0 ? 8 : 5);
      // Cień odsuwa się od auta w powietrzu. Przesunięcie jest w dół ekranu, niezależnie od obrotu.
      const away = 8 + car.z * 1.1;
      shadow
        .setPosition(car.x - Math.sin(this.upright - 0.6) * away, car.y + Math.cos(this.upright - 0.6) * away)
        .setRotation(angle)
        .setScale(CAR_SCALE);
    }
    for (const [item, image] of this.itemImages) {
      image.setVisible(time >= item.hiddenUntil);
      if (item.kind !== 'hole' && item.kind !== 'oil') image.setRotation(this.upright);
      if (item.kind === 'coin') image.scaleX = Math.cos(time * 3 + item.distance);
    }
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
    if (speed > 150 && Math.abs(player.offset) > 190) {
      this.puffs.setParticleTint(Phaser.Display.Color.HexStringToColor(this.world.track.spec.groundSpot).color);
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
    const label = addText(this, x, y, text, 64, { color, stroke: '#10183a', strokeThickness: 12 }).setRotation(this.upright).setDepth(10);
    this.tweens.add({
      targets: label,
      x: x + Math.sin(this.upright) * 140,
      y: y - Math.cos(this.upright) * 140,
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
