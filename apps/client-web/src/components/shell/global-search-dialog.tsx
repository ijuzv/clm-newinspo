import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Modal, useOverlayState } from '@heroui/react';
import {
  BuildingOffice2Icon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  DocumentTextIcon,
  MagnifyingGlassIcon,
  Squares2X2Icon,
  UsersIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { cn } from '../../features/form-builder/lib/utils.js';
import { usePermissions } from '../../lib/permissions/index.js';
import type { ProfileNavFeature } from '../../lib/profile/types.js';
import type { SearchHit, SearchHitKind } from './global-search-hits.js';
import { resolveGlobalSearchScopes } from './global-search-scopes.js';
import { useGlobalEntitySearch } from './use-global-entity-search.js';

const KIND_ICON: Record<SearchHitKind, typeof DocumentTextIcon> = {
  contract: DocumentTextIcon,
  rfp: ClipboardDocumentListIcon,
  proposal: ClipboardDocumentCheckIcon,
  vendor: BuildingOffice2Icon,
  user: UsersIcon,
  page: Squares2X2Icon,
};

const DEFAULT_SCOPE_KINDS: SearchHitKind[] = ['contract', 'rfp', 'proposal'];

type ScopeOption = {
  kind: SearchHitKind;
  label: string;
};

export function GlobalSearchDialog({
  open,
  onClose,
  navigation,
}: {
  open: boolean;
  onClose: () => void;
  navigation: ProfileNavFeature[];
}) {
  const { t } = useTranslation();
  const { can, canAny } = usePermissions();
  const navigate = useNavigate();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [keyboardNav, setKeyboardNav] = useState(false);
  const [settling, setSettling] = useState(false);
  const [selectedKinds, setSelectedKinds] = useState<Set<SearchHitKind>>(
    () => new Set<SearchHitKind>(),
  );

  const state = useOverlayState({
    isOpen: open,
    onOpenChange: (next) => {
      if (!next) onClose();
    },
  });

  const entityScopes = useMemo(
    () => resolveGlobalSearchScopes({ can, canAny }),
    [can, canAny],
  );

  const { defaultScopes, advancedScopes } = useMemo(() => {
    const entities: ScopeOption[] = entityScopes.map((scope) => ({
      kind: scope.kind,
      label: t(`navigation:${scope.labelKey}`, {
        defaultValue: scope.fallback,
      }),
    }));
    const defaultKinds = new Set<SearchHitKind>(DEFAULT_SCOPE_KINDS);
    const defaults = entities.filter((scope) => defaultKinds.has(scope.kind));
    const advanced: ScopeOption[] = [
      ...entities.filter((scope) => !defaultKinds.has(scope.kind)),
      {
        kind: 'page',
        label: t('navigation:globalSearchGroupPages', {
          defaultValue: 'Pages',
        }),
      },
    ];
    return { defaultScopes: defaults, advancedScopes: advanced };
  }, [entityScopes, t]);

  const defaultSelectedKinds = useMemo(() => {
    if (defaultScopes.length > 0) {
      return defaultScopes.map((scope) => scope.kind);
    }
    return advancedScopes.map((scope) => scope.kind);
  }, [defaultScopes, advancedScopes]);

  useEffect(() => {
    if (!open) return;
    setDraft('');
    setQuery('');
    setActiveIndex(0);
    setKeyboardNav(false);
    setSettling(false);
    setSelectedKinds(new Set(defaultSelectedKinds));
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(focusTimer);
  }, [open, defaultSelectedKinds]);

  useEffect(() => {
    if (!open) return;
    if (draft.trim().length < 2) {
      setSettling(false);
      return;
    }
    setSettling(true);
    const timer = window.setTimeout(() => setSettling(false), 400);
    return () => window.clearTimeout(timer);
  }, [draft, open]);

  const searching = open && query.trim().length >= 2;
  const { sections, isFetching } = useGlobalEntitySearch(
    navigation,
    query,
    searching,
  );

  const visibleSections = useMemo(
    () => sections.filter((section) => selectedKinds.has(section.kind)),
    [sections, selectedKinds],
  );

  const visibleHits = useMemo(
    () => visibleSections.flatMap((section) => section.hits),
    [visibleSections],
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query, visibleSections, selectedKinds]);

  function resetState(): void {
    setDraft('');
    setQuery('');
    setActiveIndex(0);
    setKeyboardNav(false);
    setSettling(false);
    setSelectedKinds(new Set(defaultSelectedKinds));
  }

  function resetQuery(): void {
    resetState();
    inputRef.current?.focus();
  }

  function toggleScope(kind: SearchHitKind): void {
    setSelectedKinds((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) {
        if (next.size === 1) return prev;
        next.delete(kind);
      } else {
        next.add(kind);
      }
      return next;
    });
  }

  function go(hit: SearchHit): void {
    onClose();
    resetState();
    void navigate({
      to: hit.to,
      ...(hit.params ? { params: hit.params } : {}),
      ...(hit.search ? { search: hit.search } : {}),
    });
  }

  function onDraftChange(value: string): void {
    setDraft(value);
    setKeyboardNav(false);
    const next = value.trim();
    setQuery(next.length >= 2 ? next : '');
  }

  function submitSearch(e?: FormEvent): void {
    e?.preventDefault();
    const next = draft.trim();
    if (next.length < 2) return;
    setQuery(next);
    setKeyboardNav(false);
  }

  function onInputKeyDown(e: KeyboardEvent<HTMLInputElement>): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      if (visibleHits.length === 0) return;
      e.preventDefault();
      setKeyboardNav(true);
      setActiveIndex((i) => (i + 1) % visibleHits.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      if (visibleHits.length === 0) return;
      e.preventDefault();
      setKeyboardNav(true);
      setActiveIndex((i) => (i - 1 + visibleHits.length) % visibleHits.length);
      return;
    }
    if (e.key === 'Enter' && keyboardNav && visibleHits.length > 0) {
      e.preventDefault();
      const hit = visibleHits[activeIndex];
      if (hit) go(hit);
    }
  }

  if (!open) return null;

  const draftReady = draft.trim().length >= 2;
  const showIdle = !draftReady || query.trim().length < 2;
  const showResults = !showIdle && visibleSections.length > 0;
  const showLoading =
    !showIdle && visibleSections.length === 0 && (settling || isFetching);
  const showEmpty =
    !showIdle && !settling && !isFetching && visibleSections.length === 0;
  const noResultsText = t('navigation:globalSearchDialogNoResults', {
    defaultValue: 'No matching results',
  });

  let flatOffset = 0;

  return (
    <Modal state={state}>
      <Modal.Backdrop isDismissable className="z-[1100] bg-black/50">
        <Modal.Container className="z-[1100]">
          <Modal.Dialog className="relative flex h-[min(82vh,640px)] w-full max-w-[48rem] flex-col overflow-hidden rounded-2xl border border-brand-border bg-clm-surface shadow-2xl">
            <div className="clm-search-dialog-head">
              <MagnifyingGlassIcon
                className="h-5 w-5 text-brand-ink/70"
                aria-hidden
              />
              <span className="text-base font-medium text-brand-ink">
                {t('common:search', { defaultValue: 'Search' })}
              </span>
              <button
                type="button"
                className="clm-search-dialog-close"
                aria-label={t('common:close', { defaultValue: 'Close' })}
                title={t('common:close', { defaultValue: 'Close' })}
                onClick={onClose}
              >
                <XMarkIcon className="h-5 w-5" aria-hidden />
              </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-5 pb-4 pt-4">
              <form
                className="flex shrink-0 items-center gap-2"
                role="search"
                onSubmit={submitSearch}
              >
                <input
                  ref={inputRef}
                  type="search"
                  className="clm-search-dialog-input"
                  value={draft}
                  placeholder={t('navigation:globalSearchPlaceholder', {
                    defaultValue:
                      'Search contracts, RFPs, proposals, vendors, users…',
                  })}
                  aria-label={t('common:search', { defaultValue: 'Search' })}
                  aria-controls={listId}
                  aria-autocomplete="list"
                  autoComplete="off"
                  onChange={(e) => onDraftChange(e.target.value)}
                  onKeyDown={onInputKeyDown}
                />
                <button
                  type="submit"
                  className="clm-search-dialog-submit"
                  disabled={!draftReady}
                >
                  {t('common:search', { defaultValue: 'Search' })}
                </button>
                <button
                  type="button"
                  className="clm-search-dialog-reset"
                  onClick={resetQuery}
                >
                  {t('navigation:globalSearchDialogReset', {
                    defaultValue: 'Reset Query',
                  })}
                </button>
              </form>

              <div className="flex shrink-0 flex-col gap-2">
                <div className="clm-search-dialog-scope-row">
                  <span className="clm-search-dialog-scope-label">
                    {t('navigation:globalSearchDialogDefaultScopes', {
                      defaultValue: 'Default Scopes:',
                    })}
                  </span>
                  {defaultScopes.map((scope) => {
                    const active = selectedKinds.has(scope.kind);
                    return (
                      <button
                        key={scope.kind}
                        type="button"
                        className={cn(
                          'clm-search-dialog-pill',
                          active && 'clm-search-dialog-pill--active',
                        )}
                        aria-pressed={active}
                        onClick={() => toggleScope(scope.kind)}
                      >
                        {scope.label}
                      </button>
                    );
                  })}
                </div>
                <div className="clm-search-dialog-scope-row">
                  <span className="clm-search-dialog-scope-label">
                    {t('navigation:globalSearchDialogAdvanced', {
                      defaultValue: 'Advanced:',
                    })}
                  </span>
                  {advancedScopes.map((scope) => {
                    const active = selectedKinds.has(scope.kind);
                    return (
                      <button
                        key={scope.kind}
                        type="button"
                        className={cn(
                          'clm-search-dialog-pill',
                          active && 'clm-search-dialog-pill--active',
                        )}
                        aria-pressed={active}
                        onClick={() => toggleScope(scope.kind)}
                      >
                        {scope.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="clm-search-dialog-body">
                {showIdle ? (
                  <div className="clm-search-dialog-idle">
                    <MagnifyingGlassIcon
                      className="h-5 w-5 text-brand-ink/70"
                      aria-hidden
                    />
                    <p className="clm-search-dialog-idle-title">
                      {t('navigation:globalSearchDialogIdleTitle', {
                        defaultValue: 'Search across your workspace',
                      })}
                    </p>
                    <p className="clm-search-dialog-idle-hint">
                      {t('navigation:globalSearchDialogIdleHint', {
                        defaultValue:
                          'Enter at least 2 characters, then press Enter or Search.',
                      })}
                    </p>
                  </div>
                ) : null}

                {showLoading ? (
                  <div className="clm-global-search-status" role="status">
                    {t('common:loading', { defaultValue: 'Loading…' })}
                  </div>
                ) : null}

                {showEmpty ? (
                  <div className="clm-global-search-status" role="status">
                    <MagnifyingGlassIcon
                      className="h-5 w-5 opacity-40"
                      aria-hidden
                    />
                    <span>{noResultsText}</span>
                  </div>
                ) : null}

                {showResults ? (
                  <div
                    id={listId}
                    role="listbox"
                    className="clm-global-search-sections"
                  >
                    {visibleSections.map((section) => {
                      const sectionStart = flatOffset;
                      flatOffset += section.hits.length;
                      const SectionIcon = KIND_ICON[section.kind];
                      return (
                        <section
                          key={section.kind}
                          className="clm-global-search-section"
                          aria-label={section.title}
                        >
                          <header className="clm-global-search-section-head">
                            <SectionIcon className="size-3.5" aria-hidden />
                            <span>{section.title}</span>
                            <span className="clm-global-search-section-count">
                              {section.hits.length}
                            </span>
                          </header>
                          <ul className="clm-global-search-section-list">
                            {section.hits.map((item, i) => {
                              const index = sectionStart + i;
                              return (
                                <li
                                  key={item.id}
                                  role="option"
                                  aria-selected={index === activeIndex}
                                >
                                  <button
                                    type="button"
                                    className={cn(
                                      'clm-global-search-option',
                                      index === activeIndex &&
                                        'clm-global-search-option--active',
                                    )}
                                    onMouseEnter={() => setActiveIndex(index)}
                                    onClick={() => go(item)}
                                  >
                                    <span className="clm-global-search-option-icon">
                                      <SectionIcon
                                        className="size-4"
                                        aria-hidden
                                      />
                                    </span>
                                    <span className="clm-global-search-option-text">
                                      <span className="clm-global-search-option-label">
                                        {item.label}
                                      </span>
                                      {item.hint ? (
                                        <span className="clm-global-search-option-hint">
                                          {item.hint}
                                        </span>
                                      ) : null}
                                    </span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </section>
                      );
                    })}
                  </div>
                ) : null}

                {!showIdle && !showEmpty && isFetching && showResults ? (
                  <div className="clm-global-search-footer" role="status">
                    {t('common:loading', { defaultValue: 'Loading…' })}
                  </div>
                ) : null}
              </div>
            </div>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
