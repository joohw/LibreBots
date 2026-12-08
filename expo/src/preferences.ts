import AsyncStorage from '@react-native-async-storage/async-storage';
import { defaultLocale, type Locale } from './labels';
import type { Accent, Appearance } from './theme';

export type Preferences = { locale: Locale; appearance: Appearance; accent: Accent };
export const defaultPreferences: Preferences = { locale: defaultLocale, appearance: 'system', accent: 'neutral' };
const key = 'librebots.interface-preferences';

export async function loadPreferences(): Promise<Preferences> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return defaultPreferences;
  const saved = JSON.parse(raw) as Partial<Preferences> | null;
  return {
    locale: saved?.locale === 'en' || saved?.locale === 'zh-CN' ? saved.locale : defaultLocale,
    appearance: saved?.appearance === 'dark' || saved?.appearance === 'light' ? saved.appearance : 'system',
    accent: saved?.accent === 'blue' || saved?.accent === 'violet' || saved?.accent === 'green' ? saved.accent : 'neutral',
  };
}

export function savePreferences(preferences: Preferences) {
  return AsyncStorage.setItem(key, JSON.stringify(preferences));
}
