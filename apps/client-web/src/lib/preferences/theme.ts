/** Theme preference helpers (no zustand — state lives on profile store). */

export type ThemePreference = 'light' | 'dark' | 'system';

export const THEME_SESSION_KEY = 'clm-theme-preference';

export function parseThemePreference(
  value: string | null | undefined,
): ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system'
    ? value
    : 'light';
}

export function readStoredTheme(): ThemePreference {
  if (typeof sessionStorage === 'undefined') return 'light';
  try {
    return parseThemePreference(sessionStorage.getItem(THEME_SESSION_KEY));
  } catch {
    return 'light';
  }
}

export function hasStoredThemePreference(): boolean {
  if (typeof sessionStorage === 'undefined') return false;
  try {
    return sessionStorage.getItem(THEME_SESSION_KEY) != null;
  } catch {
    return false;
  }
}

export function writeStoredTheme(theme: ThemePreference) {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(THEME_SESSION_KEY, theme);
  } catch {
    /* private mode / quota */
  }
}

export function resolveTheme(theme: ThemePreference): 'light' | 'dark' {
  if (theme !== 'system') return theme;
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

export function applyTheme(theme: ThemePreference) {
  if (typeof document === 'undefined') return;
  const resolved = resolveTheme(theme);
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.classList.toggle('dark', resolved === 'dark');
  root.style.colorScheme = resolved;
}
