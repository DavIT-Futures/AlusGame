import { angleDiff, type Track } from './track';
import type { Car, Place } from './world';

/** Rakieta leci nad drogą, aż dogoni auto, w które celuje. */
export interface Rocket extends Place {
  owner: Car;
  /** Bez celu, gdy nikt inny już nie jedzie. Wtedy rakieta leci prosto i wybucha. */
  target: Car | null;
  age: number;
  /** Położenie na trasie i to, w którą stronę po niej leci: do przodu albo wstecz. */
  progress: number;
  way: 1 | -1;
}

export const ROCKET_SPEED = 1500;
const HEIGHT = 34;
/** Tyle sekund rakieta leci prosto przed auto, zanim zacznie skręcać. */
const STRAIGHT = 0.18;
/** Bliżej niż tyle leci prosto w cel, a dalej trzyma się drogi. */
const DIRECT = 600;
const HIT = 75;
const LIFETIME = 14;
const LIFETIME_ALONE = 0.9;

export function launchRocket(owner: Car, target: Car | null): Rocket {
  const { x, y, z, ground, angle, progress } = owner;
  const way = target && target.progress < progress ? -1 : 1;
  return { owner, target, x: x + Math.cos(angle) * 70, y: y + Math.sin(angle) * 70, z: z + HEIGHT, ground, angle, age: 0, progress, way };
}

/** Przesuwa rakietę o krok. Zwraca true, gdy pora na wybuch. */
export function moveRocket(rocket: Rocket, track: Track, groundAt: (distance: number, offset: number) => number, seconds: number): boolean {
  const { target } = rocket;
  rocket.age += seconds;
  const distance = target ? Math.hypot(target.x - rocket.x, target.y - rocket.y) : Infinity;
  if (distance < HIT || rocket.age > (target ? LIFETIME : LIFETIME_ALONE)) return true;
  if (rocket.age > STRAIGHT) {
    const aim = target && distance < DIRECT ? target : track.at(rocket.progress + rocket.way * 260);
    const turn = angleDiff(rocket.angle, Math.atan2(aim.y - rocket.y, aim.x - rocket.x));
    // Z czasem skręca coraz ciaśniej, żeby nie krążyć wokół celu.
    const most = (7 + rocket.age * 3) * seconds;
    rocket.angle += Math.max(-most, Math.min(most, turn));
  }
  rocket.x += Math.cos(rocket.angle) * ROCKET_SPEED * seconds;
  rocket.y += Math.sin(rocket.angle) * ROCKET_SPEED * seconds;
  const spot = track.locate(rocket.x, rocket.y, rocket.progress);
  rocket.progress = spot.distance;
  rocket.ground = groundAt(spot.distance, spot.offset);
  rocket.z += (rocket.ground + HEIGHT - rocket.z) * Math.min(1, seconds * 12);
  return false;
}
