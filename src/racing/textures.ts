import * as Phaser from 'phaser';
import type { Theme } from './themes';

/** Przedmioty, ozdoby i podłoże. Cała grafika jest rysowana kodem, bez plików z obrazkami. */

export type Ctx = CanvasRenderingContext2D;

export function paint(scene: Phaser.Scene, key: string, width: number, height: number, draw: (ctx: Ctx) => void): string {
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

function oval(ctx: Ctx, color: string, x: number, y: number, rx: number, ry: number): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function itemTextures(scene: Phaser.Scene): void {
  paint(scene, 'item-cone', 80, 80, (ctx) => {
    box(ctx, '#c8501a', 6, 60, 68, 14, 6);
    shape(ctx, '#ff7a29', [[34, 6], [46, 6], [62, 64], [18, 64]]);
    shape(ctx, '#ffffff', [[30, 22], [50, 22], [54, 38], [26, 38]]);
  });
  paint(scene, 'item-tires', 120, 120, (ctx) => {
    oval(ctx, 'rgba(0,0,0,0.25)', 64, 98, 54, 20);
    [0, 1, 2].forEach((k) => {
      const y = 88 - k * 24;
      ctx.fillStyle = k === 1 ? '#e63946' : '#24262d';
      ctx.fillRect(14, y - 22, 92, 22);
      oval(ctx, k === 1 ? '#e63946' : '#24262d', 60, y, 46, 18);
      oval(ctx, k === 1 ? '#ff6b75' : '#3a3d47', 60, y - 22, 46, 18);
    });
    oval(ctx, '#121318', 60, 18, 24, 9);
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
    // Klucz płaski z dwoma otwartymi końcami.
    box(ctx, '#ffffff', -6, -22, 12, 44, 3);
    for (const end of [-1, 1]) {
      disc(ctx, '#ffffff', 0, end * 23, 14);
      box(ctx, '#2a9d5c', -5, end * 31 - 11, 10, 22);
    }
  });
  paint(scene, 'item-heat', 110, 120, (ctx) => {
    disc(ctx, 'rgba(255,255,255,0.35)', 55, 60, 54);
    disc(ctx, '#2456c9', 55, 60, 42);
    box(ctx, '#ffffff', 45, 26, 20, 52, 10);
    disc(ctx, '#ffffff', 55, 80, 16);
    box(ctx, '#ff4d4d', 51, 44, 8, 34, 4);
    disc(ctx, '#ff4d4d', 55, 80, 11);
  });
  paint(scene, 'item-coin', 90, 90, (ctx) => {
    disc(ctx, '#c98a00', 45, 45, 38);
    disc(ctx, '#ffc933', 45, 43, 36);
    disc(ctx, '#e8a90c', 45, 43, 27);
    disc(ctx, '#ffd95e', 45, 43, 24);
    star(ctx, '#fff6cf', 45, 44, 17, 7.5, 5);
  });
  paint(scene, 'item-rocket', 110, 110, (ctx) => {
    ctx.translate(55, 55);
    ctx.rotate(-Math.PI / 4);
    drawRocket(ctx);
  });
  paint(scene, 'item-cannon', 110, 110, (ctx) => {
    ctx.translate(55, 55);
    ctx.rotate(-Math.PI / 4);
    for (const y of [-24, 4]) {
      box(ctx, '#ffd166', -30, y, 40, 20, 5);
      box(ctx, '#c98a00', -30, y, 10, 20, 4);
      shape(ctx, '#e8590c', [[10, y], [26, y + 3], [38, y + 10], [26, y + 17], [10, y + 20]]);
    }
  });
  paint(scene, 'item-hover', 110, 110, (ctx) => {
    shape(ctx, '#ffffff', [[55, 12], [84, 46], [66, 46], [66, 70], [44, 70], [44, 46], [26, 46]]);
    for (const x of [30, 55, 80]) shape(ctx, '#ffd166', [[x - 9, 78], [x + 9, 78], [x, 102]]);
  });
  // Ta rakieta leci w prawo, a gra obraca ją w stronę lotu.
  paint(scene, 'rocket', 110, 60, (ctx) => {
    ctx.translate(55, 30);
    drawRocket(ctx);
  });
  paint(scene, 'item-trophy', 90, 90, (ctx) => {
    ctx.strokeStyle = '#e8a90c';
    ctx.lineWidth = 7;
    for (const x of [20, 70]) {
      ctx.beginPath();
      ctx.arc(x, 28, 13, 0, Math.PI * 2);
      ctx.stroke();
    }
    box(ctx, '#e8a90c', 40, 48, 10, 24);
    box(ctx, '#c98a00', 24, 70, 42, 13, 4);
    box(ctx, '#ffc933', 22, 8, 46, 46, [4, 4, 23, 23]);
    box(ctx, '#ffe38a', 29, 13, 8, 28, 4);
  });
  const crown = (key: string, [dark, middle, bright, fruit]: [string, string, string, string]) =>
    paint(scene, key, 180, 230, (ctx) => {
      oval(ctx, 'rgba(0,0,0,0.25)', 98, 206, 62, 20);
      box(ctx, '#7a4e2b', 80, 140, 20, 66, 6);
      for (const [x, y, r] of [[52, 112, 42], [128, 112, 42], [90, 126, 46], [62, 70, 42], [118, 70, 42]] as const) disc(ctx, dark, x, y, r);
      for (const [x, y, r] of [[56, 100, 35], [118, 104, 34], [88, 62, 40]] as const) disc(ctx, middle, x, y, r);
      for (const [x, y, r] of [[62, 82, 22], [84, 48, 26]] as const) disc(ctx, bright, x, y, r);
      for (const [x, y] of [[44, 122], [88, 108], [130, 96], [104, 66], [66, 56], [118, 132]] as const) disc(ctx, fruit, x, y, 6);
    });
  crown('item-tree', ['#2f7d32', '#3f9a3f', '#6cc75c', '#e63946']);
  crown('item-autumn', ['#a8431a', '#d2601a', '#f5a13a', '#ffd166']);
  paint(scene, 'item-pine', 170, 240, (ctx) => {
    oval(ctx, 'rgba(60,90,120,0.3)', 92, 218, 56, 18);
    box(ctx, '#6b4a30', 77, 180, 16, 40, 4);
    for (const [y, w] of [[190, 70], [142, 56], [96, 42]] as const) {
      shape(ctx, '#1d5b4a', [[85, y - 86], [85 + w, y], [85, y + 12], [85 - w, y]]);
      shape(ctx, '#2a7a62', [[85, y - 86], [85, y + 12], [85 - w, y]]);
      shape(ctx, '#ffffff', [[85, y - 86], [85 + w * 0.42, y - 48], [92, y - 56], [80, y - 44], [85 - w * 0.42, y - 48]]);
    }
  });
  paint(scene, 'item-palm', 210, 230, (ctx) => {
    oval(ctx, 'rgba(0,0,0,0.2)', 112, 210, 48, 15);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#9a6a3a';
    ctx.lineWidth = 17;
    ctx.beginPath();
    ctx.moveTo(104, 206);
    ctx.quadraticCurveTo(94, 140, 108, 78);
    ctx.stroke();
    const leaf = (color: string, x: number, y: number) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(108, 74);
      ctx.quadraticCurveTo((108 + x) / 2, Math.min(y, 74) - 46, x, y);
      ctx.quadraticCurveTo((108 + x) / 2, Math.min(y, 74) - 6, 108, 74);
      ctx.fill();
    };
    for (const [x, y] of [[14, 76], [202, 80], [58, 14], [164, 18]] as const) leaf('#26803f', x, y);
    for (const [x, y] of [[26, 122], [190, 124], [70, 142], [148, 142]] as const) leaf('#3fb562', x, y);
    for (const [x, y] of [[98, 84], [116, 86], [107, 94]] as const) disc(ctx, '#7a4a22', x, y, 9);
  });
  paint(scene, 'item-hay', 170, 130, (ctx) => {
    oval(ctx, 'rgba(0,0,0,0.22)', 92, 108, 74, 18);
    box(ctx, '#cf9a34', 52, 18, 86, 88, 20);
    box(ctx, '#e8b84a', 52, 18, 86, 36, 18);
    for (const [color, r] of [['#e8b84a', 1], ['#c98f2a', 0.78], ['#f3cd6b', 0.62], ['#c98f2a', 0.36], ['#f3cd6b', 0.22]] as const) oval(ctx, color, 50, 62, 34 * r, 44 * r);
  });
  paint(scene, 'item-crater', 190, 110, (ctx) => {
    oval(ctx, '#c9cdd9', 95, 52, 88, 46);
    oval(ctx, '#e3e6ee', 90, 46, 80, 38);
    oval(ctx, '#6f7486', 95, 56, 68, 32);
    oval(ctx, '#888da0', 98, 66, 56, 22);
  });
  paint(scene, 'item-lava', 190, 180, (ctx) => {
    oval(ctx, 'rgba(0,0,0,0.3)', 98, 156, 88, 22);
    shape(ctx, '#2f2224', [[8, 154], [64, 42], [122, 40], [182, 152], [96, 172]]);
    shape(ctx, '#54403f', [[8, 154], [64, 42], [92, 48], [84, 170]]);
    oval(ctx, '#e8590c', 93, 42, 31, 13);
    oval(ctx, '#ffd166', 93, 42, 21, 8);
    shape(ctx, '#ff7a1a', [[78, 48], [98, 50], [104, 92], [92, 118], [90, 84]]);
    shape(ctx, '#ffd166', [[84, 50], [93, 50], [97, 82], [92, 92]]);
  });
  paint(scene, 'item-house', 190, 260, (ctx) => {
    shape(ctx, 'rgba(0,0,0,0.25)', [[95, 250], [188, 200], [188, 180], [95, 200], [10, 200]]);
    shape(ctx, '#8f9bb3', [[10, 70], [95, 116], [95, 244], [10, 198]]);
    shape(ctx, '#66718a', [[180, 70], [95, 116], [95, 244], [180, 198]]);
    shape(ctx, '#c3cbdb', [[95, 24], [180, 70], [95, 116], [10, 70]]);
    shape(ctx, '#aab4c8', [[95, 38], [156, 70], [95, 102], [34, 70]]);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const lit = (row * 2 + col) % 3 !== 1;
        const y = 92 + row * 36;
        const left = 20 + col * 25;
        shape(ctx, lit ? '#ffe39a' : '#4a566f', [[left, y + col * 13.5], [left + 15, y + 8 + col * 13.5], [left + 15, y + 30 + col * 13.5], [left, y + 22 + col * 13.5]]);
        const right = 170 - col * 25;
        shape(ctx, lit ? '#f0c96a' : '#3c4760', [[right, y + col * 13.5], [right - 15, y + 8 + col * 13.5], [right - 15, y + 30 + col * 13.5], [right, y + 22 + col * 13.5]]);
      }
    }
  });
  paint(scene, 'item-cactus', 160, 180, (ctx) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const line = (color: string, width: number, points: [number, number][]) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      points.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.stroke();
    };
    oval(ctx, 'rgba(0,0,0,0.18)', 90, 160, 44, 14);
    line('#2f8f4e', 26, [[80, 96], [36, 96], [36, 62]]);
    line('#2f8f4e', 26, [[80, 116], [124, 116], [124, 76]]);
    line('#38a65b', 40, [[80, 36], [80, 142]]);
    line('#7fd694', 5, [[72, 40], [72, 138]]);
    disc(ctx, '#ff6fb5', 80, 18, 11);
  });
  // Kłęby dymu i ognia: obłoczki z cieniem u dołu i światłem u góry. Kolor nadaje im gra.
  const billow = (key: string, [shadow, body, light]: [string, string, string]) =>
    paint(scene, key, 120, 120, (ctx) => {
      const lobes = [[38, 66, 27], [80, 70, 28], [60, 44, 30], [58, 80, 26], [84, 46, 20], [34, 42, 18]] as const;
      for (const [x, y, r] of lobes) disc(ctx, shadow, x, y + 4, r + 3);
      for (const [x, y, r] of lobes) disc(ctx, body, x, y, r - 1);
      for (const [x, y, r] of lobes) disc(ctx, light, x - r * 0.22, y - r * 0.28, r * 0.55);
    });
  billow('smoke', ['#8e8e8e', '#c4c4c4', '#f2f2f2']);
  billow('flame', ['#ffb08a', '#ffe0a8', '#ffffff']);
  paint(scene, 'puff', 64, 64, (ctx) => {
    const soft = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    soft.addColorStop(0, 'rgba(255,255,255,0.9)');
    soft.addColorStop(1, 'rgba(255,255,255,0)');
    disc(ctx, soft, 32, 32, 32);
  });
}

function drawRocket(ctx: Ctx): void {
  shape(ctx, '#ff8c2b', [[-30, -9], [-52, 0], [-30, 9]]);
  shape(ctx, '#ffd166', [[-30, -5], [-42, 0], [-30, 5]]);
  shape(ctx, '#a4161a', [[-14, -10], [-34, -24], [-32, 0], [-34, 24], [-14, 10]]);
  box(ctx, '#f4f7fb', -32, -11, 56, 22, 6);
  box(ctx, '#c9d2e0', -32, 3, 56, 8, 4);
  shape(ctx, '#e63946', [[22, -11], [38, -7], [49, 0], [38, 7], [22, 11]]);
  disc(ctx, '#2456c9', 8, -1, 6);
}

/** Krzak, zaspa albo kępa suchej trawy, zależnie od krajobrazu. */
export function bushTexture(scene: Phaser.Scene, theme: Theme): string {
  return paint(scene, `bush-${theme.ground}-${theme.decor}`, 170, 120, (ctx) => {
    const [dark, middle, bright] = theme.bush;
    oval(ctx, 'rgba(0,0,0,0.2)', 88, 98, 74, 17);
    const lobes = [[38, 76, 29], [130, 78, 28], [66, 54, 33], [106, 52, 32], [86, 80, 32]] as const;
    for (const [x, y, r] of lobes) disc(ctx, dark, x, y, r);
    for (const [x, y, r] of lobes) disc(ctx, middle, x - 2, y - 5, r - 5);
    for (const [x, y, r] of lobes) disc(ctx, bright, x - r * 0.25, y - r * 0.45, r * 0.42);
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

/** Trawiasty pagórek w oddali od drogi, tylko do ozdoby. */
export function moundTexture(scene: Phaser.Scene, theme: Theme): string {
  return paint(scene, `mound-${theme.ground}`, 520, 330, (ctx) => {
    oval(ctx, 'rgba(0,0,0,0.12)', 275, 232, 238, 88);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(25, 225);
    ctx.bezierCurveTo(110, 200, 150, 30, 260, 30);
    ctx.bezierCurveTo(370, 30, 410, 200, 495, 225);
    ctx.bezierCurveTo(440, 330, 80, 330, 25, 225);
    ctx.clip();
    ctx.fillStyle = theme.ground;
    ctx.fillRect(0, 0, 520, 330);
    const light = ctx.createLinearGradient(110, 60, 430, 260);
    light.addColorStop(0, 'rgba(255,255,255,0.34)');
    light.addColorStop(0.45, 'rgba(255,255,255,0.04)');
    light.addColorStop(1, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 520, 330);
    ctx.restore();
  });
}
