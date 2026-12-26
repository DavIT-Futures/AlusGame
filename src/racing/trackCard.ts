import * as Phaser from 'phaser';
import { COLORS } from '../theme';
import { addText, onTap } from '../ui';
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
): void {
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

  const { points, bounds } = new Track(spec);
  const scale = Math.min((width - 90) / (bounds.maxX - bounds.minX), 175 / (bounds.maxY - bounds.minY));
  const outline = points
    .filter((_, i) => i % 5 === 0)
    .map(
      (p) =>
        new Phaser.Math.Vector2(
          (p.x - (bounds.minX + bounds.maxX) / 2) * scale,
          (p.y - (bounds.minY + bounds.maxY) / 2) * scale - 34,
        ),
    );
  // Szersza droga ma grubszą kreskę. Obwódka odcina ją od podobnego tła.
  const thickness = Math.max(8, spec.half / 14);
  card.lineStyle(thickness + 7, isDark ? 0xffffff : COLORS.skyTop, 0.55).strokePoints(outline, true, true);
  card.lineStyle(thickness, color(road).color).strokePoints(outline, true, true);

  const name = addText(scene, 0, 110, spec.name, 48, { color: isDark ? COLORS.text : COLORS.titleOutline });
  name.setScale(Math.min(1, (width - 24) / name.width));
  const button = scene.add.container(x, y, [card, name]).setSize(width, HEIGHT).setInteractive();
  onTap(button, onPress);
}
