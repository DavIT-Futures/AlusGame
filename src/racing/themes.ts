/** Krajobraz wokół drogi. Kilka tras może mieć ten sam krajobraz. */
export interface Theme {
  /** Ciążenie (1 = zwyczajne). Im mniejsze, tym dłuższe skoki. */
  gravity: number;
  ground: string;
  groundSpot: string;
  decor: 'tree' | 'cactus' | 'pine' | 'autumn' | 'crater' | 'lava' | 'house' | 'palm' | 'hay';
}

const theme = (t: Partial<Theme> & Omit<Theme, 'gravity'>): Theme => ({ gravity: 1, ...t });

export const THEMES = {
  laka: theme({ ground: '#63b54a', groundSpot: '#57a63f', decor: 'tree' }),
  pustynia: theme({ ground: '#e9c275', groundSpot: '#deb363', decor: 'cactus' }),
  zima: theme({ ground: '#eaf3fb', groundSpot: '#d9e8f5', decor: 'pine' }),
  jesien: theme({ ground: '#c9a24a', groundSpot: '#bb9240', decor: 'autumn' }),
  miasto: theme({ ground: '#3b4a63', groundSpot: '#344259', decor: 'house' }),
  wulkan: theme({ ground: '#4a3535', groundSpot: '#5a3b38', decor: 'lava' }),
  plaza: theme({ ground: '#f2d694', groundSpot: '#e8c97f', decor: 'palm' }),
  farma: theme({ ground: '#8fae3f', groundSpot: '#7f9d34', decor: 'hay' }),
  ksiezyc: theme({ gravity: 0.55, ground: '#a9adbb', groundSpot: '#9a9eae', decor: 'crater' }),
} satisfies Record<string, Theme>;
export type ThemeId = keyof typeof THEMES;
