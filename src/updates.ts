import { Capacitor } from '@capacitor/core';
import { LiveUpdate } from '@capawesome/capacitor-live-update';
import { nativeVersion, version } from '../package.json';
import { APK_URL, UPDATE_URL } from './links';

/** Aktualizacje aplikacji na Androida. Strona w przeglądarce zawsze jest najnowsza, więc ich nie potrzebuje. */
export interface Update {
  version: string;
  /** Uruchamia nową wersję albo, gdy zmieniła się część androidowa, otwiera nowy plik APK. */
  apply: () => void;
}

interface Latest {
  version: string;
  nativeVersion: number;
  url: string;
  checksum: string;
}

const CHECK_EVERY_MS = 15 * 60 * 1000;

/** Potwierdza, że ta wersja się uruchomiła. Bez tego wtyczka po chwili wraca do poprzedniej. */
export function confirmStarted(): void {
  if (Capacitor.isNativePlatform()) LiveUpdate.ready().catch(console.warn);
}

/** Szuka nowej wersji przy starcie i po każdym powrocie do aplikacji. */
export function watchForUpdates(onUpdate: (update: Update) => void): void {
  if (!Capacitor.isNativePlatform()) return;

  let lastCheck = 0;
  const check = async () => {
    if (document.hidden || Date.now() - lastCheck < CHECK_EVERY_MS) return;
    lastCheck = Date.now();
    try {
      const update = await findUpdate();
      if (update) onUpdate(update);
    } catch (error) {
      // Brak internetu nie może przeszkadzać w grze. Spróbujemy przy następnym powrocie.
      lastCheck = 0;
      console.warn('Nie udało się sprawdzić aktualizacji', error);
    }
  };
  document.addEventListener('visibilitychange', check);
  void check();
}

async function findUpdate(): Promise<Update | null> {
  const response = await fetch(UPDATE_URL, { cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const latest = (await response.json()) as Latest;
  if (!isNewer(latest.version, version)) return null;

  if (latest.nativeVersion !== nativeVersion) {
    return { version: latest.version, apply: () => window.open(APK_URL, '_blank', 'noopener') };
  }

  const bundleId = latest.version;
  const [blocked, downloaded] = await Promise.all([LiveUpdate.getBlockedBundles(), LiveUpdate.getDownloadedBundles()]);
  // Ta wersja już raz się nie uruchomiła, więc czekamy na następną.
  if (blocked.bundleIds.includes(bundleId)) return null;
  if (!downloaded.bundleIds.includes(bundleId)) {
    const url = new URL(latest.url, UPDATE_URL).href;
    await LiveUpdate.downloadBundle({ bundleId, url, checksum: latest.checksum });
  }
  // Nawet bez dotknięcia przycisku nowa wersja włączy się przy następnym uruchomieniu.
  await LiveUpdate.setNextBundle({ bundleId });
  return { version: latest.version, apply: () => void LiveUpdate.reload() };
}

function isNewer(candidate: string, current: string): boolean {
  const a = candidate.split('.').map(Number);
  const b = current.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i]! > b[i]!;
  }
  return false;
}
