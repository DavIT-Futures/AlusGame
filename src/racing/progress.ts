import { CARS, type CarSpec } from './cars';
import { LEVELS } from './levels';
import { TRACKS } from './track';

/** Monety, kupione auta, wybory i rekordy, zapamiętane w telefonie. */
interface Progress {
  coins: number;
  owned: string[];
  car: string;
  level: string;
  track: string;
  /** Najlepszy czas w sekundach dla pary „tor/poziom”. */
  best: Record<string, number>;
  muted: boolean;
}

const KEY = 'alusgame.wyscigi';

function load(): Progress {
  const fresh: Progress = {
    coins: 0, owned: [], car: CARS[0]!.id, level: LEVELS[0]!.id, track: TRACKS[0]!.id, best: {}, muted: false,
  };
  try {
    return { ...fresh, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Progress>) };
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

export const isOwned = (car: CarSpec) => car.price === 0 || progress.owned.includes(car.id);
export const chosenCar = () => {
  const car = find(CARS, progress.car);
  return isOwned(car) ? car : CARS[0]!;
};
export const chosenLevel = () => find(LEVELS, progress.level);
export const chosenTrack = () => find(TRACKS, progress.track);
export const recordKey = () => `${chosenTrack().id}/${chosenLevel().id}`;

export function buy(car: CarSpec): boolean {
  if (isOwned(car) || progress.coins < car.price) return false;
  progress.coins -= car.price;
  progress.owned.push(car.id);
  save();
  return true;
}
