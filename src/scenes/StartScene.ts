import * as Phaser from 'phaser';

/** Pusty ekran startowy. Tu zacznie się pierwsza gra. */
export class StartScene extends Phaser.Scene {
  constructor() {
    super('start');
  }

  create(): void {
    const { width, height } = this.scale;
    this.add
      .text(width / 2, height / 2, 'AlusGame', {
        fontFamily: '"Trebuchet MS", "Segoe UI", Roboto, sans-serif',
        fontSize: 110,
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5);
  }
}
