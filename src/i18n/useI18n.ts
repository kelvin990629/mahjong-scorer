import { useCallback } from 'react';
import { useAppSettings } from '../lib/settings';
import { TRANSLATIONS, type TranslationKey } from './translations';

export function useI18n() {
  const [settings] = useAppSettings();
  const lang = settings.language;

  const t = useCallback(
    (key: TranslationKey): string => {
      const entry = TRANSLATIONS[key];
      if (lang === 'en') return entry.en;
      if (lang === 'bilingual') return `${entry.zh} (${entry.en})`;
      return entry.zh;
    },
    [lang]
  );

  const formatPair = useCallback(
    (zh: string, en: string): string => {
      if (lang === 'en') return en;
      if (lang === 'bilingual') return `${zh} · ${en}`;
      return zh;
    },
    [lang]
  );

  return { lang, t, formatPair };
}
