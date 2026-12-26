export interface Point {
  x: number;
  y: number;
}

export interface TrackSpec {
  id: string;
  name: string;
  /** Punkty zamkniętej pętli, przez które przechodzi środek drogi. Pierwszy to linia startu. */
  points: readonly [number, number][];
  /** Przyczepność nawierzchni (1 = asfalt, mniej = ślisko). */
  grip: number;
  ground: string;
  groundSpot: string;
  road: string;
  line: string;
  decor: 'tree' | 'cactus' | 'pine';
  seed: number;
}

export const TRACKS: readonly TrackSpec[] = [
  {
    id: 'laka',
    name: 'Łąka',
    points: [[600, 2600], [600, 1400], [1000, 600], [2000, 400], [2900, 800], [3300, 1600], [4100, 2000], [4500, 2900], [3900, 3700], [2800, 3500], [1900, 3900], [1000, 3600]],
    grip: 1,
    ground: '#63b54a',
    groundSpot: '#57a63f',
    road: '#565b66',
    line: '#f5f5f5',
    decor: 'tree',
    seed: 11,
  },
  {
    id: 'pustynia',
    name: 'Pustynia',
    points: [[500, 3000], [500, 1500], [1000, 500], [2200, 400], [2750, 1200], [2350, 2100], [2700, 2900], [3600, 2700], [4000, 1600], [4800, 900], [5600, 1600], [5500, 3200], [4600, 4200], [3000, 4300], [1200, 4200]],
    grip: 0.85,
    ground: '#e9c275',
    groundSpot: '#deb363',
    road: '#8a6f5a',
    line: '#ffe9b8',
    decor: 'cactus',
    seed: 23,
  },
  {
    id: 'zima',
    name: 'Zima',
    points: [[600, 3200], [700, 2000], [500, 1000], [1200, 300], [2100, 800], [2300, 1900], [3100, 2400], [3800, 1700], [3600, 800], [4300, 200], [5200, 800], [5300, 2200], [4800, 3400], [3600, 3800], [2400, 3500], [1400, 4200]],
    grip: 0.5,
    ground: '#eaf3fb',
    groundSpot: '#d9e8f5',
    road: '#8fa6bd',
    line: '#ffffff',
    decor: 'pine',
    seed: 37,
  },
];

export const ROAD_HALF = 175;
const STEP = 20;

/** Pętla toru zamieniona na gęste, równo rozłożone punkty. */
export class Track {
  readonly points: Point[];
  readonly angles: number[];
  readonly length: number;
  readonly bounds: { minX: number; minY: number; maxX: number; maxY: number };

  constructor(readonly spec: TrackSpec) {
    const { points, total } = resample(smoothLoop(spec.points), STEP);
    this.points = points;
    this.length = total;
    this.angles = points.map((_, i) => {
      const before = this.point(i - 1);
      const after = this.point(i + 1);
      return Math.atan2(after.y - before.y, after.x - before.x);
    });
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    this.bounds = { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
  }

  private index(i: number): number {
    const n = this.points.length;
    return ((Math.round(i) % n) + n) % n;
  }

  private point(i: number): Point {
    return this.points[this.index(i)]!;
  }

  private indexAt(distance: number): number {
    return this.index((distance / this.length) * this.points.length);
  }

  angleAt(distance: number): number {
    return this.angles[this.indexAt(distance)]!;
  }

  /** Miejsce na torze: tyle pikseli od startu i tyle w prawo od środka drogi. */
  at(distance: number, offset = 0): Point {
    const i = this.indexAt(distance);
    const p = this.points[i]!;
    const angle = this.angles[i]!;
    return { x: p.x - Math.sin(angle) * offset, y: p.y + Math.cos(angle) * offset };
  }

  /** Najbliższe miejsce na torze w pobliżu ostatnio znanego. Dzięki temu nie da się skrócić trasy. */
  locate(x: number, y: number, near: number): { distance: number; offset: number } {
    const reach = 15;
    const center = Math.round((near / this.length) * this.points.length);
    let best = center;
    let bestDistance = Infinity;
    for (let i = center - reach; i <= center + reach; i++) {
      const p = this.point(i);
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    }
    const p = this.point(best);
    const angle = this.angles[this.index(best)]!;
    const along = (x - p.x) * Math.cos(angle) + (y - p.y) * Math.sin(angle);
    const offset = -(x - p.x) * Math.sin(angle) + (y - p.y) * Math.cos(angle);
    const limit = this.length / this.points.length / 2;
    return {
      distance: (best * this.length) / this.points.length + Math.max(-limit, Math.min(limit, along)),
      offset: Math.abs(along) > limit * 2 ? Math.sign(offset || 1) * Math.sqrt(bestDistance) : offset,
    };
  }

  /** O ile skręca droga na danym odcinku, w radianach. */
  bend(from: number, to: number): number {
    return angleDiff(this.angleAt(from), this.angleAt(to));
  }

  distanceToRoad(x: number, y: number): number {
    let best = Infinity;
    for (const p of this.points) best = Math.min(best, (p.x - x) ** 2 + (p.y - y) ** 2);
    return Math.sqrt(best);
  }
}

export function angleDiff(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** Krzywa Catmulla-Roma przez wszystkie punkty pętli. */
function smoothLoop(points: readonly [number, number][]): Point[] {
  const n = points.length;
  const result: Point[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [points[(i + n - 1) % n]!, points[i]!, points[(i + 1) % n]!, points[(i + 2) % n]!];
    for (let k = 0; k < 60; k++) {
      const t = k / 60;
      const blend = (axis: 0 | 1) =>
        0.5 *
        (2 * b[axis] +
          (c[axis] - a[axis]) * t +
          (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t +
          (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t * t * t);
      result.push({ x: blend(0), y: blend(1) });
    }
  }
  return result;
}

function resample(loop: Point[], step: number): { points: Point[]; total: number } {
  const lengths = loop.map((p, i) => {
    const next = loop[(i + 1) % loop.length]!;
    return Math.hypot(next.x - p.x, next.y - p.y);
  });
  const total = lengths.reduce((sum, l) => sum + l, 0);
  const count = Math.round(total / step);
  const points: Point[] = [];
  let segment = 0;
  let passed = 0;
  for (let i = 0; i < count; i++) {
    const target = (i / count) * total;
    while (passed + lengths[segment]! < target) passed += lengths[segment++]!;
    const a = loop[segment]!;
    const b = loop[(segment + 1) % loop.length]!;
    const t = (target - passed) / lengths[segment]!;
    points.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return { points, total };
}
