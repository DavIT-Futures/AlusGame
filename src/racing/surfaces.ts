import type { CarSpec } from './cars';

/** Nawierzchnie. Od nich zależy przyczepność, prędkość i przyspieszenie. */
export interface Surface {
  name: string;
  /** Przyczepność (1 = asfalt, mniej = auto bardziej się ślizga). */
  grip: number;
  /** Jaka część prędkości maksymalnej jest możliwa. */
  speed: number;
  accel: number;
  road: string;
  /** Kolory kamyków, grudek i smug na drodze. Asfalt ma tylko delikatne kropki. */
  specks: readonly [string, string];
  /** Kolor koleiny i śladów opon. */
  rut: string;
  /** Czy droga ma krawężniki i namalowaną linię. */
  paved: boolean;
  /** Pobocze dróg bez krawężników. */
  edge: string;
  /** Kurz lub śnieg spod kół. */
  dust: string | null;
}

export const SURFACES = {
  asfalt: { name: 'Asfalt', grip: 1, speed: 1, accel: 1, road: '#565b66', specks: ['#5f6470', '#4e535d'], rut: '#15151a', paved: true, edge: '#ffffff', dust: null },
  szuter: { name: 'Szuter', grip: 0.68, speed: 0.95, accel: 0.88, road: '#a39a8b', specks: ['#c4bcae', '#7f776a'], rut: '#6b6357', paved: false, edge: '#7d7466', dust: '#cfc6b6' },
  ziemia: { name: 'Ziemia', grip: 0.78, speed: 0.92, accel: 0.9, road: '#9a6b42', specks: ['#b07f53', '#7c5433'], rut: '#5d3d23', paved: false, edge: '#6f4a2b', dust: '#b98d63' },
  bloto: { name: 'Błoto', grip: 0.55, speed: 0.86, accel: 0.75, road: '#6b4a30', specks: ['#836045', '#4a3220'], rut: '#38251a', paved: false, edge: '#4a3423', dust: '#5a3d28' },
  piasek: { name: 'Piasek', grip: 0.72, speed: 0.87, accel: 0.74, road: '#d9a95c', specks: ['#ebc27c', '#b98a42'], rut: '#a3763a', paved: false, edge: '#b58a48', dust: '#f3d596' },
  snieg: { name: 'Śnieg', grip: 0.48, speed: 0.92, accel: 0.78, road: '#c3d5e6', specks: ['#ffffff', '#a7bfd6'], rut: '#8ba6c0', paved: false, edge: '#93aec8', dust: '#ffffff' },
  lod: { name: 'Lód', grip: 0.3, speed: 1, accel: 0.62, road: '#8fd0ea', specks: ['#d9f4ff', '#6db7d6'], rut: '#e9f9ff', paved: false, edge: '#5a9dbd', dust: '#e9f9ff' },
  pyl: { name: 'Księżycowy pył', grip: 0.75, speed: 0.95, accel: 0.9, road: '#6d7286', specks: ['#8a90a5', '#535869'], rut: '#444958', paved: false, edge: '#4d5263', dust: '#d5d9e6' },
  zuzel: { name: 'Żużel', grip: 0.62, speed: 0.96, accel: 0.92, road: '#857370', specks: ['#a08c88', '#5c4b49'], rut: '#2a2020', paved: false, edge: '#241a1a', dust: '#8a6f69' },
} satisfies Record<string, Surface>;
export type SurfaceId = keyof typeof SURFACES;

/** Jak dane auto radzi sobie na nawierzchni. Terenowe mniej tracą poza asfaltem. */
export function handling(surface: Surface, spec: CarSpec): { grip: number; speed: number; accel: number } {
  const loss = 1.3 - 0.8 * spec.offroad;
  const adjust = (value: number) => 1 - (1 - value) * loss;
  return { grip: adjust(surface.grip), speed: adjust(surface.speed), accel: adjust(surface.accel) };
}
