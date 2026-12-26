import { CARS, type CarSpec } from './cars';
import { forgetGhosts } from './ghost';
import { LEVELS, type Level } from './levels';
import { customSpec, SLOTS, type CustomTrack } from './customTracks';
import { TRACKS, type TrackSpec } from './track';
import { PAINTS, tuned, UPGRADE_PRICES, type Tuning } from './tuning';

/** Ustawienia z ekranu opcji. */
export interface Settings {
  language: 'pl' | 'en';
  units: 'kmh' | 'mph';
  tempo: 'slow' | 'normal' | 'fast';
  vibration: boolean;
  ghost: boolean;
}

/** Ile razy szybciej niż w rzeczywistości toczy się wyścig. */
export const TEMPO: Record<Settings['tempo'], number> = { slow: 0.95, normal: 1.17, fast: 1.4 };

/** Monety, kupione auta, wybory i rekordy, zapamiętane w telefonie. */
interface Progress extends Settings {
  coins: number;
  owned: string[];
  car: string;
  level: string;
  track: string;
  /** Najlepszy czas w sekundach dla pary „tor/poziom”. */
  best: Record<string, number>;
  muted: boolean;
  /** Jeden wyścig, mistrzostwa albo gra we dwóch: na jednym telefonie lub przez internet. */
  mode: 'single' | 'cup' | 'duel' | 'online';
  /** Auto drugiego gracza. */
  secondCar: string;
  cup: Cup | null;
  /** Wygrane wyścigi mistrzostw z rzędu, także z kolejnych mistrzostw. */
  streak: number;
  /** Kupione ulepszenia i wybrane kolory, osobno dla każdego auta. */
  tuning: Record<string, Tuning>;
  paint: Record<string, string>;
  /** Najwięcej samolotów zestrzelonych za jednym razem na ekranie tytułowym. */
  planes: number;
  /** Trasy z edytora. Puste miejsce to null. */
  custom: (CustomTrack | null)[];
}

/** Trwające lub skończone mistrzostwa: wszystkie trasy po kolei. */
export interface Cup {
  level: string;
  /** Ile wyścigów już się odbyło. */
  race: number;
  /** Punkty: najpierw gracz, potem rywale w kolejności z listy RIVALS. */
  points: number[];
}

export const CUP_POINTS = [10, 6, 3, 1];

const KEY = 'alusgame.wyscigi';

/** Do wersji 1.19.0 odrzutowiec był na sprzedaż za 250 monet. Teraz trzeba go wygrać, więc wracają monety za auto i tuning. */
function takeBackJet(saved: Partial<Progress>): void {
  const jet = 'odrzutowiec';
  if (saved.streak !== undefined || !saved.owned?.includes(jet)) return;
  const upgrades = Object.values(saved.tuning?.[jet] ?? {});
  const spent = upgrades.flatMap((level) => UPGRADE_PRICES.slice(0, level)).reduce((sum, price) => sum + price, 250);
  saved.coins = (saved.coins ?? 0) + spent;
  saved.owned = saved.owned.filter((id) => id !== jet);
  delete saved.tuning?.[jet];
}

function load(): Progress {
  const fresh: Progress = {
    coins: 0, owned: [], car: CARS[0]!.id, level: LEVELS[0]!.id, track: TRACKS[0]!.id, best: {}, muted: false,
    mode: 'single', secondCar: CARS[1]!.id, cup: null, streak: 0, tuning: {}, paint: {}, planes: 0, custom: [],
    language: 'pl', units: 'kmh', tempo: 'normal', vibration: true, ghost: true,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Progress>;
    takeBackJet(saved);
    return { ...fresh, ...saved };
  } catch {
    return fresh;
  }
}

export const progress = load();

export function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Przeglądarka może blokować zapis. Gra ma wtedy działać dalej, tylko bez pamiętania.
  }
}

const find = <T extends { id: string }>(list: readonly T[], id: string): T => list.find((x) => x.id === id) ?? list[0]!;

export const isOwned = (car: CarSpec) => (car.price === 0 && !car.wins) || progress.owned.includes(car.id);
/** Auto gracza z jego kolorem i ulepszeniami. */
export function myCar(car: CarSpec): CarSpec {
  return tuned({ ...car, color: progress.paint[car.id] ?? car.color }, progress.tuning[car.id] ?? {});
}
/** Wybrane auto w wersji z salonu, czyli wpis z listy CARS. */
export const chosenModel = () => {
  const car = find(CARS, progress.car);
  return isOwned(car) ? car : CARS[0]!;
};
export const chosenCar = () => myCar(chosenModel());
export const secondModel = () => {
  const car = find(CARS, progress.secondCar);
  return isOwned(car) ? car : CARS[1]!;
};
/** Auto drugiego gracza. Gdy obaj wybrali to samo, dostaje inny kolor, żeby się nie pomylić. */
export function secondCar(): CarSpec {
  const car = myCar(secondModel());
  if (secondModel() !== chosenModel()) return car;
  return { ...car, color: PAINTS.find((paint) => paint !== car.color)! };
}
const activeCup = () => (progress.mode === 'cup' ? progress.cup : null);
export const chosenLevel = () => find(LEVELS, activeCup()?.level ?? progress.level);
export const chosenTrack = () => {
  const cup = activeCup();
  return cup ? TRACKS[Math.min(cup.race, TRACKS.length - 1)]! : find(allTracks(), progress.track);
};
/** Trasy z edytora po kolei. Null oznacza miejsce puste albo trasę niedokończoną. */
export const customTracks = (): (TrackSpec | null)[] => Array.from({ length: SLOTS }, (_, slot) => customSpec(slot, progress.custom[slot]));
export const allTracks = (): TrackSpec[] => [...TRACKS, ...customTracks().filter((spec) => spec !== null)];

/** Wybiera następną albo poprzednią trasę z listy, w kółko. */
export function changeTrack(step: number): void {
  const tracks = allTracks();
  progress.track = tracks[(tracks.indexOf(tracks.find((track) => track.id === progress.track) ?? tracks[0]!) + step + tracks.length) % tracks.length]!.id;
  save();
}

export function forgetRecords(track: string): void {
  for (const key of Object.keys(progress.best)) if (key.startsWith(`${track}/`)) delete progress.best[key];
  forgetGhosts(track);
}

export const isCupOver = (cup: Cup) => cup.race >= TRACKS.length;

export function startCup(level: Level): void {
  progress.cup = { level: level.id, race: 0, points: [0, 0, 0, 0] };
  save();
}

/** Dopisuje punkty po wyścigu. Kolejność to numery aut: 0 to gracz, dalej rywale. Zwraca auto zdobyte w nagrodę. */
export function scoreCup(ranking: readonly number[]): CarSpec | null {
  const { cup } = progress;
  if (!cup || isCupOver(cup)) return null;
  ranking.forEach((car, place) => (cup.points[car]! += CUP_POINTS[place] ?? 0));
  cup.race++;
  if (isCupOver(cup)) progress.coins += cupPrize(cup);
  progress.streak = ranking[0] === 0 ? progress.streak + 1 : 0;
  const reward = CARS.find((car) => car.wins && !isOwned(car) && progress.streak >= car.wins) ?? null;
  if (reward) progress.owned.push(reward.id);
  save();
  return reward;
}

/** Rozbite auto, brak paliwa albo wyjście w trakcie wyścigu mistrzostw przerywa serię wygranych. */
export function breakStreak(): void {
  if (progress.mode !== 'cup' || !progress.streak) return;
  progress.streak = 0;
  save();
}

export function cupPlace(cup: Cup): number {
  return cup.points.filter((points) => points > cup.points[0]!).length + 1;
}

export function cupPrize(cup: Cup): number {
  return Math.round([200, 120, 60, 30][cupPlace(cup) - 1]! * find(LEVELS, cup.level).reward);
}
export const tempo = () => TEMPO[progress.tempo];
/** Czas na zegarze przy normalnym tempie. Dzięki temu rekordy z różnych temp można porównać. */
export const clock = (time: number) => time / TEMPO.normal;
/** Prędkość do pokazania na liczniku, w wybranych jednostkach. */
export const shownSpeed = (speed: number) => Math.round(speed * (progress.units === 'mph' ? 0.155 : 0.25));

export const recordKey = () => `${chosenTrack().id}/${chosenLevel().id}`;

export function buy(car: CarSpec): boolean {
  if (isOwned(car) || car.wins || progress.coins < car.price) return false;
  progress.coins -= car.price;
  progress.owned.push(car.id);
  save();
  return true;
}
