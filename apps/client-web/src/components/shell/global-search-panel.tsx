import { useMemo } from 'react';
import {
  BuildingOffice2Icon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  DocumentTextIcon,
  MagnifyingGlassIcon,
  Squares2X2Icon,
  UsersIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { cn } from '../../features/form-builder/lib/utils.js';
import type { SearchHit, SearchHitKind } from './global-search-hits.js';
import type { SearchSection } from './group-search-hits.js';
import {
  buildGlobalSearchEmpty,
  type GlobalSearchScope,
} from './global-search-scopes.js';

const KIND_ICON: Record<
  SearchHitKind,
  typeof DocumentTextIcon
> = {
  contract: DocumentTextIcon,
  rfp: ClipboardDocumentListIcon,
  proposal: ClipboardDocumentCheckIcon,
  vendor: BuildingOffice2Icon,
  user: UsersIcon,
  page: Squares2X2Icon,
};

export function GlobalSearchPanel({
  open,
  query,
  sections,
  scopes,
  activeIndex,
  isFetching,
  listId,
  onHover,
  onSelect,
}: {
  open: boolean;
  query: string;
  sections: SearchSection[];
  scopes: GlobalSearchScope[];
  activeIndex: number;
  isFetching: boolean;
  listId: string;
  onHover: (index: number) => void;
  onSelect: (hit: SearchHit) => void;
}) {
  const { t } = useTranslation();
  const emptyMessage = useMemo(
    () => buildGlobalSearchEmpty(scopes),
    [scopes],
  );

  if (!open) return null;

  const q = query.trim();
  const showIdle = !q;
  const showEmpty = Boolean(q) && !isFetching && sections.length === 0;
  const showResults = sections.length > 0;

  let flatOffset = 0;

  return (
    <div className="clm-global-search-panel" role="presentation">
      {showIdle ? (
        <div className="clm-global-search-idle">
          <p className="clm-global-search-idle-title">
            {t('navigation:globalSearchIdleTitle', {
              defaultValue: 'Search across',
            })}
          </p>
          <div className="clm-global-search-scopes">
            {scopes.map((scope) => {
              const Icon = KIND_ICON[scope.kind];
              return (
                <span key={scope.kind} className="clm-global-search-scope">
                  <Icon className="size-3.5" aria-hidden />
                  {t(`navigation:${scope.labelKey}`, {
                    defaultValue: scope.fallback,
                  })}
                </span>
              );
            })}
          </div>
          <p className="clm-global-search-idle-hint">
            {t('navigation:globalSearchIdleHint', {
              defaultValue: 'Start typing to filter results',
            })}
          </p>
        </div>
      ) : null}

      {isFetching && !showResults ? (
        <div className="clm-global-search-status" role="status">
          {t('common:loading', { defaultValue: 'Loading…' })}
        </div>
      ) : null}

      {showEmpty ? (
        <div className="clm-global-search-status" role="status">
          <MagnifyingGlassIcon className="size-5 opacity-40" aria-hidden />
          <span>{emptyMessage}</span>
        </div>
      ) : null}

      {showResults ? (
        <div id={listId} role="listbox" className="clm-global-search-sections">
          {sections.map((section) => {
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
                          onMouseEnter={() => onHover(index)}
                          onClick={() => onSelect(item)}
                        >
                          <span className="clm-global-search-option-icon">
                            <SectionIcon className="size-4" aria-hidden />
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

      {isFetching && showResults ? (
        <div className="clm-global-search-footer" role="status">
          {t('common:loading', { defaultValue: 'Loading…' })}
        </div>
      ) : null}
    </div>
  );
}
