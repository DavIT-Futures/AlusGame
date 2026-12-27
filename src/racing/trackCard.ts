import * as Phaser from 'phaser';
import { t } from '../i18n';
import { COLORS } from '../theme';
import { addButton, addText, onTap } from '../ui';
import { project } from './iso';
import { Track, TRACKS, type TrackSpec } from './track';

const HEIGHT = 300;

/** Kafelek z kształtem trasy i nazwą. */
export function addTrackCard(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  spec: TrackSpec,
  chosen: boolean,
  onPress: () => void,
): Phaser.GameObjects.Container {
  const color = (css: string) => Phaser.Display.Color.HexStringToColor(css);
  const { ground } = spec.theme;
  const { road } = spec.surface;
  const isDark = color(ground).v < 0.5;
  const card = scene.add
    .graphics()
    .fillStyle(color(ground).color)
    .fillRoundedRect(-width / 2, -HEIGHT / 2, width, HEIGHT, 36)
    .lineStyle(chosen ? 12 : 6, chosen ? COLORS.accent : COLORS.buttonBorder)
    .strokeRoundedRect(-width / 2, -HEIGHT / 2, width, HEIGHT, 36);

  // Trasa wygląda tu tak jak w wyścigu: z ukosa.
  const points = new Track(spec).points.map((p) => project(p.x, p.y));
  const [minX, maxX] = [Math.min(...points.map((p) => p.x)), Math.max(...points.map((p) => p.x))];
  const [minY, maxY] = [Math.min(...points.map((p) => p.y)), Math.max(...points.map((p) => p.y))];
  const scale = Math.min((width - 50) / (maxX - minX), 180 / (maxY - minY));
  const outline = points
    .filter((_, i) => i % 5 === 0)
    .map(
      (p) =>
        new Phaser.Math.Vector2(
          (p.x - (minX + maxX) / 2) * scale,
          (p.y - (minY + maxY) / 2) * scale - 34,
        ),
    );
  // Szersza droga ma grubszą kreskę. Obwódka odcina ją od podobnego tła.
  const thickness = Math.max(8, spec.half / 18);
  card.lineStyle(thickness + 7, isDark ? 0xffffff : COLORS.skyTop, 0.55).strokePoints(outline, true, true);
  card.lineStyle(thickness, color(road).color).strokePoints(outline, true, true);

  const name = addText(scene, 0, 110, spec.name, 48, { color: isDark ? COLORS.text : COLORS.titleOutline });
  name.setScale(Math.min(1, (width - 24) / name.width));
  const button = scene.add.container(x, y, [card, name]).setSize(width, HEIGHT).setInteractive();
  onTap(button, onPress);
  return button;
}

/** Wybrana trasa, a obok jej opis i przycisk do siatki wszystkich map. Zajmuje 320 pikseli wysokości. */
export function addTrackChooser(scene: Phaser.Scene, x: number, top: number, spec: TrackSpec, record?: string): void {
  const open = () => scene.scene.start('tracks');
  addTrackCard(scene, x - 285, top + 160, 460, spec, true, open);
  addButton(scene, x + 245, top + 85, 540, 'Wybierz trasę', open, { height: 150, fontSize: 64 });
  const number = TRACKS.indexOf(spec) + 1;
  const lines = [number ? t('Trasa {number} z {all}', { number, all: TRACKS.length }) : t('Twoja trasa'), t(spec.surface.name)];
  if (record) lines.push(t('rekord {time}', { time: record }));
  addText(scene, x + 245, top + 245, lines.join('\n'), record ? 42 : 48);
}
