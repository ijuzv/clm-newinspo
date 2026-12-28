export const RTL_LANGUAGES = ['ar', 'he', 'fa', 'ur'] as const;

export type RtlLanguage = (typeof RTL_LANGUAGES)[number];

export function getLayoutDirection(language: string): 'ltr' | 'rtl' {
  const base = language.split('-')[0];
  return RTL_LANGUAGES.includes(base as RtlLanguage) ? 'rtl' : 'ltr';
}

export const supportedLanguages = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية' },
] as const;

export const locales = supportedLanguages.map((l) => l.code);
export type Locale = (typeof supportedLanguages)[number]['code'];
