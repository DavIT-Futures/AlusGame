import type * as Phaser from 'phaser';
import type { CarSpec } from './cars';
import { carModel, drawCar, drawShadow } from './carModel';

/** Auto do pokazania w menu. Funkcja `turn` ustawia je pod innym kątem. */
export function addCarView(scene: Phaser.Scene, x: number, y: number, spec: CarSpec, scale: number, angle = -0.25) {
  const image = scene.add.graphics({ x, y });
  const model = carModel(spec);
  const turn = (to: number) => {
    image.clear();
    drawShadow(image, { angle: to, scale });
    drawCar(image, model, { angle: to, scale });
  };
  turn(angle);
  return { image, turn };
}

/** Auto obracające się powoli jak w salonie. */
export function addTurntable(scene: Phaser.Scene, x: number, y: number, spec: CarSpec, scale: number): Phaser.GameObjects.Graphics {
  const { image, turn } = addCarView(scene, x, y, spec, scale);
  const spin = { angle: -0.25 };
  scene.tweens.add({ targets: spin, angle: -0.25 + Math.PI * 2, duration: 9000, repeat: -1, onUpdate: () => turn(spin.angle) });
  return image;
}
