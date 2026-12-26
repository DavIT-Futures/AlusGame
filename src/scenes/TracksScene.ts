import * as Phaser from 'phaser';
import { chosenTrack, progress, save } from '../racing/progress';
import { TRACKS } from '../racing/track';
import { addTrackCard } from '../racing/trackCard';
import { COLORS } from '../theme';
import { addBackground, addButton, addText, restartOnResize, safeArea } from '../ui';

const COLUMNS = 4;

/** Wybór trasy z listy wszystkich. */
export class TracksScene extends Phaser.Scene {
  constructor() {
    super('tracks');
  }

  create(): void {
    const { width, height } = this.scale;
    const area = safeArea(this);
    addBackground(this);
    const x = width / 2;
    const top = area.top + 85;
    addButton(this, x - 400, top, 220, 'Wróć', () => this.scene.start('garage'), { height: 110 });
    addText(this, x + 40, top + 5, 'Wybierz trasę', 88, { color: COLORS.title });

    const rows = Math.ceil(TRACKS.length / COLUMNS);
    const rowHeight = Math.min(370, (height - area.bottom - top - 100) / rows);
    TRACKS.forEach((spec, i) => {
      const y = top + 90 + rowHeight * (Math.floor(i / COLUMNS) + 0.5);
      addTrackCard(this, x + ((i % COLUMNS) - (COLUMNS - 1) / 2) * 256, y, 240, spec, spec === chosenTrack(), () => {
        progress.track = spec.id;
        save();
        this.scene.start('garage');
      });
    });
    restartOnResize(this);
  }
}
