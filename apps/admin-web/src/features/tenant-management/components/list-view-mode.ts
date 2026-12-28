import { useCallback, useState } from 'react';
import type { ViewMode } from '../../../components/ui/view-switcher.js';

export type ListViewMode = ViewMode;

const STORAGE_KEY = 'admin-list-view-mode';
const MODES: ListViewMode[] = ['cards', 'table', 'list'];

function isListViewMode(value: string | null): value is ListViewMode {
  return value !== null && (MODES as string[]).includes(value);
}

function readStoredMode(fallback: ListViewMode): ListViewMode {
  if (typeof window === 'undefined') return fallback;
  const stored = localStorage.getItem(STORAGE_KEY);
  return isListViewMode(stored) ? stored : fallback;
}

export function useListViewMode(fallback: ListViewMode = 'cards') {
  const [mode, setModeState] = useState<ListViewMode>(() =>
    readStoredMode(fallback),
  );

  const setMode = useCallback((next: ListViewMode) => {
    setModeState(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, next);
    }
  }, []);

  return [mode, setMode] as const;
}
