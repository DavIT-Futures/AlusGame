import type { ThemeId } from './themes';
import { THEMES } from './themes';
import { SURFACES, type SurfaceId } from './surfaces';
import { angleDiff, resample, smoothLoop, type Point, type TrackSpec } from './track';

/** Trasy narysowane w edytorze. */
export interface CustomTrack {
  /** Rośnie po każdej zmianie, żeby rekord i obrazek drogi były od nowa. */
  revision: number;
  /** Punkty pętli, przez które biegnie droga. */
  points: [number, number][];
  theme: ThemeId;
  surface: SurfaceId;
  half: number;
}

export const SLOTS = 4;
export const WIDTHS = [
  { name: 'Wąska', half: 145 },
  { name: 'Średnia', half: 190 },
  { name: 'Szeroka', half: 240 },
] as const;
export const MIN_LENGTH = 8000;
export const MAX_LENGTH = 42_000;

const STEP = 20;

export interface Shape {
  path: Point[];
  length: number;
  /** Miejsca, w których droga nachodzi na samą siebie. */
  bad: Point[];
}

/** Zamienia punkty z edytora na drogę, po której da się jechać: łagodzi za ostre zakręty i szuka miejsc, gdzie jest za ciasno. */
export function shapeTrack(points: readonly [number, number][], half: number): Shape {
  let { points: path, total } = resample(smoothLoop(points), STEP);
  for (let round = 0; round < 160; round++) {
    const tight = tightSpots(path, half + 150);
    if (!tight.some(Boolean)) break;
    path = path.map((p, i) => {
      if (!tight[i]) return p;
      const [a, b] = [at(path, i - 6), at(path, i + 6)];
      return { x: (p.x * 2 + a.x + b.x) / 4, y: (p.y * 2 + a.y + b.y) / 4 };
    });
    if (round % 8 === 7) ({ points: path, total } = resample(path, STEP));
  }
  ({ points: path, total } = resample(path, STEP));
  return { path: startOnStraight(path), length: total, bad: findOverlaps(path, half) };
}

const at = (path: readonly Point[], i: number): Point => path[(i + path.length) % path.length]!;
const headings = (path: readonly Point[]) =>
  path.map((_, i) => {
    const [a, b] = [at(path, i - 1), at(path, i + 1)];
    return Math.atan2(b.y - a.y, b.x - a.x);
  });

/** Zakręty ciaśniejsze niż podany promień, razem z kawałkiem drogi przed nimi i za nimi. */
function tightSpots(path: readonly Point[], radius: number): boolean[] {
  const angles = headings(path);
  const n = path.length;
  const result = new Array<boolean>(n).fill(false);
  for (let i = 0; i < n; i++) {
    const bend = Math.abs(angleDiff(angles[(i - 3 + n) % n]!, angles[(i + 3) % n]!));
    if (bend / (6 * STEP) <= 1 / radius) continue;
    for (let k = -8; k <= 8; k++) result[(i + k + n) % n] = true;
  }
  return result;
}

/** Drogi mogą się krzyżować, ale nie mogą biec jedna po drugiej. */
function findOverlaps(path: readonly Point[], half: number): Point[] {
  const angles = headings(path);
  const n = path.length;
  const reach = half * 2 + 150;
  const apart = Math.ceil((reach * 1.7) / STEP);
  const bad: Point[] = [];
  for (let i = 0; i < n; i += 4) {
    for (let j = 0; j < n; j += 4) {
      const gap = Math.abs(i - j);
      if (Math.min(gap, n - gap) < apart) continue;
      const [a, b] = [path[i]!, path[j]!];
      if (Math.abs(a.x - b.x) > reach || Math.abs(a.y - b.y) > reach || Math.hypot(a.x - b.x, a.y - b.y) > reach) continue;
      if (Math.abs(Math.sin(angles[i]! - angles[j]!)) > 0.42) continue;
      bad.push(a);
      break;
    }
  }
  return bad;
}

/** Linia startu staje na najprostszym kawałku, bo auta ustawiają się przed nią w rzędzie. */
function startOnStraight(path: Point[]): Point[] {
  const angles = headings(path);
  const n = path.length;
  const bends = angles.map((angle, i) => Math.abs(angleDiff(angle, angles[(i + 1) % n]!)));
  // Skrzyżowanie na starcie liczy się jak ostry zakręt.
  for (let i = 0; i < n; i += 3) {
    for (let j = 0; j < n; j += 3) {
      const gap = Math.abs(i - j);
      if (Math.min(gap, n - gap) > 40 && Math.hypot(path[i]!.x - path[j]!.x, path[i]!.y - path[j]!.y) < 450) bends[i]! += 0.5;
    }
  }
  let best = 0;
  let lowest = Infinity;
  for (let i = 0; i < n; i += 3) {
    let sum = 0;
    for (let k = -36; k < 24; k++) sum += bends[(i + k + n) % n]!;
    if (sum < lowest - 0.001) [lowest, best] = [sum, i];
  }
  return [...path.slice(best), ...path.slice(0, best)];
}

export const isReady = ({ length, bad }: Shape) => length >= MIN_LENGTH && length <= MAX_LENGTH && bad.length === 0;

export const customId = (slot: number, track: CustomTrack) => `moja-${slot + 1}-${track.revision}`;

const specs = new Map<string, TrackSpec | null>();

/** Trasa gotowa do jazdy albo null, gdy jest niedokończona. */
export function customSpec(slot: number, track: CustomTrack | null | undefined): TrackSpec | null {
  if (!track) return null;
  const id = customId(slot, track);
  let spec = specs.get(id);
  if (spec === undefined) {
    const shape = shapeTrack(track.points, track.half);
    spec = isReady(shape)
      ? { id, name: `Moja trasa ${slot + 1}`, theme: THEMES[track.theme], surface: SURFACES[track.surface], half: track.half, seed: 17 + slot * 31, path: shape.path }
      : null;
    specs.set(id, spec);
  }
  return spec;
}
