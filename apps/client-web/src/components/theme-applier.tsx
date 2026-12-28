import { useEffect } from 'react';
import {
  applyStoredTheme,
  useProfileStore,
} from '../lib/profile/store.js';

/** Keeps `data-theme` / `.dark` in sync with profile store theme. */
export function ThemeApplier() {
  const theme = useProfileStore((s) => s.theme);

  useEffect(() => {
    applyStoredTheme();
  }, []);

  useEffect(() => {
    applyStoredTheme();
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyStoredTheme();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme]);

  return null;
}
