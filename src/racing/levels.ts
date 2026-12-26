export interface Level {
  id: string;
  name: string;
  hint: string;
  /** Jaką część swojej prędkości wykorzystują rywale. */
  rivalPace: number;
  /** Odstęp między przeszkodami na torze, w pikselach. */
  obstacleGap: number;
  /** Na ile sekund jazdy z gazem wystarcza zwykły bak. */
  fuelSeconds: number;
  /** Po ilu sekundach jazdy z pełną prędkością przegrzewa się zwykły silnik. */
  heatSeconds: number;
  damage: number;
  /** Mnożnik nagrody w monetach. */
  reward: number;
}

export const LEVELS: readonly Level[] = [
  { id: 'slaby', name: 'Słaby', hint: 'Wolni rywale, mało przeszkód', rivalPace: 0.7, obstacleGap: 720, fuelSeconds: 60, heatSeconds: 14, damage: 0.35, reward: 1 },
  { id: 'normalny', name: 'Normalny', hint: 'Trzeba uważać na paliwo', rivalPace: 0.86, obstacleGap: 520, fuelSeconds: 38, heatSeconds: 9.5, damage: 0.7, reward: 1.5 },
  { id: 'silny', name: 'Silny', hint: 'Szybcy rywale, dużo przeszkód', rivalPace: 0.98, obstacleGap: 400, fuelSeconds: 28.5, heatSeconds: 7.5, damage: 1.1, reward: 2 },
];
