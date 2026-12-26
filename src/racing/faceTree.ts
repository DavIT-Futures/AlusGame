import type { Face, Vec } from './carModel';

/**
 * Ścianki ułożone w drzewo: każda dzieli resztę na to, co przed nią, i to, co za nią.
 * Dzięki temu z każdej strony wiadomo, co zasłania co, i nic nie przeskakuje, gdy auto się obraca.
 */
export interface FaceTree {
  normal: Vec;
  /** Ścianki leżące w tej samej płaszczyźnie, w kolejności rysowania. */
  faces: Face[];
  front: FaceTree | null;
  behind: FaceTree | null;
}

const FLAT = 0.05;

export function sortable(faces: readonly Face[]): FaceTree {
  return build(faces.flatMap(flatten))!;
}

/** Czworokąt wygięty w przestrzeni dzielimy na trójkąty, bo tylko płaską ściankę da się przeciąć. */
function flatten(face: Face): Face[] {
  const { points } = face;
  if (points.every((p) => Math.abs(side(face, p)) < FLAT)) return [face];
  return points.slice(2).map((p, i) => ({ ...face, points: [points[0]!, points[i + 1]!, p] }));
}

/** Odległość punktu od płaszczyzny ścianki: dodatnia z przodu, ujemna z tyłu. */
function side(face: Face, p: Vec): number {
  const [n, a] = [plane(face), face.points[0]!];
  return (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1] + (p[2] - a[2]) * n[2];
}

const planes = new WeakMap<Face, Vec>();
function plane(face: Face): Vec {
  let result = planes.get(face);
  if (result) return result;
  const [a, b, c] = face.points as [Vec, Vec, Vec];
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
  const size = Math.hypot(...n);
  const outward = n[0] * face.normal[0] + n[1] * face.normal[1] + n[2] * face.normal[2] < 0 ? -1 : 1;
  result = size < 0.001 ? face.normal : [(n[0] / size) * outward, (n[1] / size) * outward, (n[2] / size) * outward];
  planes.set(face, result);
  return result;
}

function build(faces: readonly Face[]): FaceTree | null {
  if (faces.length === 0) return null;
  // Szukamy ścianki, która przecina jak najmniej innych i dzieli je mniej więcej po równo.
  let best = faces[0]!;
  let lowest = Infinity;
  for (const candidate of faces) {
    let cuts = 0;
    let balance = 0;
    for (const face of faces) {
      const distances = face.points.map((p) => side(candidate, p));
      const isFront = distances.some((d) => d > FLAT);
      const isBehind = distances.some((d) => d < -FLAT);
      if (isFront && isBehind) cuts++;
      else balance += isFront ? 1 : isBehind ? -1 : 0;
    }
    const cost = cuts * 8 + Math.abs(balance);
    if (cost < lowest) {
      lowest = cost;
      best = candidate;
    }
  }

  const same: Face[] = [];
  const front: Face[] = [];
  const behind: Face[] = [];
  for (const face of faces) {
    const distances = face.points.map((p) => side(best, p));
    const isFront = distances.some((d) => d > FLAT);
    const isBehind = distances.some((d) => d < -FLAT);
    if (isFront && isBehind) {
      front.push(cut(face, distances, 1));
      behind.push(cut(face, distances, -1));
    } else (isFront ? front : isBehind ? behind : same).push(face);
  }
  return { normal: plane(best), faces: same, front: build(front), behind: build(behind) };
}

/** Część ścianki leżąca po jednej stronie płaszczyzny. */
function cut(face: Face, distances: readonly number[], keep: 1 | -1): Face {
  const points: Vec[] = [];
  face.points.forEach((p, i) => {
    const next = (i + 1) % face.points.length;
    const [q, a, b] = [face.points[next]!, distances[i]! * keep, distances[next]! * keep];
    if (a >= 0) points.push(p);
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) {
      const t = a / (a - b);
      points.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]);
    }
  });
  const part = { ...face, points };
  planes.set(part, plane(face));
  return part;
}
