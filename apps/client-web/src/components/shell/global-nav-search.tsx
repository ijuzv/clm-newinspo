import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { cn } from '../../features/form-builder/lib/utils.js';
import { usePermissions } from '../../lib/permissions/index.js';
import type { ProfileNavFeature } from '../../lib/profile/types.js';
import type { SearchHit } from './global-search-hits.js';
import { GlobalSearchPanel } from './global-search-panel.js';
import {
  buildGlobalSearchPlaceholder,
  resolveGlobalSearchScopes,
} from './global-search-scopes.js';
import { useGlobalEntitySearch } from './use-global-entity-search.js';

export function GlobalNavSearch({
  navigation,
  autoFocus = false,
  onDismiss,
}: {
  navigation: ProfileNavFeature[];
  autoFocus?: boolean;
  onDismiss?: () => void;
}) {
  const { t } = useTranslation();
  const { can, canAny } = usePermissions();
  const navigate = useNavigate();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(autoFocus);
  const [activeIndex, setActiveIndex] = useState(0);

  const scopes = useMemo(
    () => resolveGlobalSearchScopes({ can, canAny }),
    [can, canAny],
  );
  const placeholder = useMemo(
    () => buildGlobalSearchPlaceholder(scopes),
    [scopes],
  );

  const { hits, sections, isFetching } = useGlobalEntitySearch(
    navigation,
    query,
    open,
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open, hits]);

  useEffect(() => {
    if (!autoFocus) return;
    inputRef.current?.focus();
    setOpen(true);
  }, [autoFocus]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
        onDismissRef.current?.();
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  function go(hit: SearchHit) {
    setOpen(false);
    setQuery('');
    onDismissRef.current?.();
    void navigate({
      to: hit.to,
      ...(hit.params ? { params: hit.params } : {}),
      ...(hit.search ? { search: hit.search } : {}),
    });
  }

  return (
    <div
      ref={rootRef}
      className={cn('clm-global-search', open && 'clm-global-search--open')}
    >
      <MagnifyingGlassIcon className="clm-global-search-icon" aria-hidden />
      <input
        ref={inputRef}
        type="search"
        className="clm-global-search-input"
        value={query}
        placeholder={placeholder}
        aria-label={t('common:search')}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false);
            setQuery('');
            inputRef.current?.blur();
            onDismissRef.current?.();
            return;
          }
          if (!open || hits.length === 0) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((i) => (i + 1) % hits.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((i) => (i - 1 + hits.length) % hits.length);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            const hit = hits[activeIndex];
            if (hit) go(hit);
          }
        }}
      />
      <kbd className="clm-global-search-kbd" aria-hidden>
        ⌘K
      </kbd>

      <GlobalSearchPanel
        open={open}
        query={query}
        sections={sections}
        scopes={scopes}
        activeIndex={activeIndex}
        isFetching={isFetching}
        listId={listId}
        onHover={setActiveIndex}
        onSelect={go}
      />
    </div>
  );
}
