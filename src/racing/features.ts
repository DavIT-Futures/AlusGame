import { angleDiff, type Track } from './track';

/** Atrakcje trasy, wyliczane z jej kształtu: skrzyżowania, górki, rowy i pochylone zakręty. */

export interface Jump {
  distance: number;
  /** Jak mocno wybija: część prędkości zamieniona na lot w górę. */
  power: number;
}

/** Rów w poprzek drogi, tuż za dużą górką. Trzeba go przeskoczyć. */
export interface Ditch {
  from: number;
  to: number;
}

/** Zakręt z pochyloną drogą, która trzyma auto. */
export interface Bank {
  from: number;
  to: number;
  /** Po której stronie jest wysoka krawędź: 1 to prawa, -1 lewa. */
  outer: 1 | -1;
}

export interface Features {
  crossings: number[];
  jumps: Jump[];
  ditches: Ditch[];
  banks: Bank[];
}

export const GRAVITY = 1500;
const BIG = 0.55;
const SMALL = 0.3;
const FAST = 850;

/** Jak daleko od górki ląduje szybkie auto. */
export function flight(track: Track, jump: Jump): number {
  return (2 * jump.power * FAST * FAST) / (GRAVITY * track.spec.theme.gravity);
}

export function findFeatures(track: Track): Features {
  const crossings = findCrossings(track);
  const banks = findBanks(track);
  const { length } = track;

  const jumps: Jump[] = [];
  const isFree = (from: number, to: number) =>
    from > 500 &&
    to < length - 750 &&
    straight(track, from, to) &&
    // Wybicie musi być już na prostej, inaczej auto wylatuje z zakrętu w bok.
    banks.every((bank) => bank.to < from || bank.from > from + 230) &&
    jumps.every((jump) => to < jump.distance - 250 || from > jump.distance + flight(track, jump) + 250);
  const { half } = track.spec;
  const nearCrossing = (from: number, to: number) => crossings.some((c) => c > from - half - 85 && c < to + half + 85);

  // Nad skrzyżowaniem się skacze, ale tylko na jednej z dwóch dróg.
  const seen: number[] = [];
  for (const crossing of crossings) {
    const here = track.at(crossing);
    const isSecond = seen.some((other) => Math.hypot(track.at(other).x - here.x, track.at(other).y - here.y) < 200);
    if (isSecond) continue;
    const jump = { distance: crossing - half - 95, power: BIG };
    if (!isFree(jump.distance - 200, jump.distance + flight(track, jump) + 60)) continue;
    seen.push(crossing);
    jumps.push(jump);
  }

  const ditches: Ditch[] = [];
  let turn = 0;
  for (let d = 900; d < length - 1000; d += 40) {
    // Na zmianę: duża górka, trzy hopki, duża górka z rowem.
    const kind = turn % 3;
    const hops = kind === 1 ? [0, 330, 660] : [0];
    const power = kind === 1 ? SMALL : BIG;
    const group = hops.map((hop) => ({ distance: d + hop, power }));
    const last = group.at(-1)!;
    const end = last.distance + flight(track, last) + 60;
    if (!isFree(d - 200, end) || nearCrossing(d - 200, end)) continue;
    jumps.push(...group);
    if (kind === 2) ditches.push({ from: d + 90, to: d + 250 });
    turn++;
    d = end + 800;
  }
  return { crossings, jumps: jumps.sort((a, b) => a.distance - b.distance), ditches, banks };
}

function straight(track: Track, from: number, to: number): boolean {
  let bend = 0;
  for (let d = from; d < to; d += 100) bend += Math.abs(track.bend(d, d + 100));
  return bend < 0.75;
}

/** Miejsca, w których trasa przecina samą siebie. Każde skrzyżowanie jest na liście dwa razy. */
function findCrossings(track: Track): number[] {
  const { points, length } = track;
  const n = points.length;
  const step = length / n;
  const found: number[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 30; j < n; j++) {
      const [a, b, c, d] = [points[i]!, points[(i + 1) % n]!, points[j]!, points[(j + 1) % n]!];
      if (Math.abs(a.x - c.x) > step * 2 || Math.abs(a.y - c.y) > step * 2 || i + n - j < 30) continue;
      const side = (px: number, py: number, qx: number, qy: number, x: number, y: number) =>
        Math.sign((qx - px) * (y - py) - (qy - py) * (x - px));
      const splits =
        side(a.x, a.y, b.x, b.y, c.x, c.y) !== side(a.x, a.y, b.x, b.y, d.x, d.y) &&
        side(c.x, c.y, d.x, d.y, a.x, a.y) !== side(c.x, c.y, d.x, d.y, b.x, b.y);
      if (splits) found.push(i * step, j * step);
    }
  }
  return found.sort((a, b) => a - b).filter((d, i, all) => i === 0 || d - all[i - 1]! > step * 3);
}

/** Pochylone są zakręty ciasne i długie, na przykład nawroty o 180 stopni. */
function findBanks(track: Track): Bank[] {
  const banks: Bank[] = [];
  const window = 60;
  let from: number | null = null;
  let total = 0;
  for (let d = 300; d < track.length - 200; d += 20) {
    const bend = angleDiff(track.angleAt(d - window), track.angleAt(d + window));
    const tight = Math.abs(bend) / (window * 2) > 1 / 720 && (total === 0 || Math.sign(bend) === Math.sign(total));
    if (tight) {
      from ??= d;
      total += (bend * 20) / (window * 2);
      continue;
    }
    if (from !== null && Math.abs(total) > 1.2) banks.push({ from, to: d, outer: total > 0 ? -1 : 1 });
    from = null;
    total = 0;
  }
  return banks;
}
