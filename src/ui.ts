import * as Phaser from 'phaser';
import { t } from './i18n';
import { COLORS, FONT } from './theme';

interface ButtonOptions {
  height?: number;
  fontSize?: number;
  /** Żółty, najważniejszy przycisk na ekranie. */
  primary?: boolean;
  selected?: boolean;
}

export function addBackground(scene: Phaser.Scene): void {
  const { width, height } = scene.scale;
  scene.add
    .graphics()
    .fillGradientStyle(COLORS.skyTop, COLORS.skyTop, COLORS.skyBottom, COLORS.skyBottom)
    .fillRect(0, 0, width, height);
}

/** Dodaje napis i sam go tłumaczy, jeśli jest w słowniku. */
export function addText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  fontSize: number,
  style: Phaser.Types.GameObjects.Text.TextStyle = {},
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, t(text), { fontFamily: FONT, fontSize, fontStyle: 'bold', color: COLORS.text, align: 'center', ...style })
    .setOrigin(0.5);
}

export function addButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  label: string,
  onPress: () => void,
  { height = 130, fontSize = 52, primary = false, selected = false }: ButtonOptions = {},
): Phaser.GameObjects.Container {
  const bright = primary || selected;
  const background = scene.add
    .graphics()
    .fillStyle(bright ? COLORS.accent : COLORS.button)
    .fillRoundedRect(-width / 2, -height / 2, width, height, 40)
    .lineStyle(6, bright ? 0xffffff : COLORS.buttonBorder)
    .strokeRoundedRect(-width / 2, -height / 2, width, height, 40);
  const text = addText(scene, 0, 4, label, fontSize, { color: bright ? COLORS.titleOutline : COLORS.text });

  const button = scene.add.container(x, y, [background, text]).setSize(width, height).setInteractive();
  onTap(button, onPress);
  return button;
}

/** Przycisk działa tylko wtedy, gdy dotknięcie zaczęło się na tym przycisku. */
export function onTap(target: Phaser.GameObjects.Container, onPress: () => void): void {
  target.on('pointerdown', () => target.setScale(0.95));
  target.on('pointerout', () => target.setScale(1));
  target.on('pointerup', () => {
    if (target.scale === 1) return;
    target.setScale(1);
    onPress();
  });
}

/** Okrągła strzałka do przeglądania aut i tras. */
export function addArrow(scene: Phaser.Scene, x: number, y: number, step: number, onPress: () => void): void {
  const back = scene.add.circle(0, 0, 78, COLORS.button).setStrokeStyle(6, COLORS.buttonBorder);
  const arrow = scene.add.triangle(0, 0, step * 34, 0, step * -24, -40, step * -24, 40, 0xffffff).setOrigin(0);
  onTap(scene.add.container(x, y, [back, arrow]).setSize(180, 260).setInteractive(), onPress);
}

/** Miejsce zajęte przez pasek stanu, wycięcie na aparat i pasek nawigacji, w jednostkach gry. */
export function safeArea(scene: Phaser.Scene): { top: number; bottom: number } {
  const probe = document.createElement('div');
  // Zmienne --safe-area-inset-* ustawia Capacitor na starszych wersjach WebView.
  probe.style.cssText =
    'position:fixed;visibility:hidden;' +
    'padding-top:var(--safe-area-inset-top, env(safe-area-inset-top, 0px));' +
    'padding-bottom:var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))';
  document.body.append(probe);
  const style = getComputedStyle(probe);
  const ratio = scene.scale.height / (scene.game.canvas.clientHeight || scene.scale.height);
  const area = { top: parseFloat(style.paddingTop) * ratio || 0, bottom: parseFloat(style.paddingBottom) * ratio || 0 };
  probe.remove();
  return area;
}

/** Po zmianie rozmiaru okna układa ekran od nowa. */
export function restartOnResize(scene: Phaser.Scene): void {
  const relayout = () => scene.scene.restart();
  scene.scale.on(Phaser.Scale.Events.RESIZE, relayout);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.scale.off(Phaser.Scale.Events.RESIZE, relayout));
}

export function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${(seconds % 60).toFixed(1).padStart(4, '0').replace('.', ',')}`;
}
