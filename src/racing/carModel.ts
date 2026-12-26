import type { CarShape, CarSpec } from './cars';
import { sortable, type FaceTree } from './faceTree';
import { RISE, shade, TILT, toNumber, TURN, type ScreenPoint } from './iso';

/** Trójwymiarowe auta z płaskich ścianek, rysowane na bieżąco pod dowolnym kątem. */

export type Vec = readonly [x: number, y: number, z: number];

export type CarModel = FaceTree;

/** Ścianka. Układ auta: x do przodu, y w prawo, z w górę. */
export interface Face {
  points: readonly Vec[];
  normal: Vec;
  color: number;
}

/** Przekrój nadwozia w jednym miejscu: szerokość dołu, dół, wysokość boku, szerokość góry i sama góra. */
type Section = readonly [x: number, width: number, low: number, shoulder: number, topWidth: number, top: number];

const GLASS = 0x2b4259;
const DARK = 0x22252c;
const TYRE = 0x1c1d22;
const RIM = 0xc9ced8;

class Builder {
  readonly faces: Face[] = [];

  face(points: readonly Vec[], color: number, inside: Vec): void {
    const [a, b, c] = [points[0]!, points[1]!, points[2]!];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    let n: Vec = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...n);
    if (size < 0.001) return;
    const outward = (a[0] - inside[0]) * n[0] + (a[1] - inside[1]) * n[1] + (a[2] - inside[2]) * n[2] >= 0 ? 1 : -1;
    n = [(n[0] / size) * outward, (n[1] / size) * outward, (n[2] / size) * outward];
    this.faces.push({ points, normal: n, color });
  }

  /** Bryła rozpięta na kolejnych przekrojach. Kolor może zależeć od miejsca. */
  loft(sections: readonly Section[], color: number | ((part: 'side' | 'top' | 'end', index: number) => number)): void {
    const pick = typeof color === 'number' ? () => color : color;
    const ring = ([x, w, low, shoulder, tw, top]: Section): Vec[] => [
      [x, w, low], [x, w, shoulder], [x, tw, top], [x, -tw, top], [x, -w, shoulder], [x, -w, low],
    ];
    for (let i = 0; i < sections.length - 1; i++) {
      const [a, b] = [ring(sections[i]!), ring(sections[i + 1]!)];
      const inside: Vec = [(a[0]![0] + b[0]![0]) / 2, 0, (a[0]![2] + Math.min(a[1]![2], b[1]![2])) / 2];
      for (let k = 0; k < 5; k++) {
        const part = k === 2 ? 'top' : 'side';
        const quad = [a[k]!, b[k]!, b[k + 1]!, a[k + 1]!];
        this.face(quad, pick(part, i), inside);
      }
    }
    const middle: Vec = [(sections[0]![0] + sections.at(-1)![0]) / 2, 0, 20];
    this.face(ring(sections[0]!), pick('end', 0), middle);
    this.face(ring(sections.at(-1)!), pick('end', sections.length - 1), middle);
  }

  box(x: number, y: number, z: number, length: number, width: number, height: number, color: number): void {
    const [x0, x1, y0, y1, z0, z1] = [x - length / 2, x + length / 2, y - width / 2, y + width / 2, z, z + height];
    const inside: Vec = [x, y, z + height / 2];
    this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], color, inside);
    for (const yy of [y0, y1]) this.face([[x0, yy, z0], [x1, yy, z0], [x1, yy, z1], [x0, yy, z1]], color, inside);
    for (const xx of [x0, x1]) this.face([[xx, y0, z0], [xx, y1, z0], [xx, y1, z1], [xx, y0, z1]], color, inside);
  }

  /** Naklejka na obu bokach auta: okno, pas albo drzwi. */
  onSides(y: number, points: readonly (readonly [x: number, z: number])[], color: number): void {
    for (const side of [-1, 1]) {
      this.face(points.map(([x, z]): Vec => [x, side * (y + 0.5), z]), color, [points[0]![0], 0, points[0]![1]]);
    }
  }

  /** Pas wzdłuż nadwozia, na masce, dachu i klapie. */
  stripe(sections: readonly Section[], y: number, width: number, color: number): void {
    for (let i = 0; i < sections.length - 1; i++) {
      const [a, b] = [sections[i]!, sections[i + 1]!];
      const [za, zb] = [a[5] + 0.6, b[5] + 0.6];
      this.face(
        [[a[0], y - width / 2, za], [b[0], y - width / 2, zb], [b[0], y + width / 2, zb], [a[0], y + width / 2, za]],
        color, [(a[0] + b[0]) / 2, y, 0],
      );
    }
  }

  wheels(front: number, rear: number, y: number, radius: number, width: number, rim = RIM): void {
    const sides = 12;
    for (const x of new Set([front, rear])) {
      for (const side of [-1, 1]) {
        const inner = side * (y - width);
        const outer = side * y;
        const at = (k: number, r: number, yy: number): Vec => {
          const angle = (k / sides) * Math.PI * 2;
          return [x + Math.cos(angle) * r, yy, radius + Math.sin(angle) * r];
        };
        const disc = (r: number, yy: number) => Array.from({ length: sides }, (_, k) => at(k, r, yy));
        const center: Vec = [x, (inner + outer) / 2, radius];
        for (let k = 0; k < sides; k++) {
          this.face([at(k, radius, inner), at(k + 1, radius, inner), at(k + 1, radius, outer), at(k, radius, outer)], TYRE, center);
        }
        this.face(disc(radius, outer), TYRE, center);
        this.face(disc(radius * 0.6, outer + side * 0.6), rim, center);
        this.face(disc(radius * 0.22, outer + side * 1.2), DARK, center);
      }
    }
  }

  lights(front: number, rear: number, y: number, z: number, width = 11, height = 6): void {
    for (const side of [-1, 1]) {
      const [a, b] = [side * y - width / 2, side * y + width / 2];
      this.face([[front, a, z], [front, b, z], [front, b, z + height], [front, a, z + height]], 0xfff3b8, [0, 0, z]);
      this.face([[rear, a, z], [rear, b, z], [rear, b, z + height], [rear, a, z + height]], 0xff3b3b, [0, 0, z]);
    }
  }

  spoiler(x: number, z: number, width: number, height: number, color: number): void {
    for (const side of [-1, 1]) this.box(x, side * width * 0.36, z, 5, 4, height, DARK);
    this.box(x - 2, 0, z + height, 15, width, 4, color);
  }
}

/** Zwykłe nadwozie z maską, kabiną i bagażnikiem. */
interface RoadCar {
  body: readonly Section[];
  /** Podstawa tylnej szyby, tył dachu, przód dachu, podstawa przedniej szyby. */
  cabin: readonly [number, number, number, number];
  cabinWidth: readonly [base: number, roof: number];
  cabinHeight: readonly [base: number, roof: number];
  wheels: readonly [front: number, rear: number, y: number, radius: number, width: number];
  roof?: number;
}

function roadCar(b: Builder, color: number, { body, cabin, cabinWidth, cabinHeight, wheels, roof }: RoadCar): Section[] {
  b.wheels(...wheels);
  b.loft(body, (part) => (part === 'end' ? shade(color, 0.92) : color));
  // Ciemny próg i zderzaki.
  const [first, last] = [body[0]!, body.at(-1)!];
  b.onSides(Math.max(...body.map((s) => s[1])), [[wheels[1] + 20, 7], [wheels[0] - 20, 7], [wheels[0] - 20, 12], [wheels[1] + 20, 12]], DARK);
  for (const [x, w] of [[first[0] - 0.5, first[1]], [last[0] + 0.5, last[1]]] as const) {
    b.face([[x, -w, 8], [x, w, 8], [x, w, 14], [x, -w, 14]], DARK, [0, 0, 10]);
  }

  const [x0, x1, x2, x3] = cabin;
  const [base, top] = cabinWidth;
  const [low, high] = cabinHeight;
  const glass: Section[] = [
    [x0, base, low, low + 0.5, base - 2, low + 1],
    [x1, base, low, low + 3, top, high],
    [x2, base, low, low + 3, top, high],
    [x3, base, low, low + 0.5, base - 2, low + 1],
  ];
  b.loft(glass, (part, i) => (part === 'top' && i === 1 ? (roof ?? color) : GLASS));
  // Słupki dachu w kolorze nadwozia.
  const middle = (x1 + x2) / 2 - 3;
  for (const side of [-1, 1]) {
    for (const [bottom, up] of [[middle, middle], [x1 - 3, x1 - 1]] as const) {
      b.face(
        [[bottom - 3, side * (base + 0.4), low + 3], [bottom + 3, side * (base + 0.4), low + 3], [up + 3, side * (top + 0.6), high], [up - 3, side * (top + 0.6), high]],
        roof ?? color, [bottom, 0, low],
      );
    }
  }
  return glass.slice(1, 3);
}

const SEDAN: RoadCar = {
  body: [[-68, 27, 9, 22, 24, 27], [-60, 31, 8, 24, 27, 31], [-34, 32, 8, 25, 28, 32], [24, 32, 8, 25, 28, 31], [56, 31, 8, 22, 26, 27], [68, 26, 9, 18, 22, 22]],
  cabin: [-46, -28, 8, 30], cabinWidth: [28, 22], cabinHeight: [31, 50], wheels: [42, -42, 34, 14, 11],
};
const HATCH: RoadCar = {
  body: [[-56, 28, 9, 25, 25, 30], [-50, 31, 8, 27, 28, 33], [20, 31, 8, 27, 28, 33], [46, 30, 8, 24, 26, 29], [58, 26, 9, 19, 21, 24]],
  cabin: [-54, -44, 8, 32], cabinWidth: [28, 23], cabinHeight: [33, 55], wheels: [36, -36, 33, 14, 11],
};
const SPORT: RoadCar = {
  body: [[-68, 29, 9, 24, 25, 29], [-56, 33, 7, 25, 28, 32], [-28, 33, 7, 23, 28, 29], [22, 32, 7, 21, 27, 26], [54, 31, 7, 17, 24, 20], [71, 24, 8, 12, 19, 15]],
  cabin: [-44, -20, 2, 28], cabinWidth: [27, 19], cabinHeight: [28, 43], wheels: [43, -42, 35, 14, 13],
};
const MUSCLE: RoadCar = {
  body: [[-69, 30, 9, 25, 27, 30], [-58, 33, 8, 27, 29, 34], [-30, 33, 8, 26, 29, 32], [16, 33, 8, 26, 29, 32], [60, 32, 8, 25, 28, 30], [70, 30, 9, 22, 26, 27]],
  cabin: [-46, -24, -2, 16], cabinWidth: [28, 21], cabinHeight: [32, 48], wheels: [44, -42, 35, 15, 13],
};
const SUPER: RoadCar = {
  body: [[-66, 32, 9, 26, 28, 32], [-50, 35, 7, 26, 29, 33], [-20, 33, 7, 22, 28, 29], [22, 33, 7, 19, 27, 24], [56, 32, 7, 14, 22, 16], [73, 22, 8, 10, 15, 12]],
  cabin: [-46, -14, 4, 38], cabinWidth: [26, 17], cabinHeight: [26, 41], wheels: [44, -43, 36, 14, 14],
};
const SUV: RoadCar = {
  body: [[-62, 31, 15, 35, 29, 40], [-54, 33, 14, 37, 30, 42], [18, 33, 14, 37, 30, 42], [54, 32, 14, 34, 29, 38], [62, 30, 15, 30, 27, 34]],
  cabin: [-58, -50, 6, 22], cabinWidth: [30, 26], cabinHeight: [42, 64], wheels: [40, -40, 36, 18, 14],
};

const MODELS: Record<CarShape, (b: Builder, color: number, accent: number) => void> = {
  sedan(b, color, accent) {
    roadCar(b, color, SEDAN);
    b.lights(68.5, -68.5, 18, 17);
    // Szachownica i znak na dachu taksówki.
    for (let k = 0; k < 10; k++) b.onSides(32, [[-38 + k * 7, 17], [-31 + k * 7, 17], [-31 + k * 7, 22], [-38 + k * 7, 22]], k % 2 ? 0xffffff : accent);
    b.box(-10, 0, 50, 11, 24, 9, accent);
    b.box(-10, 0, 59, 8, 20, 1, 0xffffff);
  },
  hatch(b, color, accent) {
    const roof = roadCar(b, color, HATCH);
    b.lights(58.5, -56.5, 18, 17, 12, 8);
    b.stripe(roof, 0, 14, accent);
  },
  bus(b, color, accent) {
    b.wheels(42, -42, 33, 14, 10);
    b.loft([[-72, 29, 9, 60, 25, 67], [-68, 31, 8, 62, 26, 70], [64, 31, 8, 62, 26, 70], [72, 29, 9, 58, 25, 66]], (part) => (part === 'top' ? accent : color));
    for (let k = 0; k < 6; k++) b.onSides(31, [[-62 + k * 21, 36], [-44 + k * 21, 36], [-44 + k * 21, 57], [-62 + k * 21, 57]], GLASS);
    b.onSides(31, [[-68, 24], [66, 24], [66, 29], [-68, 29]], accent);
    b.face([[72.6, -26, 32], [72.6, 26, 32], [72.6, 25, 57], [72.6, -25, 57]], GLASS, [0, 0, 40]);
    b.face([[-72.6, -22, 38], [-72.6, 22, 38], [-72.6, 22, 57], [-72.6, -22, 57]], GLASS, [0, 0, 40]);
    b.lights(72.8, -72.8, 20, 16);
    b.box(-20, 0, 70, 34, 26, 5, 0xd5d9e0);
  },
  sport(b, color, accent) {
    const roof = roadCar(b, color, SPORT);
    for (const y of [-7, 7]) {
      b.stripe(SPORT.body, y, 7, accent);
      b.stripe(roof, y, 7, accent);
    }
    b.lights(66, -68.6, 21, 14, 11, 4);
    b.spoiler(-60, 31, 60, 9, color);
  },
  muscle(b, color, accent) {
    const roof = roadCar(b, color, MUSCLE);
    b.stripe(MUSCLE.body, 0, 20, accent);
    b.stripe(roof, 0, 20, accent);
    b.box(36, 0, 31, 22, 14, 6, DARK);
    b.lights(70.5, -69.5, 21, 18);
  },
  super(b, color, accent) {
    roadCar(b, color, { ...SUPER, roof: accent });
    b.onSides(34.5, [[-40, 14], [-18, 12], [-12, 20], [-36, 25]], DARK);
    b.stripe(SUPER.body.slice(3), 0, 16, accent);
    b.lights(63, -66.6, 23, 13, 12, 4);
    b.spoiler(-58, 32, 66, 12, accent);
  },
  suv(b, color, accent) {
    roadCar(b, color, SUV);
    b.lights(62.6, -62.6, 21, 25, 10, 8);
    for (const x of [-42, -26, -10]) b.box(x, 0, 64, 4, 50, 3, accent);
    for (const side of [-1, 1]) b.box(-24, side * 24, 66, 46, 3, 3, accent);
    b.box(-67, 0, 22, 8, 28, 26, TYRE);
    b.box(-71.5, 0, 29, 1, 13, 12, RIM);
  },
  pickup(b, color, accent) {
    b.wheels(42, -44, 36, 18, 14);
    b.loft([[-70, 32, 15, 36, 31, 38], [12, 32, 15, 36, 31, 38], [54, 32, 15, 35, 29, 39], [66, 30, 16, 30, 27, 34]], color);
    b.face([[-65, -26, 38.6], [-14, -26, 38.6], [-14, 26, 38.6], [-65, 26, 38.6]], DARK, [0, 0, 0]);
    b.onSides(32, [[-68, 25], [60, 25], [60, 30], [-68, 30]], accent);
    b.loft([[-12, 29, 38, 41, 25, 62], [10, 29, 38, 41, 25, 62], [28, 29, 38, 39, 27, 40]], (part, i) => (part === 'top' && i === 0 ? color : GLASS));
    // Ładunek na pace.
    b.box(-46, -10, 38, 22, 20, 14, 0xc98f4a);
    b.box(-34, 13, 38, 18, 16, 10, 0xa8703a);
    b.lights(66.6, -70.6, 21, 24, 10, 8);
  },
  buggy(b, color, accent) {
    b.wheels(46, -44, 39, 19, 16, 0xffd166);
    b.loft([[-54, 18, 18, 30, 16, 34], [-10, 23, 14, 32, 20, 35], [30, 20, 14, 28, 16, 32], [62, 11, 18, 23, 8, 26]], color);
    b.box(-6, 0, 34, 26, 26, 9, DARK);
    b.box(-14, 0, 43, 9, 22, 15, accent);
    // Klatka z rurek.
    for (const side of [-1, 1]) {
      b.box(-26, side * 20, 34, 4, 4, 30, 0xe8ebf0);
      b.box(12, side * 19, 33, 4, 4, 30, 0xe8ebf0);
      b.box(-7, side * 20, 63, 42, 4, 4, 0xe8ebf0);
    }
    b.box(-26, 0, 63, 4, 40, 4, 0xe8ebf0);
    b.box(12, 0, 63, 5, 40, 4, 0xe8ebf0);
    for (const y of [-12, 0, 12]) b.box(13, y, 67, 5, 9, 7, 0xfff3b8);
    b.box(-46, 0, 32, 20, 24, 12, 0x8a92a0);
  },
  monster(b, color, accent) {
    b.wheels(44, -44, 47, 29, 25, accent);
    b.box(0, 0, 30, 96, 26, 9, DARK);
    const lift = (s: Section): Section => [s[0], s[1], s[2] + 32, s[3] + 32, s[4], s[5] + 32];
    const body = ([[-62, 28, 9, 24, 26, 28], [-54, 30, 8, 25, 27, 30], [18, 30, 8, 25, 27, 30], [52, 29, 8, 22, 26, 26], [62, 26, 9, 18, 22, 22]] as Section[]).map(lift);
    b.loft(body, color);
    b.loft([[-40, 27, 61, 62, 25, 63], [-26, 27, 61, 64, 21, 81], [6, 27, 61, 64, 21, 81], [24, 27, 61, 62, 25, 63]], (part, i) => (part === 'top' && i === 1 ? color : GLASS));
    // Płomienie na bokach.
    for (let k = 0; k < 4; k++) b.onSides(30, [[56 - k * 20, 43], [56 - k * 20, 55], [32 - k * 20, 49]], accent);
    b.stripe(body.slice(2), 0, 18, accent);
    b.lights(62.6, -62.6, 18, 50);
  },
  police(b, color, accent) {
    roadCar(b, color, SEDAN);
    b.onSides(32, [[-60, 14], [58, 14], [58, 21], [-60, 21]], accent);
    b.stripe(SEDAN.body.slice(3), 0, 40, accent);
    b.box(-10, -9, 50, 9, 17, 7, 0xff3030);
    b.box(-10, 9, 50, 9, 17, 7, 0x2f7bff);
    b.lights(68.5, -68.5, 18, 17);
  },
  ambulance(b, color, accent) {
    b.wheels(44, -40, 34, 15, 11);
    b.loft([[18, 30, 9, 40, 27, 46], [38, 30, 8, 38, 26, 44], [56, 29, 8, 28, 26, 33], [68, 27, 9, 23, 23, 28]], color);
    b.loft([[-68, 32, 9, 66, 30, 70], [20, 32, 9, 66, 30, 70]], color);
    b.face([[38.5, -24, 45], [38.5, 24, 45], [55, 23, 34], [55, -23, 34]], GLASS, [30, 0, 20]);
    b.face([[20.6, -26, 47], [20.6, 26, 47], [20.6, 26, 60], [20.6, -26, 60]], GLASS, [0, 0, 50]);
    b.onSides(32, [[-67, 26], [19, 26], [19, 34], [-67, 34]], accent);
    b.onSides(32, [[-30, 40], [-22, 40], [-22, 62], [-30, 62]], accent);
    b.onSides(32, [[-37, 47], [-15, 47], [-15, 55], [-37, 55]], accent);
    b.face([[-50, -5, 70.6], [-4, -5, 70.6], [-4, 5, 70.6], [-50, 5, 70.6]], accent, [0, 0, 0]);
    b.face([[-32, -23, 70.6], [-22, -23, 70.6], [-22, 23, 70.6], [-32, 23, 70.6]], accent, [0, 0, 0]);
    b.box(14, -13, 70, 8, 18, 7, 0x2f7bff);
    b.box(14, 13, 70, 8, 18, 7, 0x2f7bff);
    b.lights(68.6, -68.6, 19, 17);
  },
  firetruck(b, color, accent) {
    b.wheels(46, -40, 35, 17, 12);
    b.loft([[22, 33, 10, 56, 29, 64], [58, 33, 10, 54, 29, 62], [74, 31, 11, 40, 28, 43]], color);
    b.loft([[-74, 33, 11, 52, 32, 54], [20, 33, 11, 52, 32, 54]], (part) => (part === 'top' ? 0x9aa2ae : color));
    b.face([[58.6, -26, 61], [58.6, 26, 61], [73, 25, 44], [73, -25, 44]], GLASS, [40, 0, 30]);
    b.onSides(33, [[30, 38], [56, 38], [56, 55], [30, 55]], GLASS);
    b.onSides(33, [[-72, 24], [70, 24], [70, 30], [-72, 30]], accent);
    for (const x of [-60, -36, -12]) b.onSides(33, [[x - 9, 34], [x + 9, 34], [x + 9, 49], [x - 9, 49]], 0xb7bec9);
    // Drabina.
    for (const side of [-1, 1]) b.box(-16, side * 11, 58, 108, 4, 5, accent);
    for (let x = -62; x < 36; x += 13) b.box(x, 0, 59, 4, 20, 3, accent);
    b.box(46, 0, 64, 8, 44, 7, 0x2f7bff);
    b.lights(74.6, -74.6, 21, 17);
  },
  kart(b, color, accent) {
    b.wheels(38, -36, 36, 11, 13, accent);
    b.box(0, 0, 7, 84, 34, 6, DARK);
    b.loft([[24, 20, 8, 14, 18, 17], [44, 16, 8, 15, 14, 19], [58, 24, 7, 11, 20, 14]], color);
    for (const side of [-1, 1]) b.box(2, side * 25, 7, 38, 12, 12, color);
    b.box(-28, 0, 12, 12, 30, 24, DARK);
    // Kierowca w kasku.
    b.box(-14, 0, 14, 18, 24, 22, accent);
    b.box(-13, 0, 36, 18, 18, 17, 0xffffff);
    b.box(-3.4, 0, 41, 1.5, 15, 7, GLASS);
    b.box(10, 0, 26, 3, 16, 7, DARK);
    b.box(-46, 0, 12, 16, 26, 12, 0x8a92a0);
  },
  rally(b, color, accent) {
    const roof = roadCar(b, color, { ...HATCH, wheels: [36, -36, 35, 15, 13] });
    b.onSides(31, [[-50, 12], [-20, 12], [10, 27], [-26, 27]], accent);
    b.stripe(HATCH.body.slice(2), -12, 10, accent);
    b.stripe(roof, 0, 20, accent);
    b.lights(58.6, -56.6, 18, 17, 12, 8);
    for (const y of [-15, -5, 5, 15]) b.box(56, y, 24, 5, 8, 8, 0xfff3b8);
    b.box(-28, 0, 55, 12, 14, 6, DARK);
    b.spoiler(-52, 50, 56, 10, accent);
  },
  formula(b, color, accent) {
    b.wheels(48, -48, 39, 16, 18, 0x9aa2ae);
    b.box(48, 0, 14, 4, 50, 3, DARK);
    b.box(-48, 0, 14, 4, 50, 3, DARK);
    b.loft([[-62, 9, 8, 22, 6, 28], [-34, 15, 7, 26, 9, 38], [-12, 17, 7, 24, 12, 30], [22, 13, 7, 19, 10, 24], [70, 6, 7, 11, 4, 14]], color);
    for (const side of [-1, 1]) {
      const pod = ([[-36, 9, 7, 16, 7, 19], [-6, 11, 7, 20, 9, 23], [10, 9, 7, 19, 7, 22]] as Section[]);
      b.box(-14, side * 21, 7, 48, 13, 14, shade(color, 0.95));
      b.stripe(pod, side * 21, 6, accent);
    }
    b.box(0, 0, 25, 20, 19, 6, DARK);
    b.box(-1, 0, 28, 14, 14, 13, accent);
    b.box(6.4, 0, 32, 1.2, 12, 5, GLASS);
    b.box(-20, 0, 30, 14, 12, 16, color);
    b.box(68, 0, 5, 16, 72, 4, accent);
    for (const side of [-1, 1]) b.box(68, side * 36, 5, 18, 3, 11, color);
    b.spoiler(-66, 24, 62, 16, accent);
    for (const side of [-1, 1]) b.box(-68, side * 31, 28, 20, 3, 18, color);
  },
  limo(b, color, accent) {
    const body = SEDAN.body.map(([x, ...rest]): Section => [x * 1.2, ...rest]);
    roadCar(b, color, { ...SEDAN, body, cabin: [-62, -46, 22, 42], wheels: [54, -54, 34, 14, 11] });
    b.onSides(32, [[-76, 18], [72, 18], [72, 21], [-76, 21]], accent);
    b.box(-14, 0, 50, 26, 20, 2, GLASS);
    b.lights(82, -82, 18, 17);
  },
  icecream(b, color, accent) {
    b.wheels(40, -40, 34, 14, 11);
    b.loft([[-66, 31, 9, 52, 28, 57], [26, 31, 9, 52, 28, 57], [48, 30, 9, 34, 27, 40], [62, 27, 9, 24, 23, 29]], (part, i) => (part === 'top' && i === 1 ? GLASS : color));
    b.onSides(31, [[-66, 9], [60, 9], [60, 18], [-66, 18]], accent);
    b.onSides(31, [[-46, 28], [6, 28], [6, 47], [-46, 47]], 0x7a3b5c);
    // Markiza w paski nad okienkiem.
    for (let k = 0; k < 6; k++) for (const side of [-1, 1]) b.box(-42 + k * 9, side * 35, 47, 9, 9, 4, k % 2 ? 0xffffff : 0xe63946);
    // Wielki lód na dachu.
    b.loft([[-34, 1, 60, 66, 1, 68], [-6, 11, 58, 68, 9, 79]], 0xd9974a);
    b.loft([[-6, 11, 58, 70, 8, 80], [4, 15, 57, 72, 10, 84], [14, 10, 60, 70, 6, 79]], 0xfff3d6);
    b.loft([[12, 9, 61, 71, 6, 78], [21, 11, 60, 71, 7, 80], [29, 6, 64, 69, 4, 75]], 0x9be3c1);
    b.lights(62.6, -66.6, 18, 17);
  },
  hotdog(b, color, accent) {
    b.wheels(42, -42, 34, 14, 11);
    // Bułka po bokach, parówka w środku.
    b.loft([[-62, 22, 9, 24, 14, 30], [-48, 32, 8, 30, 20, 38], [44, 32, 8, 30, 20, 38], [60, 22, 9, 24, 14, 30]], accent);
    b.loft([[-80, 7, 30, 38, 6, 44], [-70, 14, 26, 42, 9, 52], [66, 14, 26, 42, 9, 52], [80, 7, 30, 38, 6, 44]], color);
    for (let k = 0; k < 9; k++) b.box(-54 + k * 12, k % 2 ? 5 : -5, 52, 14, 5, 3, 0xffd21f);
    b.box(28, 0, 50, 20, 19, 12, GLASS);
    b.lights(60.6, -62.6, 15, 16);
  },
  tractor(b, color, accent) {
    b.wheels(-34, -34, 40, 28, 17, accent);
    b.wheels(44, 44, 32, 16, 11, accent);
    b.box(2, 0, 18, 100, 20, 10, DARK);
    b.loft([[-2, 17, 24, 42, 14, 48], [52, 15, 24, 40, 12, 45], [60, 12, 26, 36, 10, 41]], color);
    b.face([[60.6, -10, 27], [60.6, 10, 27], [60.6, 9, 38], [60.6, -9, 38]], DARK, [0, 0, 30]);
    b.loft([[-44, 21, 30, 48, 20, 74], [-4, 21, 30, 48, 18, 74]], GLASS);
    b.box(-24, 0, 74, 48, 46, 5, color);
    for (const side of [-1, 1]) b.box(-34, side * 31, 56, 46, 16, 4, color);
    b.box(34, 9, 45, 5, 5, 26, 0x8a92a0);
    b.lights(60.8, -44.6, 8, 40, 6, 5);
  },
  tank(b, color, accent) {
    for (const side of [-1, 1]) {
      const track = ([[-70, 6, 12, 20, 6, 22], [-60, 6, 2, 25, 6, 27], [58, 6, 2, 25, 6, 27], [70, 6, 12, 20, 6, 22]] as const);
      for (let i = 0; i < track.length - 1; i++) {
        const [p, q] = [track[i]!, track[i + 1]!];
        b.box((p[0] + q[0]) / 2, side * 29, Math.max(p[2], q[2]) - 4, q[0] - p[0], 15, 22, TYRE);
      }
      for (let x = -48; x <= 48; x += 24) b.box(x, side * 37, 6, 15, 1.5, 14, 0x596070);
    }
    b.loft([[-64, 24, 14, 30, 22, 34], [40, 24, 14, 32, 22, 36], [66, 22, 14, 20, 20, 23]], color);
    b.loft([[-34, 14, 35, 46, 12, 52], [-22, 21, 35, 48, 16, 56], [10, 21, 35, 48, 16, 56], [22, 13, 35, 44, 10, 49]], shade(color, 1.08));
    b.box(-10, 5, 56, 16, 15, 4, accent);
    b.box(52, 0, 41, 64, 6, 6, shade(color, 0.8));
    b.box(84, 0, 39.5, 9, 9, 9, DARK);
    b.onSides(21, [[-14, 40], [-4, 40], [-4, 48], [-14, 48]], accent);
    b.lights(66.6, -64.6, 16, 16, 6, 5);
  },
  truck(b, color, accent) {
    b.wheels(50, -46, 35, 16, 12);
    b.wheels(-14, -14, 35, 16, 12);
    b.box(0, 0, 12, 144, 40, 8, DARK);
    b.loft([[-78, 33, 20, 70, 32, 73], [22, 33, 20, 70, 32, 73]], 0xe9edf3);
    b.onSides(33, [[-76, 34], [20, 48], [20, 60], [-76, 46]], accent);
    b.onSides(33, [[-76, 26], [20, 40], [20, 45], [-76, 31]], color);
    b.loft([[30, 31, 12, 52, 27, 64], [58, 31, 12, 50, 27, 60], [74, 30, 12, 34, 27, 38]], (part, i) => (part === 'top' && i === 1 ? GLASS : color));
    b.onSides(31, [[38, 36], [58, 36], [58, 52], [38, 54]], GLASS);
    b.box(36, 0, 64, 12, 40, 8, accent);
    for (const side of [-1, 1]) b.box(26, side * 30, 20, 5, 5, 56, 0xb7bec9);
    b.lights(74.8, -78.8, 20, 18);
  },
  dragster(b, color, accent) {
    b.wheels(-44, -44, 40, 24, 22, accent);
    b.wheels(66, 66, 22, 11, 6, accent);
    b.loft([[-64, 12, 12, 30, 9, 36], [-34, 16, 9, 32, 12, 40], [-6, 14, 9, 24, 11, 28], [84, 4, 8, 13, 3, 15]], color);
    b.stripe([[-6, 14, 9, 24, 11, 28], [84, 4, 8, 13, 3, 15]], 0, 5, accent);
    b.box(66, 0, 10, 4, 40, 3, DARK);
    // Silnik na wierzchu i rury.
    b.box(-14, 0, 28, 24, 20, 13, 0x8a92a0);
    b.box(-14, 0, 41, 16, 12, 9, accent);
    for (const side of [-1, 1]) for (let k = 0; k < 3; k++) b.box(-22 + k * 8, side * 14, 30, 4, 11, 5, 0xe8ebf0);
    b.box(-40, 0, 38, 14, 17, 12, GLASS);
    b.spoiler(-68, 34, 66, 26, accent);
  },
  jet(b, color, accent) {
    b.wheels(40, -36, 25, 12, 9);
    b.loft([[-70, 12, 13, 26, 10, 32], [-50, 18, 10, 30, 14, 38], [16, 16, 10, 28, 12, 35], [56, 10, 11, 21, 7, 26], [88, 1.5, 15, 17, 1, 18]], (_part, i) => (i === 3 ? toNumber('#e63946') : color));
    b.loft([[-20, 9, 34, 36, 7, 38], [-6, 10, 34, 38, 6, 50], [14, 9, 33, 36, 5, 46], [34, 5, 27, 30, 3, 32]], GLASS);
    // Skrzydła i stateczniki.
    for (const side of [-1, 1]) {
      const at = (x: number, y: number, z: number): Vec => [x, side * y, z];
      for (const [z, inside] of [[23, 30], [19, 10]] as const) b.face([at(16, 15, z), at(-26, 46, z), at(-46, 46, z), at(-40, 15, z)], z > 20 ? accent : shade(accent, 0.7), [-20, side * 28, z > 20 ? z - inside : z + inside]);
      b.face([at(16, 15, 19), at(-26, 46, 19), at(-26, 46, 23), at(16, 15, 23)], accent, [-30, side * 15, 21]);
      b.face([at(-26, 46, 19), at(-46, 46, 19), at(-46, 46, 23), at(-26, 46, 23)], accent, [-30, 0, 21]);
      b.box(-60, side * 9, 34, 20, 3, 22, accent);
    }
    b.face([[-70.6, -9, 15], [-70.6, 9, 15], [-70.6, 9, 29], [-70.6, -9, 29]], 0xff8c2b, [0, 0, 20]);
    b.face([[-71.2, -5, 18], [-71.2, 5, 18], [-71.2, 5, 26], [-71.2, -5, 26]], 0xffe08a, [0, 0, 20]);
  },
};

const models = new Map<string, CarModel>();

export function carModel(spec: CarSpec): CarModel {
  const key = `${spec.shape}/${spec.color}/${spec.accent}`;
  let model = models.get(key);
  if (!model) {
    const builder = new Builder();
    MODELS[spec.shape](builder, toNumber(spec.color), toNumber(spec.accent));
    model = sortable(builder.faces);
    models.set(key, model);
  }
  return model;
}

/** To, czym można narysować auto: obiekt gry albo zwykłe płótno. */
export type Brush = { fillStyle(color: number, alpha?: number): unknown; fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number): unknown };

export interface Pose {
  /** Kierunek jazdy na mapie, w radianach. */
  angle: number;
  /** Pochylenie: do przodu w górę i na prawy bok w dół. */
  pitch?: number;
  roll?: number;
  scale?: number;
}

type Turn = (v: Vec) => Vec;

function turner({ angle, pitch = 0, roll = 0 }: Pose): Turn {
  const heading = angle + TURN;
  const [ch, sh, cp, sp, cr, sr] = [
    Math.cos(heading), Math.sin(heading), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll),
  ];
  return ([x, y, z]) => {
    const y1 = y * cr + z * sr;
    const z1 = z * cr - y * sr;
    const x2 = x * cp - z1 * sp;
    const z2 = z1 * cp + x * sp;
    return [x2 * ch - y1 * sh, x2 * sh + y1 * ch, z2];
  };
}

const LIGHT: Vec = [-0.42, 0.3, 0.857];

/** Kierunek od auta do patrzącego. */
const VIEWER: Vec = [0, RISE, TILT];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Rysuje auto wokół punktu (0, 0) obiektu, który jest środkiem auta na ziemi. */
export function drawCar(g: Brush, model: CarModel, pose: Pose): void {
  const turn = turner(pose);
  const scale = pose.scale ?? 1;
  const [ax, ay, az] = [turn([1, 0, 0]), turn([0, 1, 0]), turn([0, 0, 1])];
  // Patrzącego i światło obracamy do układu auta, żeby nie obracać każdej ścianki.
  const viewer: Vec = [dot(VIEWER, ax), dot(VIEWER, ay), dot(VIEWER, az)];
  const light: Vec = [dot(LIGHT, ax), dot(LIGHT, ay), dot(LIGHT, az)];

  const draw = (tree: FaceTree | null): void => {
    if (!tree) return;
    const facing = dot(tree.normal, viewer);
    // Najpierw to, co jest za ścianką, potem ona sama, a na końcu to, co przed nią.
    draw(facing > 0 ? tree.behind : tree.front);
    for (const { points, normal, color } of tree.faces) {
      // Ścianki odwrócone od patrzącego są niewidoczne.
      if (dot(normal, viewer) <= 0.001) continue;
      g.fillStyle(shade(color, 0.5 + 0.62 * Math.max(0, dot(normal, light))));
      fan(g, points.map((p) => {
        const [x, y, z] = turn(p);
        return { x: x * scale, y: (y * TILT - z * RISE) * scale };
      }));
    }
    draw(facing > 0 ? tree.front : tree.behind);
  };
  draw(model);
}

/** Cień: obrys auta położony płasko na ziemi. */
export function drawShadow(g: Brush, { angle, scale = 1 }: Pose): void {
  const turn = turner({ angle });
  const outline: Vec[] = [[-72, -30, 0], [-62, -39, 0], [60, -39, 0], [74, -26, 0], [74, 26, 0], [60, 39, 0], [-62, 39, 0], [-72, 30, 0]];
  const points = outline.map((p) => {
    const [x, y] = turn(p);
    return { x: (x + 7) * scale, y: (y * TILT + 2) * scale };
  });
  g.fillStyle(0x000000, 0.3);
  fan(g, points);
}

function fan(g: Brush, points: readonly ScreenPoint[]): void {
  const a = points[0]!;
  for (let i = 1; i < points.length - 1; i++) {
    const [b, c] = [points[i]!, points[i + 1]!];
    g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
  }
}
