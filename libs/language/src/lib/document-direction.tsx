import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { getLayoutDirection } from './languages.js';

export function DocumentDirection() {
  const { i18n } = useTranslation();

  useEffect(() => {
    const lang = i18n.language;
    document.documentElement.lang = lang;
    document.documentElement.dir = getLayoutDirection(lang);
  }, [i18n.language]);

  return null;
}
