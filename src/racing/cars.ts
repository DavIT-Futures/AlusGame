/** Samochody w garażu. Tu najłatwiej dodać nowy: wystarczy dopisać go do listy. Kształty są w carModel.ts. */
export type CarShape =
  | 'sedan' | 'hatch' | 'bus' | 'sport' | 'muscle' | 'super' | 'suv' | 'pickup' | 'buggy' | 'monster'
  | 'police' | 'ambulance' | 'firetruck' | 'kart' | 'rally' | 'formula'
  | 'limo' | 'icecream' | 'hotdog' | 'tractor' | 'tank' | 'truck' | 'dragster' | 'jet';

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
  /** Jaką część prędkości zachowuje poza drogą. Pomaga też na szutrze, śniegu i piasku. */
  offroad: number;
  /** Jak długo silnik wytrzymuje pełną prędkość (1 = zwyczajnie). */
  cooling: number;
  /** Tego auta nie da się kupić. Dostaje się je za tyle wygranych wyścigów mistrzostw z rzędu. */
  wins?: number;
  /** Potrafi unosić się nad drogą i ma działko. */
  flies?: true;
}

export const CARS: readonly CarSpec[] = [
  { id: 'taxi', name: 'Taksówka', shape: 'sedan', color: '#ffc21a', accent: '#1d1d1d', price: 0, speed: 750, accel: 480, grip: 1.12, armor: 1.2, tank: 1.3, offroad: 0.45, cooling: 1.15 },
  { id: 'maluch', name: 'Maluszek', shape: 'hatch', color: '#58b7f0', accent: '#ffffff', price: 0, speed: 720, accel: 560, grip: 1.2, armor: 0.9, tank: 1.1, offroad: 0.5, cooling: 1 },
  { id: 'autobus', name: 'Autobus', shape: 'bus', color: '#f08a24', accent: '#ffffff', price: 50, speed: 700, accel: 420, grip: 0.95, armor: 2.4, tank: 1.7, offroad: 0.45, cooling: 1.3 },
  { id: 'rakieta', name: 'Rakieta', shape: 'sport', color: '#e63946', accent: '#ffffff', price: 0, speed: 800, accel: 520, grip: 1, armor: 1, tank: 1, offroad: 0.4, cooling: 1 },
  { id: 'byk', name: 'Byk', shape: 'muscle', color: '#2f7d4f', accent: '#f4f4f4', price: 70, speed: 850, accel: 640, grip: 0.92, armor: 1.3, tank: 0.9, offroad: 0.4, cooling: 0.85 },
  { id: 'blyskawica', name: 'Błyskawica', shape: 'super', color: '#ffd21f', accent: '#20232b', price: 150, speed: 900, accel: 680, grip: 1.18, armor: 0.9, tank: 0.95, offroad: 0.32, cooling: 0.9 },
  { id: 'terenowka', name: 'Terenówka', shape: 'suv', color: '#3f9b4f', accent: '#f1e3b4', price: 0, speed: 710, accel: 500, grip: 1.05, armor: 1.6, tank: 1.15, offroad: 0.75, cooling: 1.2 },
  { id: 'pickup', name: 'Pikap', shape: 'pickup', color: '#b5532a', accent: '#f3e2c7', price: 50, speed: 740, accel: 520, grip: 1.05, armor: 1.7, tank: 1.25, offroad: 0.8, cooling: 1 },
  { id: 'buggy', name: 'Buggy', shape: 'buggy', color: '#ff8c2b', accent: '#23262d', price: 80, speed: 770, accel: 660, grip: 1.15, armor: 1, tank: 1, offroad: 0.92, cooling: 1 },
  { id: 'monster', name: 'Monster', shape: 'monster', color: '#7b3ff2', accent: '#b8f13a', price: 120, speed: 780, accel: 600, grip: 1.05, armor: 2.6, tank: 1.1, offroad: 0.95, cooling: 1.15 },
  { id: 'policja', name: 'Policja', shape: 'police', color: '#f4f7fb', accent: '#1f4fd8', price: 60, speed: 835, accel: 580, grip: 1.15, armor: 1.3, tank: 1.15, offroad: 0.45, cooling: 1.1 },
  { id: 'karetka', name: 'Karetka', shape: 'ambulance', color: '#f7f7f7', accent: '#e02f3a', price: 90, speed: 790, accel: 560, grip: 1.08, armor: 1.8, tank: 1.3, offroad: 0.55, cooling: 1 },
  { id: 'straz', name: 'Straż pożarna', shape: 'firetruck', color: '#d92b2b', accent: '#f2f2f2', price: 130, speed: 760, accel: 520, grip: 1.05, armor: 2.8, tank: 1.6, offroad: 0.6, cooling: 1.3 },
  { id: 'gokart', name: 'Gokart', shape: 'kart', color: '#2fb8c9', accent: '#ffd166', price: 40, speed: 760, accel: 720, grip: 1.35, armor: 0.65, tank: 0.75, offroad: 0.35, cooling: 1.1 },
  { id: 'rajdowka', name: 'Rajdówka', shape: 'rally', color: '#2456c9', accent: '#ffd21f', price: 110, speed: 840, accel: 640, grip: 1.25, armor: 1.3, tank: 1.05, offroad: 0.8, cooling: 1 },
  { id: 'formula', name: 'Formuła', shape: 'formula', color: '#0fa3b1', accent: '#ffd166', price: 200, speed: 930, accel: 720, grip: 1.3, armor: 0.75, tank: 0.9, offroad: 0.3, cooling: 0.9 },
  { id: 'lody', name: 'Lodziarnia', shape: 'icecream', color: '#ff9ecb', accent: '#fff3d6', price: 40, speed: 730, accel: 500, grip: 1.1, armor: 1.5, tank: 1.4, offroad: 0.5, cooling: 1.5 },
  { id: 'traktor', name: 'Traktor', shape: 'tractor', color: '#3f9b4f', accent: '#ffd21f', price: 60, speed: 700, accel: 700, grip: 1.25, armor: 2.2, tank: 1.6, offroad: 1, cooling: 1.2 },
  { id: 'hotdog', name: 'Hot dog', shape: 'hotdog', color: '#c8452c', accent: '#f0b865', price: 70, speed: 780, accel: 580, grip: 1.1, armor: 1.3, tank: 1.2, offroad: 0.5, cooling: 1.1 },
  { id: 'limuzyna', name: 'Limuzyna', shape: 'limo', color: '#23262d', accent: '#ffd166', price: 100, speed: 850, accel: 560, grip: 1, armor: 1.7, tank: 1.5, offroad: 0.4, cooling: 1.2 },
  { id: 'ciezarowka', name: 'Ciężarówka', shape: 'truck', color: '#2456c9', accent: '#ff8c2b', price: 120, speed: 800, accel: 480, grip: 1.05, armor: 3, tank: 2, offroad: 0.6, cooling: 1.2 },
  { id: 'dragster', name: 'Dragster', shape: 'dragster', color: '#7b3ff2', accent: '#ffd21f', price: 160, speed: 920, accel: 900, grip: 0.95, armor: 0.9, tank: 0.8, offroad: 0.3, cooling: 0.8 },
  { id: 'czolg', name: 'Czołg', shape: 'tank', color: '#5f7a3a', accent: '#c9d6a0', price: 180, speed: 760, accel: 560, grip: 1.3, armor: 4, tank: 1.5, offroad: 1, cooling: 1.3 },
  { id: 'odrzutowiec', name: 'Odrzutowiec', shape: 'jet', color: '#f4f7fb', accent: '#e63946', price: 0, wins: 10, speed: 960, accel: 780, grip: 1.15, armor: 0.9, tank: 1, offroad: 0.4, cooling: 0.95, flies: true },
];

/** Auta rywali: osobne kolory, żeby gracz łatwo odróżnił swoje. */
export const RIVALS: readonly CarSpec[] = [
  { id: 'rywal-1', name: 'Pomarańczowy', shape: 'sport', color: '#ff8c2b', accent: '#2b2b2b', price: 0, speed: 800, accel: 520, grip: 1.1, armor: 1.2, tank: 1, offroad: 0.5, cooling: 1 },
  { id: 'rywal-2', name: 'Różowy', shape: 'hatch', color: '#ff6fb5', accent: '#ffffff', price: 0, speed: 780, accel: 520, grip: 1.1, armor: 1.2, tank: 1, offroad: 0.5, cooling: 1 },
  { id: 'rywal-3', name: 'Granatowy', shape: 'suv', color: '#33437d', accent: '#9fd8ff', price: 0, speed: 760, accel: 520, grip: 1.1, armor: 1.2, tank: 1, offroad: 0.6, cooling: 1 },
];
