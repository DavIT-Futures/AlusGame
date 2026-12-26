# Alus Game

Gra, którą wymyśla Aluś. Pierwsza gra to Wyścigi: samochody 2D widziane z góry, z garażem, przeszkodami, paliwem i uszkodzeniami.

- **Strona projektu:** https://davit-futures.github.io/AlusGame/
- **Aplikacja na Androida:** [najnowszy plik APK](https://github.com/DavIT-Futures/AlusGame/releases/latest/download/AlusGame.apk)
- **Autor:** Aluś

## Uruchomienie na komputerze

Potrzebny jest Node.js 24.

```sh
npm install
npm run dev
```

`npm run site` składa całą stronę projektu w folderze `pages`. `npm run android` przygotowuje projekt w folderze `android`, który potem buduje Gradle (Java 21 i Android SDK).

## Gdzie co jest

- `src/scenes/`: ekrany: tytułowy, garaż, wyścig oraz liczniki z przyciskami.
- `src/racing/cars.ts`: lista aut i ich cechy.
- `src/racing/levels.ts`: poziomy trudności.
- `src/racing/track.ts`: trasy. Nowa trasa to lista punktów albo zakrętów z promieniem.
- `src/racing/themes.ts`: krajobrazy i ciążenie.
- `src/racing/surfaces.ts`: nawierzchnie i to, jak zmieniają jazdę.
- `src/racing/progress.ts`: monety, rekordy i mistrzostwa.
- `src/racing/features.ts`: skocznie, rowy, rampy i skrzyżowania, wyliczane z kształtu trasy.
- `src/racing/world.ts`: zasady jazdy, przeszkody, rywale, paliwo i uszkodzenia.
- `src/racing/textures.ts`: rysunki aut, drogi i przeszkód.
- `src/ui.ts`: wspólne napisy i przyciski.
- `src/theme.ts` i `src/links.ts`: kolory, czcionka i adresy linków.
- `public/mascot.svg`: bohater z ekranu tytułowego.
- `site/`: strona projektu.
- `android/`: aplikacja na Androida (Capacitor).

## Nowa wersja

1. Zmień numer w `package.json` poleceniem `npm version 1.0.1 --no-git-tag-version`.
2. Dopisz zmiany w sekcji „Co nowego" w `site/index.html`.
3. Wyślij zmiany na `main`. GitHub sam opublikuje stronę z grą, a w tle zbuduje APK i utworzy wydanie.

## Aktualizacje na Androidzie

Aplikacja przy starcie sprawdza `aktualizacja/latest.json` na stronie projektu i sama pobiera nową wersję gry. Nie trzeba wtedy instalować APK.

Wyjątkiem są zmiany w części androidowej, na przykład nowa wtyczka Capacitora. Trzeba wtedy zwiększyć `nativeVersion` w `package.json`, a aplikacja pokaże przycisk do pobrania nowego APK.

APK podpisuje klucz z sekretu `ANDROID_KEYSTORE` w ustawieniach repo.

Projekt używa [Phaser](https://phaser.io), TypeScript i [Capacitor](https://capacitorjs.com).
