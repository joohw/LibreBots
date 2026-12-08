export const themeModes = ['dark', 'light'] as const;
export const themeColors = ['neutral', 'blue', 'violet', 'green'] as const;

const themeKey = 'librebots.theme';
const colorKey = 'librebots.themeColor';

function savePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The change remains active when browser storage is unavailable.
  }
}

export function initializeAppearance() {
  try {
    const mode = themeModes.find((value) => value === localStorage.getItem(themeKey));
    const color = themeColors.find((value) => value === localStorage.getItem(colorKey));
    document.documentElement.dataset.theme = mode ?? 'dark';
    document.documentElement.dataset.themeColor = color ?? 'neutral';
  } catch {
    // The default theme is set on the HTML element.
  }
}

export function setThemeMode(value: string) {
  const mode = themeModes.find((option) => option === value);
  if (!mode) return;
  document.documentElement.dataset.theme = mode;
  savePreference(themeKey, mode);
}

export function setThemeColor(value: string) {
  const color = themeColors.find((option) => option === value);
  if (!color) return;
  document.documentElement.dataset.themeColor = color;
  savePreference(colorKey, color);
}
