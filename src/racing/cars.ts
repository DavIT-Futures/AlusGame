/** Samochody w garażu. Tu najłatwiej dodać nowy: wystarczy dopisać go do listy. */
export type CarShape = 'sport' | 'sedan' | 'offroad' | 'monster' | 'formula';

export interface CarSpec {
  id: string;
  name: string;
  shape: CarShape;
  color: string;
  accent: string;
  /** Cena w monetach. Zero oznacza auto dostępne od początku. */
  price: number;
  /** Prędkość maksymalna w pikselach na sekundę. */
  speed: number;
  accel: number;
  /** Jak dobrze trzyma się drogi i skręca (1 = zwyczajnie). */
  grip: number;
  /** Ile razy mocniejsze od zwykłego auta. Zmniejsza uszkodzenia. */
  armor: number;
  /** Pojemność baku (1 = zwyczajna). */
  tank: number;
  /** Jaką część prędkości zachowuje poza drogą. */
  offroad: number;
}

export const CARS: readonly CarSpec[] = [
  { id: 'rakieta', name: 'Rakieta', shape: 'sport', color: '#e63946', accent: '#ffffff', price: 0, speed: 800, accel: 520, grip: 1, armor: 1, tank: 1, offroad: 0.4 },
  { id: 'taxi', name: 'Taksówka', shape: 'sedan', color: '#ffc21a', accent: '#1d1d1d', price: 0, speed: 750, accel: 480, grip: 1.12, armor: 1.2, tank: 1.3, offroad: 0.45 },
  { id: 'terenowka', name: 'Terenówka', shape: 'offroad', color: '#3f9b4f', accent: '#f1e3b4', price: 0, speed: 710, accel: 500, grip: 1.05, armor: 1.6, tank: 1.15, offroad: 0.75 },
  { id: 'policja', name: 'Policja', shape: 'sedan', color: '#f4f7fb', accent: '#1f4fd8', price: 60, speed: 835, accel: 580, grip: 1.15, armor: 1.3, tank: 1.15, offroad: 0.45 },
  { id: 'monster', name: 'Monster', shape: 'monster', color: '#7b3ff2', accent: '#b8f13a', price: 120, speed: 780, accel: 600, grip: 1.05, armor: 2.6, tank: 1.1, offroad: 0.95 },
  { id: 'formula', name: 'Formuła', shape: 'formula', color: '#0fa3b1', accent: '#ffd166', price: 200, speed: 930, accel: 720, grip: 1.3, armor: 0.75, tank: 0.9, offroad: 0.3 },
];

/** Auta rywali: osobne kolory, żeby gracz łatwo odróżnił swoje. */
export const RIVALS: readonly CarSpec[] = [
  { id: 'rywal-1', name: 'Pomarańczowy', shape: 'sport', color: '#ff8c2b', accent: '#2b2b2b', price: 0, speed: 800, accel: 520, grip: 1.1, armor: 1.2, tank: 1, offroad: 0.5 },
  { id: 'rywal-2', name: 'Różowy', shape: 'sedan', color: '#ff6fb5', accent: '#ffffff', price: 0, speed: 780, accel: 520, grip: 1.1, armor: 1.2, tank: 1, offroad: 0.5 },
  { id: 'rywal-3', name: 'Granatowy', shape: 'offroad', color: '#33437d', accent: '#9fd8ff', price: 0, speed: 760, accel: 520, grip: 1.1, armor: 1.2, tank: 1, offroad: 0.6 },
];
