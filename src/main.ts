import '@fontsource/baloo-2/700.css';
import * as Phaser from 'phaser';
import { handleBack } from './back';
import { CreditsScene } from './scenes/CreditsScene';
import { CupScene } from './scenes/CupScene';
import { DuelHudScene } from './scenes/DuelHudScene';
import { DuelScene } from './scenes/DuelScene';
import { EditorScene } from './scenes/EditorScene';
import { GarageScene } from './scenes/GarageScene';
import { HudScene } from './scenes/HudScene';
import { ModeScene } from './scenes/ModeScene';
import { OnlineHudScene } from './scenes/OnlineHudScene';
import { OnlineScene } from './scenes/OnlineScene';
import { OptionsScene } from './scenes/OptionsScene';
import { RaceScene } from './scenes/RaceScene';
import { TitleScene } from './scenes/TitleScene';
import { TracksScene } from './scenes/TracksScene';
import { TuningScene } from './scenes/TuningScene';
import { FONT } from './theme';
import { watchForUpdates } from './updates';

function start(): void {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#16213e',
    // Logiczny rozmiar ekranu. EXPAND dodaje miejsce na wyższych i szerszych ekranach zamiast pasów po bokach.
    scale: { mode: Phaser.Scale.EXPAND, width: 1080, height: 1920 },
    // Kierowanie i hamulec to kilka palców naraz, a graczy może być dwóch.
    input: { activePointers: 8 },
    scene: [TitleScene, CreditsScene, OptionsScene, ModeScene, CupScene, GarageScene, TuningScene, TracksScene, EditorScene, DuelScene, OnlineScene, RaceScene, HudScene, DuelHudScene, OnlineHudScene],
  });
  game.events.once(Phaser.Core.Events.READY, () => handleBack(game));
  watchForUpdates((update) => game.registry.set('update', update));
}

// Phaser rysuje napisy raz, więc czcionka (także polskie litery) musi być gotowa wcześniej.
// Bez niej gra też ma się uruchomić, tylko ze zwykłą czcionką.
document.fonts.load(`700 100px ${FONT}`, 'Alus ąćęłńóśźż').then(start, start);
