import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { getLayoutDirection } from './languages.js';
import { i18n } from './i18n.js';

export interface LanguageContextValue {
  currentLanguage: string;
  changeLanguage: (code: string) => Promise<void>;
  direction: 'ltr' | 'rtl';
  isRTL: boolean;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const { i18n: i18nInstance } = useTranslation();
  const currentLanguage = i18nInstance.language;

  const changeLanguage = useCallback(async (code: string) => {
    await i18n.changeLanguage(code);
  }, []);

  const direction = getLayoutDirection(currentLanguage);
  const value = useMemo<LanguageContextValue>(
    () => ({
      currentLanguage,
      changeLanguage,
      direction,
      isRTL: direction === 'rtl',
    }),
    [currentLanguage, changeLanguage, direction],
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
