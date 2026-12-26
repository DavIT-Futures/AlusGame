import { SURFACES, type Surface } from './surfaces';
import { THEMES, type Theme } from './themes';

export interface Point {
  x: number;
  y: number;
}

/** Zakręt trasy: miejsce i promień. Między zakrętami droga jest prosta. */
type Corner = readonly [x: number, y: number, radius: number];

export interface TrackSpec {
  id: string;
  name: string;
  theme: Theme;
  surface: Surface;
  /** Połowa szerokości drogi. Łatwe trasy są szerokie, trudne wąskie. */
  half: number;
  seed: number;
  /** Kręta trasa: punkty, przez które biegnie droga. Pierwszy to linia startu. */
  points?: readonly [number, number][];
  /** Trasa z prostych i łuków: kolejne zakręty. Start jest na odcinku między pierwszym a drugim. */
  corners?: readonly Corner[];
  /** Gotowa linia drogi z edytora. */
  path?: readonly Point[];
  /** W którym miejscu odcinka startowego stoi linia startu, od 0 do 1. */
  start?: number;
}

/** Lista tras, od najłatwiejszej do najtrudniejszej. W tej kolejności jadą też mistrzostwa. */
export const TRACKS: readonly TrackSpec[] = [
  {
    id: 'owal', name: 'Owal', theme: THEMES.laka, surface: SURFACES.asfalt, half: 262, seed: 5,
    corners: [[500, 3100, 1100], [500, 500, 1100], [4700, 500, 1100], [4700, 3100, 1100]],
  },
  {
    id: 'laka', name: 'Łąka', theme: THEMES.laka, surface: SURFACES.asfalt, half: 255, seed: 11,
    points: [[600, 2600], [600, 1400], [1000, 600], [2000, 400], [2900, 800], [3300, 1600], [4100, 2000], [4500, 2900], [3900, 3700], [2800, 3500], [1900, 3900], [1000, 3600]],
  },
  {
    id: 'bumerang', name: 'Bumerang', theme: THEMES.jesien, surface: SURFACES.ziemia, half: 245, seed: 43,
    corners: [[500, 3900, 450], [500, 500, 450], [1400, 500, 450], [1400, 2900, 600], [4700, 2900, 450], [4700, 3800, 450]],
  },
  {
    id: 'ksiezyc', name: 'Księżyc', theme: THEMES.ksiezyc, surface: SURFACES.pyl, half: 240, seed: 59,
    corners: [[500, 3900, 600], [500, 500, 600], [5500, 500, 600], [5500, 3900, 600], [3000, 3000, 700]],
  },
  {
    id: 'plaza', name: 'Plaża', theme: THEMES.plaza, surface: SURFACES.piasek, half: 235, seed: 97,
    corners: [[500, 3700, 700], [500, 500, 800], [2600, 1300, 900], [4800, 500, 800], [4800, 3700, 800], [2600, 3100, 800]],
  },
  {
    id: 'osemka', name: 'Ósemka', theme: THEMES.miasto, surface: SURFACES.asfalt, half: 215, seed: 41,
    corners: [[500, 500, 550], [3500, 500, 550], [500, 3900, 550], [3500, 3900, 550]],
  },
  {
    id: 'agrafka', name: 'Agrafka', theme: THEMES.jesien, surface: SURFACES.szuter, half: 210, seed: 47,
    corners: [[500, 2900, 400], [500, 500, 400], [4300, 500, 400], [4300, 1300, 400], [1500, 1300, 400], [1500, 2100, 400], [4300, 2100, 400], [4300, 2900, 400]],
  },
  {
    id: 'petla', name: 'Pętla', theme: THEMES.laka, surface: SURFACES.asfalt, half: 200, seed: 53,
    corners: [[500, 3400, 500], [500, 600, 500], [3600, 600, 500], [3600, 2500, 450], [1800, 2500, 450], [1800, 1500, 450], [4900, 1500, 500], [4900, 3400, 500]],
  },
  {
    id: 'pustynia', name: 'Pustynia', theme: THEMES.pustynia, surface: SURFACES.piasek, half: 200, seed: 23,
    points: [[500, 3000], [500, 1500], [1000, 500], [2200, 400], [2750, 1200], [2350, 2100], [2700, 2900], [3600, 2700], [4000, 1600], [4800, 900], [5600, 1600], [5500, 3200], [4600, 4200], [3000, 4300], [1200, 4200]],
  },
  {
    id: 'slimak', name: 'Ślimak', theme: THEMES.laka, surface: SURFACES.ziemia, half: 195, seed: 61,
    corners: [[500, 3100, 500], [500, 500, 500], [4500, 500, 500], [4500, 3900, 500], [1300, 3900, 500], [1300, 1300, 500], [3700, 1300, 500], [3700, 3100, 500]],
  },
  {
    id: 'farma', name: 'Farma', theme: THEMES.farma, surface: SURFACES.bloto, half: 190, seed: 101,
    corners: [[500, 3900, 450], [500, 500, 450], [3000, 500, 450], [3000, 1500, 450], [4700, 1500, 450], [4700, 3900, 450], [3600, 3900, 450], [3600, 2700, 450], [2000, 2700, 450], [2000, 3900, 450]],
  },
  {
    id: 'kanion', name: 'Kanion', theme: THEMES.pustynia, surface: SURFACES.szuter, half: 185, seed: 73,
    corners: [[600, 3800, 450], [600, 500, 450], [2300, 1500, 450], [4000, 500, 450], [4900, 1700, 350], [3300, 2500, 300], [4900, 3300, 350], [3800, 4200, 450], [2200, 3000, 500]],
  },
  {
    id: 'gwiazda', name: 'Gwiazda', theme: THEMES.miasto, surface: SURFACES.asfalt, half: 175, seed: 71,
    corners: [[4052, 4661, 350], [513, 2089, 350], [4887, 2089, 350], [1348, 4661, 350], [2700, 500, 350]],
  },
  {
    id: 'zima', name: 'Zima', theme: THEMES.zima, surface: SURFACES.snieg, half: 175, seed: 37,
    points: [[600, 3200], [700, 2000], [500, 1000], [1200, 300], [2100, 800], [2300, 1900], [3100, 2400], [3800, 1700], [3600, 800], [4300, 200], [5200, 800], [5300, 2200], [4800, 3400], [3600, 3800], [2400, 3500], [1400, 4200]],
  },
  {
    id: 'precel', name: 'Precel', theme: THEMES.ksiezyc, surface: SURFACES.pyl, half: 170, seed: 83, start: 0.75,
    corners: [[500, 1300, 500], [3700, 1300, 500], [3700, 3700, 500], [1700, 3700, 500], [1700, 500, 500], [4900, 500, 500], [4900, 2500, 500], [500, 2500, 500]],
  },
  {
    id: 'zygzak', name: 'Zygzak', theme: THEMES.wulkan, surface: SURFACES.zuzel, half: 165, seed: 79,
    corners: [[500, 3300, 400], [500, 500, 400], [1300, 500, 400], [1300, 2300, 400], [2100, 2300, 400], [2100, 500, 400], [2900, 500, 400], [2900, 2300, 400], [3700, 2300, 400], [3700, 500, 400], [4500, 500, 400], [4500, 3300, 400]],
  },
  {
    id: 'lodowisko', name: 'Lodowisko', theme: THEMES.zima, surface: SURFACES.lod, half: 185, seed: 67,
    corners: [[500, 2900, 650], [500, 500, 650], [2300, 500, 650], [2300, 2000, 500], [3700, 2000, 500], [3700, 500, 500], [5000, 500, 500], [5000, 3500, 650], [2300, 3500, 650]],
  },
  {
    id: 'centrum', name: 'Centrum', theme: THEMES.miasto, surface: SURFACES.asfalt, half: 145, seed: 103,
    corners: [[500, 4100, 300], [500, 500, 300], [1700, 500, 300], [1700, 1500, 300], [2900, 1500, 300], [2900, 500, 300], [4500, 500, 300], [4500, 2500, 300], [1500, 2500, 300], [1500, 3300, 300], [4500, 3300, 300], [4500, 4100, 300]],
  },
  {
    id: 'labirynt', name: 'Labirynt', theme: THEMES.wulkan, surface: SURFACES.zuzel, half: 145, seed: 89,
    corners: [[500, 4100, 400], [500, 500, 400], [2500, 500, 400], [2500, 1300, 400], [1300, 1300, 400], [1300, 2100, 400], [5300, 2100, 500], [5300, 500, 500], [3500, 500, 500], [3500, 3300, 500], [1300, 3300, 400], [1300, 4100, 400]],
  },
  {
    id: 'final', name: 'Wielki Finał', theme: THEMES.jesien, surface: SURFACES.szuter, half: 140, seed: 107,
    corners: [[500, 4300, 340], [500, 500, 400], [5700, 500, 400], [5700, 1300, 400], [1900, 1300, 400], [1900, 3600, 400], [2900, 3600, 400], [2900, 2100, 400], [5700, 2100, 400], [5700, 2900, 400], [1200, 2900, 340], [1200, 4300, 340]],
  },
];

const STEP = 20;

/** Pętla toru zamieniona na gęste, równo rozłożone punkty. */
export class Track {
  readonly points: Point[];
  readonly angles: number[];
  readonly length: number;
  readonly bounds: { minX: number; minY: number; maxX: number; maxY: number };

  constructor(readonly spec: TrackSpec) {
    const { points, total } = resample(outline(spec), STEP);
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

function outline({ path, points, corners, start = 0.55 }: TrackSpec): Point[] {
  if (path) return [...path];
  if (points) return smoothLoop(points);
  return roundedLoop(corners ?? [], start);
}

/** Wielokąt z zakrętami zaokrąglonymi do łuków. */
function roundedLoop(corners: readonly Corner[], start: number): Point[] {
  const n = corners.length;
  const [first, second] = [corners[0]!, corners[1]!];
  const result: Point[] = [
    { x: first[0] + (second[0] - first[0]) * start, y: first[1] + (second[1] - first[1]) * start },
  ];
  for (let k = 1; k <= n; k++) {
    const [px, py] = corners[(k + n - 1) % n]!;
    const [x, y, radius] = corners[k % n]!;
    const [nx, ny] = corners[(k + 1) % n]!;
    const into = Math.atan2(y - py, x - px);
    const turn = angleDiff(into, Math.atan2(ny - y, nx - x));
    const cut = radius * Math.tan(Math.abs(turn) / 2);
    const side = Math.sign(turn);
    // Środek łuku leży po wewnętrznej stronie zakrętu.
    const cx = x - Math.cos(into) * cut - Math.sin(into) * radius * side;
    const cy = y - Math.sin(into) * cut + Math.cos(into) * radius * side;
    const steps = Math.ceil(Math.abs(turn) * 16);
    for (let i = 0; i <= steps; i++) {
      const angle = into + (turn * i) / steps;
      result.push({ x: cx + Math.sin(angle) * radius * side, y: cy - Math.cos(angle) * radius * side });
    }
  }
  return result;
}

/** Krzywa Catmulla-Roma przez wszystkie punkty pętli. */
export function smoothLoop(points: readonly [number, number][]): Point[] {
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

export function resample(loop: Point[], step: number): { points: Point[]; total: number } {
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
