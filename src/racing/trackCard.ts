import * as Phaser from 'phaser';
import { COLORS } from '../theme';
import { addText, onTap } from '../ui';
import { project } from './iso';
import { Track, type TrackSpec } from './track';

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
