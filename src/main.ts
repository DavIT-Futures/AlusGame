import * as Phaser from 'phaser';
import { StartScene } from './scenes/StartScene';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#16213e',
  // Logiczny rozmiar ekranu. Phaser sam dopasowuje go do telefonu.
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 720,
    height: 1280,
  },
  scene: [StartScene],
});
