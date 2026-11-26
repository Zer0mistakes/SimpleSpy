export type ThemeId =
  | 'catppuccin'
  | 'tokyonight'
  | 'gruvbox'
  | 'nord'
  | 'dracula'
  | 'rosepine'
  | 'everforest'
  | 'matrix';

export interface ThemeColors {
  crust: string;
  mantle: string;
  base: string;
  surface0: string;
  surface1: string;
  overlay: string;
  text: string;
  subtext: string;
  accent: string;
  accent2: string;
  red: string;
  green: string;
  yellow: string;
  blue: string;
  magenta: string;
  cyan: string;
  orange: string;
}

export interface ThemeDef {
  id: ThemeId;
  name: string;
  colors: ThemeColors;
}

export const DEFAULT_THEME: ThemeId = 'dracula';

export const THEMES: ThemeDef[] = [
  {
    id: 'catppuccin',
    name: 'Catppuccin Mocha',
    colors: {
      crust: '#11111b',
      mantle: '#181825',
      base: '#1e1e2e',
      surface0: '#313244',
      surface1: '#45475a',
      overlay: '#6c7086',
      text: '#cdd6f4',
      subtext: '#a6adc8',
      accent: '#cba6f7',
      accent2: '#f5c2e7',
      red: '#f38ba8',
      green: '#a6e3a1',
      yellow: '#f9e2af',
      blue: '#89b4fa',
      magenta: '#cba6f7',
      cyan: '#94e2d5',
      orange: '#fab387',
    },
  },
  {
    id: 'tokyonight',
    name: 'Tokyo Night',
    colors: {
      crust: '#16161e',
      mantle: '#1a1b26',
      base: '#1f2335',
      surface0: '#292e42',
      surface1: '#414868',
      overlay: '#565f89',
      text: '#c0caf5',
      subtext: '#a9b1d6',
      accent: '#7aa2f7',
      accent2: '#bb9af7',
      red: '#f7768e',
      green: '#9ece6a',
      yellow: '#e0af68',
      blue: '#7aa2f7',
      magenta: '#bb9af7',
      cyan: '#7dcfff',
      orange: '#ff9e64',
    },
  },
  {
    id: 'gruvbox',
    name: 'Gruvbox Dark',
    colors: {
      crust: '#1d2021',
      mantle: '#232526',
      base: '#282828',
      surface0: '#3c3836',
      surface1: '#504945',
      overlay: '#928374',
      text: '#ebdbb2',
      subtext: '#d5c4a1',
      accent: '#fe8019',
      accent2: '#fabd2f',
      red: '#fb4934',
      green: '#b8bb26',
      yellow: '#fabd2f',
      blue: '#83a598',
      magenta: '#d3869b',
      cyan: '#8ec07c',
      orange: '#fe8019',
    },
  },
  {
    id: 'nord',
    name: 'Nord',
    colors: {
      crust: '#242933',
      mantle: '#2a303c',
      base: '#2e3440',
      surface0: '#3b4252',
      surface1: '#434c5e',
      overlay: '#616e88',
      text: '#eceff4',
      subtext: '#d8dee9',
      accent: '#88c0d0',
      accent2: '#81a1c1',
      red: '#bf616a',
      green: '#a3be8c',
      yellow: '#ebcb8b',
      blue: '#81a1c1',
      magenta: '#b48ead',
      cyan: '#8fbcbb',
      orange: '#d08770',
    },
  },
  {
    id: 'dracula',
    name: 'Dracula',
    colors: {
      crust: '#191a21',
      mantle: '#21222c',
      base: '#282a36',
      surface0: '#343746',
      surface1: '#44475a',
      overlay: '#6272a4',
      text: '#f8f8f2',
      subtext: '#bfbfd0',
      accent: '#bd93f9',
      accent2: '#ff79c6',
      red: '#ff5555',
      green: '#50fa7b',
      yellow: '#f1fa8c',
      blue: '#8be9fd',
      magenta: '#ff79c6',
      cyan: '#8be9fd',
      orange: '#ffb86c',
    },
  },
  {
    id: 'rosepine',
    name: 'Rosé Pine',
    colors: {
      crust: '#151320',
      mantle: '#191724',
      base: '#1f1d2e',
      surface0: '#26233a',
      surface1: '#393552',
      overlay: '#6e6a86',
      text: '#e0def4',
      subtext: '#908caa',
      accent: '#c4a7e7',
      accent2: '#ebbcba',
      red: '#eb6f92',
      green: '#9ccfd8',
      yellow: '#f6c177',
      blue: '#31748f',
      magenta: '#c4a7e7',
      cyan: '#9ccfd8',
      orange: '#ebbcba',
    },
  },
  {
    id: 'everforest',
    name: 'Everforest',
    colors: {
      crust: '#1e2326',
      mantle: '#232a2e',
      base: '#272e33',
      surface0: '#2e383c',
      surface1: '#414b50',
      overlay: '#7a8478',
      text: '#d3c6aa',
      subtext: '#9da9a0',
      accent: '#a7c080',
      accent2: '#83c092',
      red: '#e67e80',
      green: '#a7c080',
      yellow: '#dbbc7f',
      blue: '#7fbbb3',
      magenta: '#d699b6',
      cyan: '#83c092',
      orange: '#e69875',
    },
  },
  {
    id: 'matrix',
    name: 'Matrix Phosphor',
    colors: {
      crust: '#000000',
      mantle: '#020604',
      base: '#030a05',
      surface0: '#0a1a0f',
      surface1: '#123020',
      overlay: '#2f6b45',
      text: '#b6ffcc',
      subtext: '#5fd38a',
      accent: '#00ff66',
      accent2: '#3bffd4',
      red: '#ff3b3b',
      green: '#00ff66',
      yellow: '#d4ff3b',
      blue: '#3bffd4',
      magenta: '#66ff99',
      cyan: '#3bffd4',
      orange: '#ffb03b',
    },
  },
];

export function hexToRgbTriplet(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

export function getThemeById(id: ThemeId): ThemeDef {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
