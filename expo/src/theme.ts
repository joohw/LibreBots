export const themes = {
  dark: {
    background: '#171717', surface: '#1f1f1f', foreground: '#ededed',
    muted: '#adadad', border: '#333333', primary: '#e4e4e4', danger: '#ff9ca9',
    sidebar: '#121212', selected: '#242424', messageBot: '#1f1f1f', messageUser: '#1e40af', unread: '#e4e4e4',
  },
  light: {
    background: '#faf9f7', surface: '#ffffff', foreground: '#232322',
    muted: '#595955', border: '#dcdbd6', primary: '#242424', danger: '#b62543',
    sidebar: '#f1f0ed', selected: '#e7e5df', messageBot: '#efede9', messageUser: '#bfdbfe', unread: '#242424',
  },
};

export type ThemeMode = keyof typeof themes;
export type Colors = (typeof themes)[ThemeMode];
export type Appearance = 'system' | ThemeMode;
export type Accent = 'neutral' | 'blue' | 'violet' | 'green';

const accents = {
  blue: { dark: ['#a9bfff', '#242a3a'], light: ['#365498', '#dfe5f3'] },
  violet: { dark: ['#d4b4fb', '#302439'], light: ['#694695', '#eae0f1'] },
  green: { dark: ['#a7d298', '#253124'], light: ['#426b36', '#e0eadc'] },
};

export function palette(mode: ThemeMode, accent: Accent): Colors {
  if (accent === 'neutral') return themes[mode];
  const [primary, selected] = accents[accent][mode];
  return { ...themes[mode], primary, selected, unread: primary };
}
