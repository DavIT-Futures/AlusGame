import * as Phaser from 'phaser';

/** Ogień, dym i wybuchy na ekranie tytułowym. */
export class Explosions {
  readonly fire: Phaser.GameObjects.Particles.ParticleEmitter;
  readonly smoke: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly depth: number,
  ) {
    // Dym jest pod ogniem, więc powstaje pierwszy.
    this.smoke = scene.add
      .particles(0, 0, 'smoke', {
        emitting: false, lifespan: { min: 1100, max: 2000 }, speed: { min: 12, max: 75 }, gravityY: -55,
        rotate: { onEmit: () => Phaser.Math.Between(0, 360), onUpdate: (particle, _key, life, value) => value + (particle.velocityX > 0 ? 1 : -1) * (1 - life) * 0.9 },
        scale: { start: 0.45, end: 1.5, ease: 'Quad.easeOut' }, alpha: { start: 0.95, end: 0, ease: 'Quad.easeIn' }, color: [0x3b3b42, 0x55565e, 0x8a8c96, 0xb4b6c0],
      })
      .setDepth(depth - 0.1);
    this.fire = scene.add
      .particles(0, 0, 'flame', {
        emitting: false, lifespan: { min: 320, max: 700 }, speed: { min: 20, max: 190 }, gravityY: -90, rotate: { min: 0, max: 360 },
        scale: { start: 0.55, end: 1.15, ease: 'Quad.easeOut' }, alpha: { start: 1, end: 0, ease: 'Cubic.easeIn' }, color: [0xffffd0, 0xffd23e, 0xff8a1f, 0xd6391a, 0x4a2a26],
      })
      .setDepth(depth);
  }

  /** Kula ognia, dym i lecące odłamki. */
  explode(x: number, y: number, size: number, color: number): void {
    const { scene } = this;
    const flash = scene.add.circle(x, y, 70 * size, 0xfffbe0).setDepth(this.depth);
    scene.tweens.add({ targets: flash, scale: 1.7, alpha: 0, duration: 160, onComplete: () => flash.destroy() });
    const wave = scene.add.circle(x, y, 60 * size).setStrokeStyle(12, 0xffe3a0, 0.9).setDepth(this.depth);
    scene.tweens.add({ targets: wave, scale: 3.4, alpha: 0, duration: 380, ease: 'Quad.easeOut', onComplete: () => wave.destroy() });
    // Najpierw ogień, a z niego wyrastają kłęby dymu.
    const scatter = (emitter: Phaser.GameObjects.Particles.ParticleEmitter, count: number, reach: number) => {
      for (let i = 0; i < count; i++) {
        const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
        const distance = Math.sqrt(Math.random()) * reach * size;
        emitter.emitParticleAt(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * 0.8, 1);
      }
    };
    scatter(this.fire, Math.round(16 * size), 65);
    scatter(this.smoke, Math.round(7 * size), 50);
    scene.time.delayedCall(130, () => scatter(this.smoke, Math.round(8 * size), 85));
    for (let i = 0; i < 9 * size; i++) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const reach = Phaser.Math.Between(110, 260) * size;
      const piece = scene.add.rectangle(x, y, Phaser.Math.Between(10, 26), 9, i % 2 ? color : 0x30343f).setDepth(this.depth);
      scene.tweens.add({ targets: piece, x: x + Math.cos(angle) * reach, angle: Phaser.Math.Between(300, 900), duration: 900 });
      scene.tweens.add({ targets: piece, y: y + Math.sin(angle) * reach * 0.6 - 60, duration: 330, ease: 'Quad.easeOut' });
      scene.tweens.add({ targets: piece, y: y + Math.sin(angle) * reach * 0.6 + 320, alpha: 0, delay: 330, duration: 570, ease: 'Quad.easeIn', onComplete: () => piece.destroy() });
    }
  }

  /** Wrak jeszcze chwilę płonie na ziemi. */
  burnWreck(x: number, y: number): void {
    this.scene.time.addEvent({
      delay: 85,
      repeat: 34,
      callback: () => {
        const spot = x + Phaser.Math.Between(-28, 28);
        if (Math.random() < 0.7) this.fire.emitParticleAt(spot, y, 1);
        this.smoke.emitParticleAt(spot, y - 30, 1);
      },
    });
  }
}
