# AlusGame

Pierwsza gra Alusia. Na razie to pusty projekt, gotowy na pierwszy pomysł.

**Strona projektu:** https://davit-futures.github.io/AlusGame/

## Uruchomienie na komputerze

Potrzebny jest Node.js 22.

```sh
npm install
npm run dev
```

`npm run build` tworzy gotową stronę w folderze `dist`.

## Gdzie co jest

- `src/main.ts`: ustawienia gry.
- `src/scenes/`: ekrany gry. Teraz jest tam tylko pusty ekran startowy.
- `public/`: ikona i pliki, które trafiają na stronę bez zmian.

Projekt używa [Phaser](https://phaser.io) i TypeScript. Po zmianie na gałęzi `main` strona publikuje się sama.
