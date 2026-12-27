import * as Phaser from 'phaser';
import { progress } from './racing/progress';
import type { RaceScene } from './scenes/RaceScene';
import type { OnlineScene } from './scenes/OnlineScene';
import type { HudScene } from './scenes/HudScene';

/** Dokąd prowadzi cofanie z każdego ekranu. Na ekranie tytułowym cofnięcie zamyka grę. */
const PARENT: Record<string, () => string> = {
  mode: () => 'title',
  options: () => 'title',
  credits: () => 'title',
  editor: () => 'mode',
  cup: () => 'mode',
  duel: () => 'mode',
  garage: () => (progress.mode === 'cup' ? 'cup' : 'mode'),
  tuning: () => 'garage',
  tracks: () => (progress.mode === 'single' || progress.mode === 'cup' ? 'garage' : progress.mode),
};

/**
 * Przycisk albo gest cofania w telefonie wraca o jeden ekran, zamiast zamykać grę, a w wyścigu włącza pauzę.
 * Poza ekranem tytułowym w historii przeglądarki leży jeden dodatkowy wpis, który to cofnięcie zużywa.
 */
export function handleBack(game: Phaser.Game): void {
  let current = 'title';
  let guarded = false;

  const guard = () => {
    if (guarded || current === 'title') return;
    guarded = true;
    history.pushState(null, '');
  };
  const goBack = () => {
    if (current === 'race') (game.scene.getScene((game.scene.getScene('race') as RaceScene).hudKey) as HudScene).back();
    else if (current === 'online') (game.scene.getScene('online') as OnlineScene).back();
    else if (PARENT[current]) game.scene.getScene(current).scene.start(PARENT[current]!());
  };

  for (const scene of game.scene.scenes) {
    const { key } = scene.sys.settings;
    if (key.endsWith('hud')) continue;
    scene.events.on(Phaser.Scenes.Events.CREATE, () => {
      current = key;
      guard();
      if (key === 'title' && guarded) {
        guarded = false;
        history.back();
      }
    });
  }
  window.addEventListener('popstate', () => {
    if (!guarded) return;
    guarded = false;
    goBack();
    // Nowy ekran powstaje dopiero w następnej klatce. Wtedy sam doda wpis, a pauza w wyścigu i kroki w pokoju potrzebują go od razu.
    if (current === 'race' || current === 'online') guard();
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.repeat) goBack();
  });
}
