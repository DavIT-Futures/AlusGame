import { angleDiff, type Track } from './track';

/** Atrakcje trasy, wyliczane z jej kształtu: skrzyżowania, pagórki i rampy na zakrętach. */

/** Pagórek, przez który biegnie droga. */
export interface Hill {
  from: number;
  to: number;
  height: number;
}

/** Rampa na zakręcie. Jej krawędź zagina się w górę jak w skateparku i wybija auto. */
export interface Bank {
  from: number;
  to: number;
  /** Po której stronie jest wysoka krawędź: 1 to prawa, -1 lewa. */
  outer: 1 | -1;
}

export interface Features {
  crossings: number[];
  banks: Bank[];
  hills: Hill[];
}

export const GRAVITY = 1500;
/** Długości kolejnych pagórków: raz jeden wielki, raz kilka małych pod rząd. */
const HILLS = [680, 360, 360, 360, 1150, 480, 860, 360, 360, 1000];
const STEEPNESS = 0.135;

export function findFeatures(track: Track): Features {
  const crossings = findCrossings(track);
  const { length } = track;
  const { seed } = track.spec;
  // Im bardziej skośne skrzyżowanie, tym dłuższy kawałek drogi jest wspólny i musi być płaski.
  const flat = crossings.map((c) => ({ c, reach: sharedLength(track, crossings, c) + 85 }));
  const nearCrossing = (from: number, to: number) => flat.some(({ c, reach }) => c > from - reach && c < to + reach);

  const hills: Hill[] = [];
  let turn = seed % HILLS.length;
  for (let d = 420; d < length - 620; d += 40) {
    const size = HILLS[turn % HILLS.length]!;
    // Gdzie nie mieści się duży pagórek, tam wchodzi mniejszy.
    const span = [size, 480, 360].find((s) => s <= size && d + s < length - 620 && !nearCrossing(d, d + s));
    if (!span) continue;
    hills.push({ from: d, to: d + span, height: span * STEEPNESS });
    turn++;
    d += span - 20;
  }
  // Na skrzyżowaniu droga musi być płaska.
  const banks = findBanks(track).filter((bank) => !nearCrossing(bank.from, bank.to));
  return { crossings, banks, hills };
}

/** Szerokość krawężnika lub pobocza, które leżą na wysokości drogi. */
export const VERGE = 18;

/** Jak szeroka jest skarpa przy drodze na danej wysokości. */
export const slopeWidth = (height: number): number => 26 + Math.abs(height) * 1.15;

/** Wysokość terenu w danym miejscu trasy. Od tego zależy i rysunek, i jazda. */
export function heightAt(track: Track, features: Features, distance: number, offset: number): number {
  const { length } = track;
  const { half } = track.spec;
  const d = ((distance % length) + length) % length;
  let height = 0;
  for (const hill of features.hills) {
    if (d > hill.from && d < hill.to) height += (hill.height / 2) * (1 - Math.cos(((d - hill.from) / (hill.to - hill.from)) * Math.PI * 2));
  }
  for (const bank of features.banks) {
    if (d < bank.from || d > bank.to) continue;
    // Rampa narasta stopniowo na początku i na końcu zakrętu.
    const ease = Math.min(1, (d - bank.from) / 160, (bank.to - d) / 160);
    const up = Math.max(0, Math.min(1, ((offset * bank.outer) / half - 0.2) / 0.8));
    height += up ** 1.7 * half * 0.42 * ease;
  }
  const beside = Math.abs(offset) - half - VERGE;
  return beside <= 0 ? height : height * Math.max(0, 1 - beside / slopeWidth(height));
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

/** Jak daleko od środka skrzyżowania obie drogi jeszcze na siebie nachodzą. */
export function sharedLength(track: Track, crossings: readonly number[], crossing: number): number {
  const { half } = track.spec;
  const here = track.at(crossing);
  const other = crossings.find((c) => c !== crossing && Math.hypot(track.at(c).x - here.x, track.at(c).y - here.y) < 60);
  if (other === undefined) return half;
  const angle = track.angleAt(crossing) - track.angleAt(other);
  return Math.max(half, (half * (1 + Math.abs(Math.cos(angle)))) / Math.max(0.3, Math.abs(Math.sin(angle))));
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
