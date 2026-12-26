/** Krajobraz wokół drogi. Kilka tras może mieć ten sam krajobraz. */
export interface Theme {
  /** Ciążenie (1 = zwyczajne). Im mniejsze, tym dłuższe skoki. */
  gravity: number;
  ground: string;
  groundSpot: string;
  /** Krzaki albo zaspy przy drodze: cień, środek i światło. */
  bush: readonly [string, string, string];
  decor: 'tree' | 'cactus' | 'pine' | 'autumn' | 'crater' | 'lava' | 'house' | 'palm' | 'hay';
}

const theme = (t: Partial<Theme> & Omit<Theme, 'gravity'>): Theme => ({ gravity: 1, ...t });

export const THEMES = {
  laka: theme({ ground: '#63b54a', groundSpot: '#57a63f', decor: 'tree', bush: ['#2f7d32', '#4aa545', '#86d66c'] }),
  pustynia: theme({ ground: '#e9c275', groundSpot: '#deb363', decor: 'cactus', bush: ['#8a6a34', '#b48d4a', '#d9b873'] }),
  zima: theme({ ground: '#eaf3fb', groundSpot: '#d9e8f5', decor: 'pine', bush: ['#a9c3dc', '#dfeaf5', '#ffffff'] }),
  jesien: theme({ ground: '#c9a24a', groundSpot: '#bb9240', decor: 'autumn', bush: ['#8f3d17', '#c9651f', '#f0a347'] }),
  miasto: theme({ ground: '#3b4a63', groundSpot: '#344259', decor: 'house', bush: ['#22543f', '#2f7a57', '#55a87c'] }),
  wulkan: theme({ ground: '#4a3535', groundSpot: '#5a3b38', decor: 'lava', bush: ['#2b1f20', '#453232', '#7a4a3a'] }),
  plaza: theme({ ground: '#f2d694', groundSpot: '#e8c97f', decor: 'palm', bush: ['#4d8a3a', '#74b04f', '#b3d977'] }),
  farma: theme({ ground: '#8fae3f', groundSpot: '#7f9d34', decor: 'hay', bush: ['#4f7a22', '#76a532', '#b9d45c'] }),
  ksiezyc: theme({ gravity: 0.55, ground: '#a9adbb', groundSpot: '#9a9eae', decor: 'crater', bush: ['#7b8092', '#a2a7b7', '#d5d9e4'] }),
} satisfies Record<string, Theme>;
export type ThemeId = keyof typeof THEMES;
