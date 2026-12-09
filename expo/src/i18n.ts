import { useContext } from 'react';
import { en, type TranslationKey } from '../../packages/shared/src/translations/en';
import { zh } from '../../packages/shared/src/translations/zh';
import { LocaleContext } from './labels';

export function useTranslation() {
  const locale = useContext(LocaleContext);
  const dictionary = locale === 'zh-CN' ? zh : en;
  return (key: TranslationKey, values: Record<string, string> = {}) =>
    dictionary[key].replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
}

export function useTranslatedError() {
  const t = useTranslation();
  return (error: unknown, fallback: TranslationKey) => {
    const key = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
    return Object.prototype.hasOwnProperty.call(en, key) ? t(key as TranslationKey) : t(fallback);
  };
}
