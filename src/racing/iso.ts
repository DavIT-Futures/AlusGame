/**
 * Rzut izometryczny jak w starych grach na Amigę: świat obrócony o 45 stopni i widziany z ukosa.
 * Zasady gry liczą się na płaskiej mapie, a ten plik zamienia miejsca na mapie na miejsca na ekranie.
 */
export const TILT = 0.6;
/** O ile pikseli w górę ekranu przesuwa jeden piksel wysokości. */
export const RISE = 0.8;
export const TURN = Math.PI / 4;
const DIAGONAL = Math.SQRT1_2;

export interface ScreenPoint {
  x: number;
  y: number;
}

export function project(x: number, y: number, z = 0): ScreenPoint {
  return { x: (x - y) * DIAGONAL, y: (x + y) * DIAGONAL * TILT - z * RISE };
}

/** Odwrotność rzutu dla punktu na ziemi: z ekranu na mapę. */
export function unproject(x: number, y: number): ScreenPoint {
  return { x: (y / TILT + x) * DIAGONAL, y: (y / TILT - x) * DIAGONAL };
}

/** Rozjaśnia (powyżej 1) albo przyciemnia kolor. */
export function shade(color: number, light: number): number {
  const channel = (shift: number) => Math.max(0, Math.min(255, Math.round(((color >> shift) & 255) * light)));
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

export const toNumber = (css: string): number => parseInt(css.slice(1), 16);
export const toCss = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
