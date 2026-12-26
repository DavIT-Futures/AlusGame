/** Wygląd i zachowanie nawierzchni. Kilka tras może mieć ten sam krajobraz. */
export interface Theme {
  /** Przyczepność (1 = asfalt, mniej = ślisko). */
  grip: number;
  /** Ciążenie (1 = zwyczajne). Im mniejsze, tym dłuższe skoki. */
  gravity: number;
  ground: string;
  groundSpot: string;
  road: string;
  line: string;
  decor: 'tree' | 'cactus' | 'pine' | 'autumn' | 'crater' | 'lava' | 'house';
}

const theme = (t: Partial<Theme> & Omit<Theme, 'grip' | 'gravity'>): Theme => ({ grip: 1, gravity: 1, ...t });

export const THEMES = {
  laka: theme({ ground: '#63b54a', groundSpot: '#57a63f', road: '#565b66', line: '#f5f5f5', decor: 'tree' }),
  pustynia: theme({ grip: 0.85, ground: '#e9c275', groundSpot: '#deb363', road: '#8a6f5a', line: '#ffe9b8', decor: 'cactus' }),
  zima: theme({ grip: 0.5, ground: '#eaf3fb', groundSpot: '#d9e8f5', road: '#8fa6bd', line: '#ffffff', decor: 'pine' }),
  jesien: theme({ ground: '#c9a24a', groundSpot: '#bb9240', road: '#5d5a60', line: '#fff3d6', decor: 'autumn' }),
  miasto: theme({ ground: '#3b4a63', groundSpot: '#344259', road: '#23272f', line: '#ffd166', decor: 'house' }),
  wulkan: theme({ grip: 0.9, ground: '#4a3535', groundSpot: '#5a3b38', road: '#77706f', line: '#ffb347', decor: 'lava' }),
  ksiezyc: theme({ grip: 0.8, gravity: 0.55, ground: '#a9adbb', groundSpot: '#9a9eae', road: '#5b6072', line: '#e8f1ff', decor: 'crater' }),
} satisfies Record<string, Theme>;
