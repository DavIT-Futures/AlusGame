import * as Phaser from 'phaser';
import { chosenTrack, customTracks, progress, save } from '../racing/progress';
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
    const back = progress.mode === 'duel' ? 'duel' : 'garage';
    const top = area.top + 85;
    addButton(this, x - 400, top, 220, 'Wróć', () => this.scene.start(back), { height: 110 });
    addText(this, x + 40, top + 5, 'Wybierz trasę', 88, { color: COLORS.title });

    // Ostatni rząd to trasy z edytora.
    const mine = customTracks();
    const rows = Math.ceil((TRACKS.length + mine.length) / COLUMNS);
    const rowHeight = Math.min(370, (height - area.bottom - top - 100) / rows);
    const scale = Math.min(1, (rowHeight - 14) / 300);
    [...TRACKS, ...mine].forEach((spec, i) => {
      const cardX = x + ((i % COLUMNS) - (COLUMNS - 1) / 2) * 256;
      const y = top + 90 + rowHeight * (Math.floor(i / COLUMNS) + 0.5);
      if (!spec) {
        this.addEmptyCard(cardX, y, rowHeight - 24, i - TRACKS.length);
        return;
      }
      const card = addTrackCard(this, cardX, y, 240, spec, spec === chosenTrack(), () => {
        progress.track = spec.id;
        save();
        this.scene.start(back);
      });
      card.each((part: Phaser.GameObjects.Graphics | Phaser.GameObjects.Text) => part.setScale(part.scaleX * scale, scale).setY(part.y * scale));
    });
    restartOnResize(this);
  }

  private addEmptyCard(x: number, y: number, height: number, slot: number): void {
    addButton(this, x, y, 240, '+', () => this.scene.start('editor', { slot }), { height, fontSize: 100 });
    addText(this, x, y + height / 2 - 38, 'Narysuj trasę', 34);
  }
}
