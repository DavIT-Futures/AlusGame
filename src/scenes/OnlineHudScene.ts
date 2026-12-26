import type * as Phaser from 'phaser';
import { t } from '../i18n';
import { room } from '../online/room';
import { clock } from '../racing/progress';
import { COLORS } from '../theme';
import { addButton, addText, formatTime } from '../ui';
import { HudScene } from './HudScene';
import type { RaceResult } from './RaceScene';

/** Liczniki i przyciski w grze przez internet. Wyścigu nie da się zatrzymać, bo drugi gracz jedzie dalej. */
export class OnlineHudScene extends HudScene {
  private menu: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('onlinehud');
  }

  override create(): void {
    this.menu = [];
    super.create();
    // Założyciel pokoju może ruszyć z rewanżem, gdy ja jeszcze patrzę na wynik.
    room.on(this, 'start', () => this.race.scene.restart());
  }

  protected override pause(): void {
    // Zamiast pauzy jest pytanie, czy wyjść.
  }

  protected override addPauseButton(): void {
    addButton(this, this.scale.width - 100, this.top + 345, 150, 'X', () => this.back(), { height: 110, fontSize: 60 });
  }

  override back(): void {
    if (this.race.result) this.race.scene.start('online');
    else if (this.menu.length) this.closeMenu();
    else if (!this.race.world.over) this.askToQuit();
  }

  private closeMenu(): void {
    for (const part of this.menu) part.destroy();
    this.menu = [];
  }

  private askToQuit(): void {
    const { width, height } = this.scale;
    const x = width / 2;
    const y = height * 0.36;
    const quit = () => {
      room.send({ kind: 'quit' });
      room.wins[1]++;
      this.race.scene.start('online');
    };
    this.menu = [
      this.add.graphics().fillStyle(COLORS.skyTop, 0.96).fillRoundedRect(x - 470, y - 230, 940, 460, 60).lineStyle(8, COLORS.buttonBorder).strokeRoundedRect(x - 470, y - 230, 940, 460, 60),
      addText(this, x, y - 130, 'Wyjść z wyścigu?', 84, { color: COLORS.title }),
      addButton(this, x - 225, y + 75, 410, 'Jedź dalej', () => this.closeMenu(), { height: 160, fontSize: 60, primary: true }),
      addButton(this, x + 225, y + 75, 410, 'Wyjdź', quit, { height: 160, fontSize: 60 }),
    ];
  }

  protected override addResult({ time, coins, online }: RaceResult): void {
    const { world } = this.race;
    const place = world.place(world.player);
    const titles = { won: 'Wygrana!', lost: 'Przegrana', draw: 'Remis', left: 'Wygrana!', broken: 'Koniec wyścigu' };
    const { x, top } = this.addPanel(titles[online!], 920);
    const finished = world.player.ending === 'finish';
    const details =
      online === 'left' ? 'Drugi gracz wyszedł z wyścigu.'
      : online === 'broken' ? room.problem
      : `${t('{place}. miejsce', { place })}${finished ? `\n${t('Czas: {time}', { time: formatTime(clock(time)) })}` : ''}`;
    addText(this, x, top + 265, details, 56);
    this.add.image(x - 60, top + 420, 'item-coin');
    addText(this, x + 5, top + 423, `+${coins}`, 76, { color: COLORS.title }).setOrigin(0, 0.5);
    if (online !== 'broken') addText(this, x, top + 540, t('Wygrane: {mine} do {other}', { mine: room.wins[0], other: room.wins[1] }), 56);
    addButton(this, x, top + 720, 760, 'Dalej', () => this.race.scene.start('online'), { height: 170, fontSize: 80, primary: true });
    if (online === 'won') this.addConfetti();
  }
}
