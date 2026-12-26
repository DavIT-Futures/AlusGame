import type { CarSpec } from './cars';

/** Ulepszenia kupowane za monety. */
export type UpgradeId = 'speed' | 'accel' | 'grip' | 'armor' | 'tank' | 'cooling';
export type Tuning = Partial<Record<UpgradeId, number>>;

export const UPGRADES: readonly { id: UpgradeId; name: string; effect: string; step: number }[] = [
  { id: 'speed', name: 'Silnik', effect: 'większa prędkość', step: 0.04 },
  { id: 'accel', name: 'Turbo', effect: 'lepsze przyspieszenie', step: 0.12 },
  { id: 'grip', name: 'Opony', effect: 'lepsza przyczepność', step: 0.09 },
  { id: 'armor', name: 'Pancerz', effect: 'mniej uszkodzeń', step: 0.25 },
  { id: 'tank', name: 'Bak', effect: 'więcej paliwa', step: 0.18 },
  { id: 'cooling', name: 'Chłodnica', effect: 'silnik wolniej się grzeje', step: 0.25 },
];

/** Cena pierwszego, drugiego i trzeciego poziomu. */
export const UPGRADE_PRICES = [30, 60, 100];

export const PAINTS = ['#e63946', '#ff8c2b', '#ffd21f', '#3f9b4f', '#58b7f0', '#2456c9', '#7b3ff2', '#ff6fb5', '#f4f7fb', '#30343f'];

export function tuned(car: CarSpec, tuning: Tuning): CarSpec {
  const result = { ...car };
  for (const { id, step } of UPGRADES) result[id] *= 1 + step * (tuning[id] ?? 0);
  return result;
}
