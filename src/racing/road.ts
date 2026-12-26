import type * as Phaser from 'phaser';
import { heightAt, RAMP_LENGTH, slopeWidth, VERGE, type Features } from './features';
import { project, shade, TILT, toCss, toNumber, TURN, type ScreenPoint } from './iso';
import { seededRandom } from './random';
import { paint, type Ctx } from './textures';
import type { Track } from './track';

/** Rysuje drogę z pagórkami jako paski w poprzek trasy, od najdalszego do najbliższego. */

interface Shape {
  points: readonly ScreenPoint[];
  color: string;
  /** Kropka zamiast wielokąta: promień w poziomie. */
  dot?: number;
}

interface Strip {
  shapes: Shape[];
  /** Położenie na ekranie w pionie: im większe, tym bliżej patrzącego. */
  depth: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const CHUNK = 1024;
const OVERLAP = 8;
const RESOLUTION = 0.8;
const LIGHT = { x: -0.42, y: 0.3, z: 0.857 };

/** Obraz całej drogi byłby za duży dla telefonu, więc dzielimy go na kwadratowe kafelki. */
export function addRoad(scene: Phaser.Scene, track: Track, features: Features): Phaser.GameObjects.Image[] {
  const prefix = `road-${track.spec.id}-`;
  for (const key of scene.textures.getTextureKeys()) {
    if (key.startsWith('road-') && !key.startsWith(prefix)) scene.textures.remove(key);
  }
  const strips = buildStrips(track, features);
  const left = Math.min(...strips.map((s) => s.left));
  const right = Math.max(...strips.map((s) => s.right));
  const top = Math.min(...strips.map((s) => s.top));
  const bottom = Math.max(...strips.map((s) => s.bottom));

  const images: Phaser.GameObjects.Image[] = [];
  const size = Math.ceil((CHUNK + OVERLAP) * RESOLUTION);
  for (let x = left; x < right; x += CHUNK) {
    for (let y = top; y < bottom; y += CHUNK) {
      const here = strips.filter((s) => s.right > x - 4 && s.left < x + CHUNK + OVERLAP && s.bottom > y - 4 && s.top < y + CHUNK + OVERLAP);
      if (here.length === 0) continue;
      const key = paint(scene, `${prefix}${Math.round(x)}-${Math.round(y)}`, size, size, (ctx) => {
        ctx.scale(RESOLUTION, RESOLUTION);
        ctx.translate(-x, -y);
        ctx.lineWidth = 0.9;
        for (const strip of here) for (const s of strip.shapes) drawShape(ctx, s);
      });
      images.push(scene.add.image(x, y, key).setOrigin(0).setScale(1 / RESOLUTION));
    }
  }
  return images;
}

function drawShape(ctx: Ctx, { points, color, dot }: Shape): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  if (dot) ctx.ellipse(points[0]!.x, points[0]!.y, dot, dot * TILT, 0, 0, Math.PI * 2);
  else for (const p of points) ctx.lineTo(p.x, p.y);
  ctx.fill();
  if (dot) return;
  // Cienka obwódka w tym samym kolorze zasłania szpary między wielokątami.
  ctx.closePath();
  ctx.strokeStyle = color;
  ctx.stroke();
}

function buildStrips(track: Track, features: Features): Strip[] {
  const { theme, surface, half, seed } = track.spec;
  const { length, points } = track;
  const count = points.length;
  const step = length / count;
  const random = seededRandom(seed);
  const road = toNumber(surface.road);
  const ground = toNumber(theme.ground);
  const edge = half + VERGE;

  const slopes: Strip[] = [];
  const roads: Strip[] = [];

  const near = (d: number, places: readonly number[], reach: number) => places.some((p) => Math.abs(d - p) < reach);
  /** Czy to miejsce leży na drugiej drodze skrzyżowania. Tam nie ma krawężnika. */
  const onOtherRoad = (d: number, offset: number) => {
    if (!near(d, features.crossings, half * 2.5 + 120)) return false;
    const p = track.at(d, offset);
    return features.crossings.some((other) => {
      if (Math.abs(other - d) < half * 2.5 + 120) return false;
      const place = track.locate(p.x, p.y, other);
      return Math.abs(place.offset) < half - 2 && Math.abs(place.distance - other) < 290;
    });
  };

  for (let i = 0; i < count; i++) {
    const d = i * step;
    const next = d + step;
    const spot = (at: number, offset: number) => {
      const p = track.at(at, offset);
      return { x: p.x, y: p.y, z: heightAt(track, features, at, offset) };
    };
    const polygon = (corners: Corner[], color: number, contrast: number): Shape => ({
      points: corners.map((c) => project(c.x, c.y, c.z)),
      color: toCss(shade(color, lightOn(corners, contrast))),
    });
    const quad = (from: number, to: number, color: number) => polygon([spot(d, from), spot(next, from), spot(next, to), spot(d, to)], color, 1.5);

    const middle = track.at(d + step / 2);
    const depth = project(middle.x, middle.y).y;

    // Skarpy po bokach i ciemniejszy brzeg trawy.
    const banks: Shape[] = [];
    for (const side of [-1, 1]) {
      const [here, there] = [spot(d, side * edge), spot(next, side * edge)];
      const foot = (at: number, height: number) => spot(at, side * (edge + slopeWidth(height)));
      const isHigh = Math.max(Math.abs(here.z), Math.abs(there.z)) > 4;
      banks.push(polygon([here, there, foot(next, there.z), foot(d, here.z)], isHigh ? shade(ground, 0.97) : toNumber(theme.groundSpot), 0.75));
    }
    slopes.push(strip(banks, depth));

    const shapes: Shape[] = [];
    const jump = features.jumps.find((j) => j.power > 0.4 && d > j.distance - RAMP_LENGTH - step && d <= j.distance);
    const ditch = features.ditches.some((x) => next > x.from && d < x.to);
    const bank = features.banks.find((b) => d > b.from && d < b.to);
    const crossing = near(d, features.crossings, half + 20);

    // Krawężnik albo pobocze.
    for (const side of [-1, 1]) {
      if (onOtherRoad(d, side * (half + 9))) continue;
      const width = surface.paved ? VERGE : 9 + random() * 9;
      const color = surface.paved ? (Math.floor(d / 60) % 2 ? 0xe63946 : 0xffffff) : toNumber(surface.edge);
      shapes.push(quad(side * half, side * (half + width), color));
    }

    const isStart = i < 3;
    const cells = jump || isStart ? 12 : bank ? 10 : 6;
    for (let k = 0; k < cells; k++) {
      const from = -half + (k * half * 2) / cells;
      const to = from + (half * 2) / cells;
      const center = (from + to) / 2;
      let color = road;
      if (isStart) color = (i + k) % 2 ? 0xffffff : 0x17181c;
      else if (jump) {
        // Ukośne pasy pokazują, w którą stronę się skacze. Pionowa ściana za krawędzią jest ciemna.
        const isCliff = next > jump.distance;
        color = isCliff ? 0x7a3d14 : Math.floor((d - Math.abs(center) * 0.7 + 4000) / 46) % 2 ? 0xf28c28 : 0xffe2a8;
      } else if (ditch) color = 0x5a3f2e;
      else if (bank && center * bank.outer > half * 0.2) {
        const rib = Math.floor(d / 20) % 4 === 0;
        color = mix(road, 0xffb45a, 0.3 + 0.25 * ((center * bank.outer) / half));
        if (rib) color = shade(color, 0.86);
      }
      shapes.push(quad(from, to, color));
    }

    if (!jump && !ditch && !isStart) {
      // Koleiny i kamyki, a na asfalcie linia na środku.
      if (!surface.paved && !crossing) {
        for (const lane of [-0.5, 0.5]) shapes.push(quad(lane * half - 34, lane * half - 12, mix(road, toNumber(surface.rut), 0.22)), quad(lane * half + 12, lane * half + 34, mix(road, toNumber(surface.rut), 0.22)));
      }
      for (let k = surface.paved ? 1 : 3; k > 0; k--) {
        const offset = (random() * 2 - 1) * (half - 8);
        const p = spot(d, offset);
        shapes.push({ points: [project(p.x, p.y, p.z)], color: surface.specks[random() < 0.5 ? 0 : 1], dot: 2.5 + random() * (surface.paved ? 3 : 6) });
      }
      if (surface.paved && !crossing && Math.floor(d / 20) % 6 < 3) shapes.push(quad(-5, 5, 0xf5f5f5));
    }
    roads.push(strip(shapes, depth));
  }
  const far = (a: Strip, b: Strip) => a.depth - b.depth;
  return [...slopes.sort(far), ...roads.sort(far)];
}

function strip(shapes: Shape[], depth: number): Strip {
  const xs = shapes.flatMap((s) => s.points.map((p) => p.x));
  const ys = shapes.flatMap((s) => s.points.map((p) => p.y));
  return { shapes, depth, left: Math.min(...xs) - 9, right: Math.max(...xs) + 9, top: Math.min(...ys) - 9, bottom: Math.max(...ys) + 9 };
}

/** Jak mocno oświetlona jest ścianka: płaska ma 1, a zwrócona do światła więcej. */
function lightOn(corners: readonly { x: number; y: number; z: number }[], contrast: number): number {
  const [a, b, , c] = corners as [Corner, Corner, Corner, Corner];
  const turn = ({ x, y }: { x: number; y: number }) => ({
    x: x * Math.cos(TURN) - y * Math.sin(TURN),
    y: x * Math.sin(TURN) + y * Math.cos(TURN),
  });
  const u = { ...turn({ x: b.x - a.x, y: b.y - a.y }), z: b.z - a.z };
  const v = { ...turn({ x: c.x - a.x, y: c.y - a.y }), z: c.z - a.z };
  let n = { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x };
  const size = Math.hypot(n.x, n.y, n.z) || 1;
  if (n.z < 0) n = { x: -n.x, y: -n.y, z: -n.z };
  const light = (n.x * LIGHT.x + n.y * LIGHT.y + n.z * LIGHT.z) / size;
  return Math.max(0.5, Math.min(1.45, 1 + (light - LIGHT.z) * contrast));
}

interface Corner {
  x: number;
  y: number;
  z: number;
}

function mix(a: number, b: number, share: number): number {
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - share) + ((b >> shift) & 255) * share);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
