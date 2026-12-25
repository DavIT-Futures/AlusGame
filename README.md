# Alus Game

Gra, którą wymyśla Aluś. Na razie jest ekran tytułowy, gotowy na pierwszy pomysł.

- **Strona projektu:** https://davit-futures.github.io/AlusGame/
- **Aplikacja na Androida:** [najnowszy plik APK](https://github.com/DavIT-Futures/AlusGame/releases/latest/download/AlusGame.apk)
- **Wydawca:** [DavIT Futures](https://davit.com.pl)

## Uruchomienie na komputerze

Potrzebny jest Node.js 24.

```sh
npm install
npm run dev
```

`npm run site` składa całą stronę projektu w folderze `pages`. `npm run android` przygotowuje projekt w folderze `android`, który potem buduje Gradle (Java 21 i Android SDK).

## Gdzie co jest

- `src/scenes/`: ekrany gry. Teraz jest tam tylko ekran tytułowy.
- `src/theme.ts` i `src/links.ts`: kolory, czcionka i adresy linków.
- `public/mascot.svg`: bohater z ekranu tytułowego.
- `site/`: strona projektu.
- `android/`: aplikacja na Androida (Capacitor).

## Nowa wersja

1. Zmień numer w `package.json` poleceniem `npm version 1.0.1 --no-git-tag-version`.
2. Dopisz zmiany w sekcji „Co nowego" w `site/index.html`.
3. Wyślij zmiany na `main`. GitHub sam zbuduje APK, utworzy wydanie i opublikuje stronę.

## Aktualizacje na Androidzie

Aplikacja przy starcie sprawdza `aktualizacja/latest.json` na stronie projektu i sama pobiera nową wersję gry. Nie trzeba wtedy instalować APK.

Wyjątkiem są zmiany w części androidowej, na przykład nowa wtyczka Capacitora. Trzeba wtedy zwiększyć `nativeVersion` w `package.json`, a aplikacja pokaże przycisk do pobrania nowego APK.

APK podpisuje klucz z sekretu `ANDROID_KEYSTORE` w ustawieniach repo.

Projekt używa [Phaser](https://phaser.io), TypeScript i [Capacitor](https://capacitorjs.com).
