import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { en, type TranslationKey } from './en';
import { zh } from './zh';

const catalogs = { en, 'zh-CN': zh };
const storageKey = 'librebots.locale';

export const languages = [
  { locale: 'en', label: 'English' },
  { locale: 'zh-CN', label: '简体中文' },
] as const;

export type Locale = (typeof languages)[number]['locale'];

type Translate = (key: TranslationKey, values?: Record<string, string>) => string;
type Localization = { locale: Locale; setLocale: (locale: Locale) => void; t: Translate };

const I18nContext = createContext<Localization | null>(null);

function initialLocale(): Locale {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored === 'en' || stored === 'zh-CN') return stored;
  } catch {
    // Browser language still works when storage is unavailable.
  }

  for (const language of navigator.languages) {
    const code = language.toLowerCase().split('-')[0];
    if (code === 'en') return 'en';
    if (code === 'zh') return 'zh-CN';
  }
  return 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, updateLocale] = useState(initialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = catalogs[locale]['app.title'];
  }, [locale]);

  function setLocale(nextLocale: Locale) {
    updateLocale(nextLocale);
    try {
      localStorage.setItem(storageKey, nextLocale);
    } catch {
      // The new language remains active for this session.
    }
  }

  const t: Translate = (key, values) =>
    catalogs[locale][key].replace(/\{(\w+)\}/g, (placeholder, name: string) => values?.[name] ?? placeholder);

  return <I18nContext.Provider value={{ locale, setLocale, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const i18n = useContext(I18nContext);
  if (!i18n) throw new Error('I18nProvider is required');
  return i18n;
}

export function translateError(t: Translate, key: TranslationKey, error: unknown) {
  const message = t(key);
  return error instanceof Error && error.message
    ? t('common.errorDetail', { message, detail: error.message })
    : message;
}
