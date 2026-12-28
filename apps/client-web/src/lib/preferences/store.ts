/**
 * @deprecated Prefer `useProfileStore` for theme/language/avatar.
 * Re-exports kept so existing imports keep compiling during the move.
 */
export {
  applyTheme,
  hasStoredThemePreference,
  parseThemePreference,
  readStoredTheme,
  THEME_SESSION_KEY,
  writeStoredTheme,
  type ThemePreference,
} from './theme.js';

export {
  applyStoredTheme,
  useProfileStore as usePreferencesStore,
} from '../profile/store.js';
