import * as Phaser from 'phaser';
import type { CarSpec } from './cars';
import type { Bank, Features } from './features';
import type { Point, Track } from './track';
import { seededRandom } from './random';
import type { Theme } from './themes';

/** Cała grafika wyścigów jest rysowana kodem, bez plików z obrazkami. */

type Ctx = CanvasRenderingContext2D;

export const CAR_TEXTURE_LENGTH = 290;

function paint(scene: Phaser.Scene, key: string, width: number, height: number, draw: (ctx: Ctx) => void): string {
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, width, height)!;
    draw(texture.getContext());
    texture.refresh();
  }
  return key;
}

function box(ctx: Ctx, color: string, x: number, y: number, w: number, h: number, radius: number | number[] = 0): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

function shape(ctx: Ctx, color: string, points: [number, number][]): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
  ctx.fill();
}

function disc(ctx: Ctx, color: string | CanvasGradient, x: number, y: number, radius: number): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/** Samochód widziany z góry, przodem do góry obrazka. */
export function carTexture(scene: Phaser.Scene, spec: CarSpec): string {
  return paint(scene, `car-${spec.id}`, 220, 320, (ctx) => {
    ctx.translate(110, 160);
    if (spec.shape === 'formula') drawFormula(ctx, spec);
    else drawRoadCar(ctx, spec);
  });
}

function drawRoadCar(ctx: Ctx, { id, shape: kind, color, accent }: CarSpec): void {
  const big = kind === 'monster';
  const wheel = big ? { w: 46, h: 88, x: 98 } : kind === 'offroad' ? { w: 28, h: 66, x: 80 } : { w: 20, h: 56, x: 74 };
  for (const side of [-1, 1]) {
    for (const y of [-82, 84]) {
      const x = side * wheel.x - (side > 0 ? wheel.w : 0);
      box(ctx, '#17181c', x, y - wheel.h / 2, wheel.w, wheel.h, 9);
      if (big || kind === 'offroad') {
        for (let k = -3; k <= 3; k++) box(ctx, '#3a3d45', x + 3, y + k * (wheel.h / 7.5) - 2, wheel.w - 6, 4, 2);
      }
    }
  }

  const half = big ? 58 : 70;
  const nose = kind === 'sport' ? [62, 62, 30, 30] : kind === 'sedan' ? [40, 40, 32, 32] : [22, 22, 18, 18];
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 8;
  box(ctx, color, -half, -145, half * 2, 290, nose);
  ctx.restore();

  // Światłocień: jaśniej z lewej, ciemniej z prawej.
  const light = ctx.createLinearGradient(-half, 0, half, 0);
  light.addColorStop(0, 'rgba(255,255,255,0.35)');
  light.addColorStop(0.3, 'rgba(255,255,255,0)');
  light.addColorStop(0.75, 'rgba(0,0,0,0)');
  light.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.roundRect(-half, -145, half * 2, 290, nose);
  ctx.fill();

  if (kind === 'sport') {
    box(ctx, accent, -20, -143, 14, 286);
    box(ctx, accent, 6, -143, 14, 286);
    box(ctx, '#22242b', -72, 122, 144, 18, 6);
  }
  if (id === 'policja') {
    box(ctx, accent, -half, -60, 16, 150);
    box(ctx, accent, half - 16, -60, 16, 150);
    box(ctx, accent, -half + 14, -128, half * 2 - 28, 46, [26, 26, 6, 6]);
  }
  if (big) {
    // Płomienie na masce.
    shape(ctx, accent, [[-50, -60], [-50, -135], [-30, -100], [-16, -138], [0, -98], [16, -138], [30, -100], [50, -135], [50, -60]]);
  }

  // Szyby i dach.
  const glass = '#243447';
  const w = half - 12;
  shape(ctx, glass, [[-w, -58], [w, -58], [w - 14, -18], [-w + 14, -18]]);
  shape(ctx, glass, [[-w + 14, 62], [w - 14, 62], [w - 2, 94], [-w + 2, 94]]);
  shape(ctx, 'rgba(255,255,255,0.3)', [[-w + 12, -54], [-w + 34, -54], [-w + 26, -22], [-w + 18, -22]]);
  box(ctx, glass, -half + 4, -14, 9, 74, 4);
  box(ctx, glass, half - 13, -14, 9, 74, 4);
  box(ctx, 'rgba(255,255,255,0.14)', -w + 12, -14, w * 2 - 24, 72, 12);

  if (id === 'taxi') {
    for (let k = 0; k < 8; k++) {
      box(ctx, k % 2 ? '#ffffff' : accent, -half, -14 + k * 11, 10, 11);
      box(ctx, k % 2 ? accent : '#ffffff', half - 10, -14 + k * 11, 10, 11);
    }
    box(ctx, accent, -34, 6, 68, 30, 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px "Baloo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TAXI', 0, 30);
  }
  if (id === 'policja') {
    box(ctx, '#22242b', -42, 6, 84, 24, 8);
    box(ctx, '#ff3b3b', -39, 9, 34, 18, 6);
    box(ctx, '#2f7bff', 5, 9, 34, 18, 6);
  }
  if (kind === 'offroad') {
    // Bagażnik dachowy i koło zapasowe.
    for (const y of [0, 18, 36, 52]) box(ctx, accent, -42, y, 84, 6, 3);
    disc(ctx, '#17181c', 0, 122, 27);
    disc(ctx, accent, 0, 122, 11);
  }

  for (const side of [-1, 1]) {
    box(ctx, '#fff6c9', side * (half - 24) - 13, -140, 26, 14, 7);
    box(ctx, '#ff4242', side * (half - 22) - 13, 132, 26, 10, 4);
  }
}

function drawFormula(ctx: Ctx, { color, accent }: CarSpec): void {
  for (const side of [-1, 1]) {
    for (const [y, w, h] of [[-88, 34, 62], [92, 42, 72]] as const) {
      box(ctx, '#17181c', side * 78 - w / 2, y - h / 2, w, h, 9);
      box(ctx, accent, side * 78 - w / 2 + 6, y - 3, w - 12, 6, 3);
      box(ctx, '#3a3d45', Math.min(0, side * 60), y - 4, 60, 8);
    }
  }
  box(ctx, accent, -78, -146, 156, 24, 8);
  box(ctx, accent, -74, 122, 148, 24, 8);
  shape(ctx, color, [[-13, -140], [13, -140], [27, -40], [56, -10], [56, 60], [30, 128], [-30, 128], [-56, 60], [-56, -10], [-27, -40]]);
  shape(ctx, 'rgba(255,255,255,0.3)', [[-10, -132], [-2, -132], [-8, -40], [-20, -40]]);
  box(ctx, accent, -4, 40, 8, 84);
  ctx.fillStyle = '#17181c';
  ctx.beginPath();
  ctx.ellipse(0, 2, 24, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  disc(ctx, '#ffffff', 0, 6, 17);
  box(ctx, '#e63946', -14, -6, 28, 8, 4);
}

export function itemTextures(scene: Phaser.Scene): void {
  paint(scene, 'item-cone', 80, 80, (ctx) => {
    box(ctx, '#c8501a', 6, 60, 68, 14, 6);
    shape(ctx, '#ff7a29', [[34, 6], [46, 6], [62, 64], [18, 64]]);
    shape(ctx, '#ffffff', [[30, 22], [50, 22], [54, 38], [26, 38]]);
  });
  paint(scene, 'item-tires', 110, 110, (ctx) => {
    for (const [x, y] of [[36, 36], [74, 36], [55, 70]] as const) {
      disc(ctx, '#17181c', x, y, 31);
      disc(ctx, '#e63946', x, y, 23);
      disc(ctx, '#17181c', x, y, 19);
      disc(ctx, '#4a4d57', x, y, 10);
    }
  });
  paint(scene, 'item-rock', 110, 100, (ctx) => {
    shape(ctx, '#6d6a72', [[14, 62], [24, 24], [54, 8], [88, 20], [102, 58], [84, 90], [32, 92]]);
    shape(ctx, '#9b98a3', [[22, 56], [30, 28], [55, 14], [78, 24], [66, 48], [38, 60]]);
    shape(ctx, '#c3c0ca', [[34, 34], [54, 19], [66, 26], [50, 40]]);
  });
  paint(scene, 'item-hole', 130, 120, (ctx) => {
    const blob: [number, number][] = [[12, 60], [26, 26], [62, 12], [100, 22], [120, 58], [104, 96], [64, 110], [28, 98]];
    shape(ctx, '#2b2622', blob);
    ctx.translate(65, 64);
    ctx.scale(0.76, 0.74);
    ctx.translate(-65, -58);
    shape(ctx, '#120f0d', blob);
  });
  paint(scene, 'item-oil', 150, 140, (ctx) => {
    for (const [x, y, r] of [[70, 72, 50], [105, 60, 32], [42, 50, 30], [96, 100, 28], [40, 96, 20]] as const) disc(ctx, '#14121c', x, y, r);
    ctx.lineWidth = 7;
    for (const [color, r] of [['#7b5cff', 34], ['#2fc4d6', 25], ['#e85fb0', 16]] as const) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.arc(72, 72, r, 3.4, 5.4);
      ctx.stroke();
    }
  });
  paint(scene, 'item-fuel', 110, 120, (ctx) => {
    disc(ctx, 'rgba(255,255,255,0.35)', 55, 60, 54);
    box(ctx, '#2b2b2b', 58, 12, 28, 18, 5);
    box(ctx, '#d62839', 24, 26, 62, 76, 12);
    box(ctx, '#ff5a67', 30, 32, 14, 64, 6);
    // Kropla paliwa.
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(60, 42);
    ctx.quadraticCurveTo(82, 72, 60, 84);
    ctx.quadraticCurveTo(38, 72, 60, 42);
    ctx.fill();
  });
  paint(scene, 'item-repair', 110, 120, (ctx) => {
    disc(ctx, 'rgba(255,255,255,0.35)', 55, 60, 54);
    disc(ctx, '#2a9d5c', 55, 60, 42);
    ctx.translate(55, 60);
    ctx.rotate(Math.PI / 4);
    box(ctx, '#ffffff', -7, -20, 14, 50, 6);
    disc(ctx, '#ffffff', 0, -20, 17);
    box(ctx, '#2a9d5c', -6, -42, 12, 24);
  });
  paint(scene, 'item-coin', 90, 90, (ctx) => {
    disc(ctx, '#c98a00', 45, 45, 38);
    disc(ctx, '#ffc933', 45, 43, 36);
    disc(ctx, '#e8a90c', 45, 43, 27);
    disc(ctx, '#ffd95e', 45, 43, 24);
    star(ctx, '#fff6cf', 45, 44, 17, 7.5, 5);
  });
  const crown = (key: string, [dark, middle, bright, fruit]: [string, string, string, string]) => paint(scene, key, 180, 180, (ctx) => {
    for (const [color, r, d] of [[dark, 40, 46], [middle, 36, 36], [bright, 26, 24]] as const) {
      for (let k = 0; k < 7; k++) disc(ctx, color, 90 + Math.cos(k * 0.9) * d - (46 - d) / 3, 90 + Math.sin(k * 0.9) * d - (46 - d) / 3, r);
    }
    for (const [x, y] of [[62, 70], [104, 58], [96, 104], [58, 112]] as const) disc(ctx, fruit, x, y, 7);
  });
  crown('item-tree', ['#2f7d32', '#3f9a3f', '#5cb850', '#e63946']);
  crown('item-autumn', ['#a8431a', '#d2601a', '#f0922b', '#ffd166']);
  paint(scene, 'item-palm', 180, 180, (ctx) => {
    ctx.translate(90, 90);
    for (let k = 0; k < 8; k++) {
      ctx.rotate(Math.PI / 4);
      shape(ctx, k % 2 ? '#2f9a4f' : '#3fb562', [[0, -7], [30, -20], [62, -15], [86, 4], [58, 13], [28, 14], [0, 7]]);
      box(ctx, '#26803f', 4, -2, 66, 3, 1);
    }
    for (const [x, y] of [[-8, -4], [8, -4], [0, 9]] as const) disc(ctx, '#7a4a22', x, y, 9);
  });
  paint(scene, 'item-hay', 180, 180, (ctx) => {
    disc(ctx, 'rgba(0,0,0,0.22)', 98, 98, 70);
    for (const [color, r] of [['#c98f2a', 70], ['#e8b84a', 63], ['#cf9a34', 46], ['#e8b84a', 40], ['#cf9a34', 24], ['#f3cd6b', 18]] as const) disc(ctx, color, 90, 90, r);
  });
  paint(scene, 'item-crater', 180, 180, (ctx) => {
    disc(ctx, '#c9cdd9', 90, 90, 74);
    disc(ctx, '#6f7486', 90, 90, 60);
    disc(ctx, '#83889b', 98, 98, 50);
    disc(ctx, '#c9cdd9', 40, 36, 14);
    disc(ctx, '#6f7486', 42, 38, 9);
  });
  paint(scene, 'item-lava', 180, 180, (ctx) => {
    star(ctx, '#2b2022', 90, 90, 84, 66, 9);
    star(ctx, '#4d3a3a', 90, 90, 62, 50, 9);
    disc(ctx, '#e8590c', 90, 90, 36);
    disc(ctx, '#ffb347', 90, 90, 26);
    disc(ctx, '#ffe08a', 84, 84, 13);
  });
  paint(scene, 'item-house', 180, 180, (ctx) => {
    box(ctx, 'rgba(0,0,0,0.3)', 30, 32, 138, 138, 10);
    box(ctx, '#8a94a8', 18, 18, 140, 140, 10);
    box(ctx, '#6c7689', 30, 30, 116, 116, 6);
    for (const [x, y] of [[42, 42], [92, 42], [42, 92]] as const) box(ctx, '#ffd98a', x, y, 38, 38, 5);
    box(ctx, '#d9dee8', 96, 96, 34, 34, 5);
    disc(ctx, '#6c7689', 113, 113, 11);
  });
  paint(scene, 'item-pine', 180, 180, (ctx) => {
    for (const [color, r] of [['#1d5b4a', 84], ['#2a7a62', 64], ['#cfe6f2', 48], ['#ffffff', 24]] as const) star(ctx, color, 90, 90, r, r * 0.68, 11);
  });
  paint(scene, 'item-cactus', 160, 180, (ctx) => {
    ctx.strokeStyle = '#2f8f4e';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const line = (color: string, width: number, points: [number, number][]) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      points.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.stroke();
    };
    disc(ctx, 'rgba(0,0,0,0.15)', 84, 158, 20);
    line('#2f8f4e', 26, [[80, 96], [36, 96], [36, 62]]);
    line('#2f8f4e', 26, [[80, 116], [124, 116], [124, 76]]);
    line('#38a65b', 40, [[80, 36], [80, 156]]);
    line('#7fd694', 5, [[72, 40], [72, 150]]);
    disc(ctx, '#ff6fb5', 80, 18, 11);
  });
  paint(scene, 'puff', 64, 64, (ctx) => {
    const soft = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    soft.addColorStop(0, 'rgba(255,255,255,0.9)');
    soft.addColorStop(1, 'rgba(255,255,255,0)');
    disc(ctx, soft, 32, 32, 32);
  });
}

function star(ctx: Ctx, color: string, x: number, y: number, outer: number, inner: number, spikes: number): void {
  const points: [number, number][] = [];
  for (let k = 0; k < spikes * 2; k++) {
    const angle = (k / spikes) * Math.PI - Math.PI / 2;
    const r = k % 2 ? inner : outer;
    points.push([x + Math.cos(angle) * r, y + Math.sin(angle) * r]);
  }
  shape(ctx, color, points);
}

export function groundTexture(scene: Phaser.Scene, theme: Theme): string {
  return paint(scene, `ground-${theme.ground}`, 256, 256, (ctx) => {
    ctx.fillStyle = theme.ground;
    ctx.fillRect(0, 0, 256, 256);
    for (const [x, y, r] of [[60, 60, 26], [180, 50, 14], [130, 150, 34], [50, 200, 18], [210, 190, 22]] as const) {
      disc(ctx, theme.groundSpot, x, y, r);
    }
  });
}

const CHUNK = 1024;
const OVERLAP = 8;
const RESOLUTION = 0.75;

/** Rysuje drogę na kwadratowych kafelkach. Jeden obraz całego toru byłby za duży dla telefonu. */
export function addRoad(scene: Phaser.Scene, track: Track, features: Features): Phaser.GameObjects.Image[] {
  const prefix = `road-${track.spec.id}-`;
  for (const key of scene.textures.getTextureKeys()) {
    if (key.startsWith('road-') && !key.startsWith(prefix)) scene.textures.remove(key);
  }

  const path = new Path2D();
  for (const p of track.points) path.lineTo(p.x, p.y);
  path.closePath();

  const { minX, minY, maxX, maxY } = track.bounds;
  const margin = track.spec.half + 60;
  const images: Phaser.GameObjects.Image[] = [];
  for (let x = minX - margin; x < maxX + margin; x += CHUNK) {
    for (let y = minY - margin; y < maxY + margin; y += CHUNK) {
      const hasRoad = track.points.some(
        (p) => p.x > x - margin && p.x < x + CHUNK + margin && p.y > y - margin && p.y < y + CHUNK + margin,
      );
      if (!hasRoad) continue;
      const size = Math.ceil((CHUNK + OVERLAP) * RESOLUTION);
      const key = paint(scene, `${prefix}${Math.round(x)}-${Math.round(y)}`, size, size, (ctx) => {
        ctx.scale(RESOLUTION, RESOLUTION);
        ctx.translate(-x, -y);
        drawRoad(ctx, track, path, features, { x, y });
      });
      images.push(scene.add.image(x, y, key).setOrigin(0).setScale(1 / RESOLUTION));
    }
  }
  return images;
}

function drawRoad(ctx: Ctx, track: Track, path: Path2D, { jumps, ditches, banks }: Features, chunk: Point): void {
  const { theme, surface, half } = track.spec;
  const stroke = (color: string, width: number, dash: number[] = []) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.stroke(path);
  };
  ctx.lineJoin = 'round';
  const width = half * 2;
  stroke(theme.groundSpot, width + 76);
  if (surface.paved) {
    stroke('#ffffff', width + 36);
    stroke('#e63946', width + 36, [60, 60]);
  } else {
    // Nierówne pobocze: ciemniejszy brzeg z grudkami.
    stroke(surface.edge, width + 20);
    ctx.lineCap = 'round';
    stroke(surface.edge, width + 38, [14, 58]);
    ctx.lineCap = 'butt';
  }
  stroke(surface.road, width);
  if (surface.paved) stroke('rgba(255,255,255,0.05)', half);
  ctx.setLineDash([]);
  drawSpecks(ctx, track, chunk);
  for (const bank of banks) drawBank(ctx, track, bank);
  if (surface.paved) stroke('#f5f5f5', 10, [70, 60]);
  ctx.setLineDash([]);

  // Linia startu i mety w szachownicę.
  onTrack(ctx, track, 0, () => {
    const cell = (half * 2) / 10;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 10; col++) {
        ctx.fillStyle = (row + col) % 2 ? '#ffffff' : '#17181c';
        ctx.fillRect((row - 1.5) * cell, -half + col * cell, cell, cell);
      }
    }
  });

  for (const { from, to } of ditches) {
    onTrack(ctx, track, from, () => {
      const depth = ctx.createLinearGradient(0, 0, to - from, 0);
      depth.addColorStop(0, '#1a1210');
      depth.addColorStop(0.75, '#4a3328');
      depth.addColorStop(1, '#7a5a44');
      ctx.fillStyle = depth;
      ctx.fillRect(0, -half, to - from, half * 2);
    });
  }

  for (const { distance, power } of jumps) {
    // Hopka jest krótsza niż duża skocznia.
    const size = power > 0.4 ? 190 : 110;
    onTrack(ctx, track, distance, () => {
      const ramp = ctx.createLinearGradient(-size, 0, 0, 0);
      ramp.addColorStop(0, 'rgba(255,190,90,0)');
      ramp.addColorStop(1, 'rgba(255,214,140,0.95)');
      ctx.fillStyle = ramp;
      ctx.fillRect(-size, -half, size, half * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, -half, 26, half * 2);
      if (size < 190) return;
      ctx.strokeStyle = '#e8590c';
      ctx.lineWidth = 16;
      for (const y of [-half * 0.63, 0, half * 0.63]) {
        ctx.beginPath();
        ctx.moveTo(-90, y - 34);
        ctx.lineTo(-50, y);
        ctx.lineTo(-90, y + 34);
        ctx.stroke();
      }
    });
  }
}

/** Kamyki, grudki i koleiny. Rysujemy tylko te, które są na tym kafelku. */
function drawSpecks(ctx: Ctx, track: Track, chunk: Point): void {
  const { surface, half, seed } = track.spec;
  const random = seededRandom(seed);
  const visible = ({ x, y }: Point) => x > chunk.x - 80 && x < chunk.x + CHUNK + 80 && y > chunk.y - 80 && y < chunk.y + CHUNK + 80;
  for (let d = 0; d < track.length; d += surface.paved ? 45 : 13) {
    const offset = (random() * 2 - 1) * (half - 8);
    const size = 2.5 + random() * (surface.paved ? 3 : 7);
    const color = surface.specks[random() < 0.5 ? 0 : 1];
    const p = track.at(d, offset);
    if (visible(p)) disc(ctx, color, p.x, p.y, size);
  }
  if (surface.paved) return;
  ctx.strokeStyle = surface.rut;
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 26;
  for (const lane of [-0.62, -0.38, 0.38, 0.62]) {
    ctx.beginPath();
    let drawing = false;
    for (let d = 0; d <= track.length; d += 20) {
      const p = track.at(d, lane * half);
      if (!visible(p)) drawing = false;
      else if (drawing) ctx.lineTo(p.x, p.y);
      else {
        ctx.moveTo(p.x, p.y);
        drawing = true;
      }
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Pochylony zakręt: im wyżej, tym jaśniej, z poprzecznymi żebrami jak na rampie. */
function drawBank(ctx: Ctx, track: Track, { from, to, outer }: Bank): void {
  const { half } = track.spec;
  for (const [offset, width, alpha] of [[0.23, 0.46, 0.1], [0.54, 0.35, 0.24], [0.86, 0.29, 0.45]] as const) {
    ctx.beginPath();
    for (let d = from; d <= to; d += 20) {
      const p = track.at(d, outer * offset * half);
      ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = `rgba(255,196,110,${alpha})`;
    ctx.lineWidth = width * half;
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 6;
  for (let d = from; d <= to; d += 80) {
    const low = track.at(d, outer * half * 0.26);
    const high = track.at(d, outer * half);
    ctx.beginPath();
    ctx.moveTo(low.x, low.y);
    ctx.lineTo(high.x, high.y);
    ctx.stroke();
  }
}

function onTrack(ctx: Ctx, track: Track, distance: number, draw: () => void): void {
  const { x, y } = track.at(distance);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(track.angleAt(distance));
  draw();
  ctx.restore();
}
