export const PROJECT_URL = 'https://davit-futures.github.io/AlusGame/';
export const PUBLISHER_URL = 'https://davit.com.pl';
export const APK_URL = 'https://github.com/DavIT-Futures/AlusGame/releases/latest/download/AlusGame.apk';
/** Opis najnowszej wersji, tworzony przez scripts/build-site.mjs. Zmienna służy tylko do testów. */
export const UPDATE_URL: string = import.meta.env.VITE_UPDATE_URL ?? `${PROJECT_URL}aktualizacja/latest.json`;
