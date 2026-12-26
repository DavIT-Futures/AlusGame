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
/** Liczba monet wyrównana do prawej, żeby duże liczby nie wychodziły poza ekran. */
export function addCoins(scene: Phaser.Scene, right: number, y: number, coins: number): void {
  const count = addText(scene, right, y + 3, String(coins), 60, { color: COLORS.title }).setOrigin(1, 0.5);
  scene.add.image(right - count.width - 42, y, 'item-coin').setScale(0.8);
}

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
