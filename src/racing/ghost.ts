/** Co ile sekund przejazd zapisuje miejsce auta. */
export const TRAIL_STEP = 0.1;
/** Liczby na jeden punkt przejazdu: x, y, wysokość i kąt w setnych radiana. */
const SIZE = 4;

/** Najlepszy przejazd na danej trasie i poziomie. */
export interface Ghost {
  time: number;
  /** Identyfikator auta z tamtego przejazdu. */
  car: string;
  trail: number[];
}

export interface GhostPlace {
  x: number;
  y: number;
  z: number;
  angle: number;
  pitch: number;
}

/** Każdy przejazd leży osobno, żeby zwykły zapis postępów był mały i szybki. */
const key = (record: string) => `alusgame.duch/${record}`;

export function loadGhost(record: string): Ghost | null {
  try {
    return JSON.parse(localStorage.getItem(key(record)) ?? 'null') as Ghost | null;
  } catch {
    return null;
  }
}

export function saveGhost(record: string, ghost: Ghost): void {
  try {
    localStorage.setItem(key(record), JSON.stringify(ghost));
  } catch {
    // Brak miejsca albo blokada zapisu. Gra działa dalej, tylko bez tego ducha.
  }
}

/** Usuwa przejazdy z trasy, która się zmieniła. */
export function forgetGhosts(track: string): void {
  try {
    for (const name of Object.keys(localStorage)) if (name.startsWith(key(`${track}/`))) localStorage.removeItem(name);
  } catch {
    // Bez dostępu do pamięci nie ma też czego usuwać.
  }
}

export function addToTrail(trail: number[], { x, y, z, angle }: Omit<GhostPlace, 'pitch'>): void {
  trail.push(Math.round(x), Math.round(y), Math.round(z), Math.round(angle * 100));
}

/** Gdzie duch był w danej chwili wyścigu. Null, gdy już dojechał. */
export function ghostAt({ trail }: Ghost, time: number): GhostPlace | null {
  const at = Math.max(0, time) / TRAIL_STEP;
  const i = Math.floor(at) * SIZE;
  if (i + SIZE * 2 > trail.length) return null;
  const t = at - Math.floor(at);
  const [x0, y0, z0, a0, x1, y1, z1, a1] = trail.slice(i, i + SIZE * 2) as [number, number, number, number, number, number, number, number];
  const turn = Math.atan2(Math.sin((a1 - a0) / 100), Math.cos((a1 - a0) / 100));
  const moved = Math.hypot(x1 - x0, y1 - y0);
  return {
    x: x0 + (x1 - x0) * t,
    y: y0 + (y1 - y0) * t,
    z: z0 + (z1 - z0) * t,
    angle: a0 / 100 + turn * t,
    pitch: Math.max(-0.6, Math.min(0.6, Math.atan2(z1 - z0, Math.max(30, moved)))),
  };
}
