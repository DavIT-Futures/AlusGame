# Alus Game

Gra, którą wymyślają Aluś i wujek Dawid. Pierwsza gra to Wyścigi: samochody widziane z ukosa, z pagórkami, garażem, tuningiem, przeszkodami, paliwem i uszkodzeniami.

- **Strona projektu:** https://davit-futures.github.io/AlusGame/
- **Aplikacja na Androida:** [najnowszy plik APK](https://github.com/DavIT-Futures/AlusGame/releases/latest/download/AlusGame.apk)
- **Pomysły i autorzy:** Aluś i wujek Dawid
- **Współautor:** [DavIT Futures](https://davit.com.pl/)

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
- `src/racing/carModel.ts`: trójwymiarowe modele aut.
- `src/racing/faceTree.ts`: kolejność rysowania ścianek auta.
- `src/back.ts`: przycisk cofania w telefonie.
- `src/scenes/planes.ts`: mini gra z samolotami na ekranie tytułowym.
- `src/scenes/titleCar.ts` i `src/scenes/explosions.ts`: karabin i auto na ekranie tytułowym oraz wybuchy.
- `src/racing/carGrid.ts`: siatka do wyboru auta.
- `src/racing/tuning.ts`: ulepszenia, ich ceny i kolory lakieru.
- `src/racing/iso.ts`: zamiana miejsca na trasie na punkt na ekranie.
- `src/racing/levels.ts`: poziomy trudności.
- `src/racing/track.ts`: trasy. Nowa trasa to lista punktów albo zakrętów z promieniem.
- `src/racing/customTracks.ts` i `src/scenes/EditorScene.ts`: trasy rysowane w edytorze.
- `src/scenes/DuelScene.ts` i `src/scenes/DuelHudScene.ts`: gra we dwóch na podzielonym ekranie.
- `src/online/room.ts`: pokój do gry na dwóch telefonach, a `src/online/relay.ts` to serwer, który podaje wiadomości między nimi (publiczny MQTT). `src/scenes/OnlineScene.ts` i `src/scenes/OnlineHudScene.ts` to jego ekrany, a `scripts/check-online.mjs` sprawdza połączenie.
- `src/racing/rocket.ts`: lot rakiety. Olej i trafienia są w `src/racing/world.ts`.
- `src/racing/ghost.ts`: duch, czyli zapis najlepszego przejazdu.
- `src/racing/themes.ts`: krajobrazy i ciążenie.
- `src/racing/surfaces.ts`: nawierzchnie i to, jak zmieniają jazdę.
- `src/racing/progress.ts`: monety, rekordy, mistrzostwa i ustawienia.
- `src/racing/features.ts`: pagórki, rampy i skrzyżowania, wyliczane z kształtu trasy, oraz wysokość terenu.
- `src/racing/road.ts`: rysowanie drogi.
- `src/racing/world.ts`: zasady jazdy, przeszkody, rywale, paliwo i uszkodzenia.
- `src/racing/textures.ts`: rysunki przeszkód, ozdób i podłoża.
- `src/i18n.ts`: słownik napisów po angielsku.
- `src/ui.ts`: wspólne napisy i przyciski.
- `src/theme.ts` i `src/links.ts`: kolory, czcionka i adresy linków.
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
