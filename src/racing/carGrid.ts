import type * as Phaser from 'phaser';
import { COLORS } from '../theme';
import { addButton, addText, onTap } from '../ui';
import { drawCar, drawShadow, carModel } from './carModel';
import { CARS, type CarSpec } from './cars';
import { isOwned, myCar, progress } from './progress';
import { itemTextures, paint } from './textures';

const PICTURE = { width: 300, height: 230, scale: 1.7 };

/** Nieruchomy obrazek auta. Rysuje się raz, więc na ekranie może być ich dużo. */
function carPicture(scene: Phaser.Scene, spec: CarSpec): string {
  const { width, height, scale } = PICTURE;
  return paint(scene, `car-${spec.shape}-${spec.color}-${spec.accent}`, width, height, (ctx) => {
    ctx.translate(width / 2, height * 0.66);
    ctx.lineWidth = 0.8;
    const brush = {
      fillStyle(color: number, alpha = 1) {
        ctx.fillStyle = `rgba(${color >> 16}, ${(color >> 8) & 255}, ${color & 255}, ${alpha})`;
        // Cienki obrys zakrywa szpary między trójkątami.
        ctx.strokeStyle = alpha < 1 ? 'transparent' : ctx.fillStyle;
      },
      fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      },
    };
    drawShadow(brush, { angle: -0.25, scale });
    drawCar(brush, carModel(spec), { angle: -0.25, scale });
  });
}

interface GridOptions {
  x: number;
  top: number;
  width: number;
  height: number;
  columns: number;
  selected: CarSpec;
  /** Czy można dotknąć auta, którego gracz jeszcze nie kupił. */
  locked: boolean;
  onPick: (model: CarSpec) => void;
}

/** Wszystkie auta naraz. Przy niekupionych jest cena, a przy nagrodzie liczba wygranych. */
export function addCarGrid(scene: Phaser.Scene, { x, top, width, height, columns, selected, locked, onPick }: GridOptions): void {
  itemTextures(scene);
  const cell = { width: width / columns, height: height / Math.ceil(CARS.length / columns) };
  CARS.forEach((model, i) => {
    const owned = isOwned(model);
    const [w, h] = [cell.width - 10, cell.height - 10];
    const isSelected = model === selected;
    const back = scene.add
      .graphics()
      .fillStyle(isSelected ? COLORS.accent : 0x000000, isSelected ? 0.95 : 0.25)
      .fillRoundedRect(-w / 2, -h / 2, w, h, 24);
    if (isSelected) back.lineStyle(6, 0xffffff).strokeRoundedRect(-w / 2, -h / 2, w, h, 24);
    const picture = scene.add.image(0, owned ? 0 : -h * 0.08, carPicture(scene, myCar(model)));
    picture.setScale(Math.min((w - 8) / PICTURE.width, (h - 4) / PICTURE.height) * 1.12);
    const parts: Phaser.GameObjects.GameObject[] = [back, picture];
    if (!owned) {
      picture.setAlpha(locked ? 0.6 : 0.3);
      const color = isSelected ? COLORS.titleOutline : COLORS.title;
      const [icon, label] = model.wins ? ['item-trophy', `${progress.streak}/${model.wins}`] : ['item-coin', String(model.price)];
      parts.push(scene.add.image(-24, h / 2 - 24, icon).setScale(0.4), addText(scene, 0, h / 2 - 22, label, 34, { color }).setOrigin(0, 0.5));
    }
    const left = x - width / 2 + (i % columns) * cell.width;
    const box = scene.add.container(left + cell.width / 2, top + (Math.floor(i / columns) + 0.5) * cell.height, parts);
    if (owned || locked) onTap(box.setSize(w, h).setInteractive(), () => onPick(model));
  });
}

/** Siatka aut na całym ekranie, otwierana z pokoju i z gry we dwóch. */
export function openCarPicker(scene: Phaser.Scene, selected: CarSpec, onPick: (model: CarSpec) => void): void {
  const { width, height } = scene.scale;
  const from = scene.children.length;
  scene.add.rectangle(0, 0, width, height, COLORS.skyTop).setOrigin(0).setInteractive();
  addText(scene, width / 2, 110, 'Wybierz auto', 92, { color: COLORS.title });
  const parts = () => scene.children.list.slice(from);
  const close = () => {
    for (const part of parts()) part.destroy();
  };
  addCarGrid(scene, { x: width / 2, top: 200, width: Math.min(width, 1080) - 40, height: Math.min(height - 420, 1900), columns: 4, selected, locked: false, onPick });
  addButton(scene, width / 2, height - 110, 420, 'Wróć', close);
}
