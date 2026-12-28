import { Checkbox, Chip } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { UmSelect } from './um-select.js';
import { MetaField } from '../../../../components/meta-field.js';
import { formatAppDate } from '../../../../lib/datetime/format-app-date.js';
import React from 'react';

export { EmptyState } from '../../../../components/empty-state.js';
export { SEARCH_INPUT_WIDTH } from './um-styles.js';
export { EntitySearch } from './entity-search.js';

export type EntityAuditMeta = {
  createdAt?: string | null;
  updatedAt?: string | null;
  createdByName?: string | null;
  updatedByName?: string | null;
};

function formatAuditDate(iso: string | null | undefined): string {
  return formatAppDate(iso);
}

export function EntityAuditFooter({ audit }: { audit?: EntityAuditMeta }) {
  const { t } = useTranslation();
  if (!audit) return null;
  const createdBy = audit.createdByName?.trim() || '';
  const updatedBy = audit.updatedByName?.trim() || '';
  const hasDates = Boolean(audit.createdAt || audit.updatedAt);
  if (!hasDates && !createdBy && !updatedBy) return null;

  return (
    <div className="min-w-0 flex flex-1 flex-col gap-0.5 text-[11px]">
      {hasDates ? (
        <span className="truncate">
          <MetaField
            label={t('userManagement:fields.createdAtLabel')}
            value={formatAuditDate(audit.createdAt)}
          />
          <span className="text-brand-ink/45"> · </span>
          <MetaField
            label={t('userManagement:fields.updatedAtLabel')}
            value={formatAuditDate(audit.updatedAt)}
          />
        </span>
      ) : null}
      {createdBy ? (
        <MetaField
          className="block truncate"
          label={t('userManagement:fields.createdByLabel')}
          value={createdBy}
        />
      ) : null}
      {updatedBy ? (
        <MetaField
          className="block truncate"
          label={t('userManagement:fields.updatedByLabel')}
          value={updatedBy}
        />
      ) : null}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  const active = status === 'active';
  const label = t(
    active ? 'userManagement:status.active' : 'userManagement:status.inactive',
  );
  return (
    <span
      className={
        active
          ? 'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
          : 'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200'
      }
      title={label}
    >
      <span
        className="h-1.5 w-1.5 rounded-full bg-current opacity-70"
        aria-hidden
      />
      {label}
    </span>
  );
}

type EntityCardProps = {
  id: string;
  title: string;
  subtitle?: string;
  status?: string;
  titleBadge?: React.ReactNode;
  meta?: string[];
  audit?: EntityAuditMeta;
  selected?: boolean;
  onSelect?: (id: string, checked: boolean) => void;
  selectable?: boolean;
  actions?: React.ReactNode;
  /** Click body (not footer/checkbox) to open detail/edit. */
  onOpen?: () => void;
};

export function EntityCard({
  id,
  title,
  subtitle,
  status,
  titleBadge,
  meta = [],
  audit,
  selected,
  onSelect,
  selectable,
  actions,
  onOpen,
}: EntityCardProps) {
  const openable = Boolean(onOpen);
  const showFooter = Boolean(actions) || Boolean(audit);
  return (
    <article
      className={[
        'clm-surface-card group relative flex h-full min-w-0 w-full flex-col gap-2.5 overflow-hidden p-3.5 transition-all duration-150',
        'hover:shadow-[0_4px_16px_rgb(23_0_102_/_0.06)]',
        openable ? 'cursor-pointer hover:border-primary/25' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={openable ? onOpen : undefined}
      onKeyDown={
        openable
          ? (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpen?.();
            }
          }
          : undefined
      }
      role={openable ? 'link' : undefined}
      tabIndex={openable ? 0 : undefined}
    >
      <div className="flex items-start gap-3">
        {selectable && onSelect ? (
          <div
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <Checkbox
              isSelected={selected}
              onChange={(checked) => onSelect(id, checked)}
              aria-label={title}
            />
          </div>
        ) : null}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <h3 className="text-brand-ink group-hover:text-primary min-w-0 flex-1 truncate font-[family-name:var(--font-display)] text-sm font-semibold transition-colors">
                {title}
              </h3>
              {titleBadge}
            </div>
            {status ? <StatusBadge status={status} /> : null}
          </div>
          {subtitle ? (
            <p className="text-brand-ink/60 truncate text-xs">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {meta.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {meta.map((m) => (
            <Chip
              key={m}
              variant="soft"
              size="sm"
              className="max-w-full min-w-0 rounded-full text-xs"
            >
              <span className="truncate" title={m}>
                {m}
              </span>
            </Chip>
          ))}
        </div>
      ) : null}
      {showFooter ? (
        <div
          className="border-brand-border mt-auto flex items-center justify-between gap-2 border-t pt-2"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <EntityAuditFooter audit={audit} />
          {actions ? (
            <div className="flex shrink-0 items-center gap-1">{actions}</div>
          ) : (
            <span />
          )}
        </div>
      ) : null}
    </article>
  );
}

type ToolbarProps = {
  sortValue: string;
  onSortChange: (v: string) => void;
  sortKeys?: readonly (typeof SORT_OPTIONS_KEYS)[number][];
  statusFilter?: string;
  onStatusFilterChange?: (v: string) => void;
  /** Search or other control before filters (same toolbar row). */
  leading?: React.ReactNode;
  extraFilters?: React.ReactNode;
  primaryAction?: React.ReactNode;
  bulkAction?: React.ReactNode;
  selectedCount?: number;
  /** View switcher / trailing toolbar controls */
  trailing?: React.ReactNode;
};

/** Count controls, flattening fragments (e.g. users-tab extras). */
function countFilterNodes(node: React.ReactNode): number {
  let count = 0;
  React.Children.forEach(node, (child) => {
    if (child == null || typeof child === 'boolean') return;
    if (!React.isValidElement(child)) return;
    if (child.type === React.Fragment) {
      count += countFilterNodes(
        (child.props as { children?: React.ReactNode }).children,
      );
      return;
    }
    count += 1;
  });
  return count;
}

const SORT_OPTIONS_KEYS = [
  'sortOrderAsc',
  'sortOrderDesc',
  'nameAsc',
  'nameDesc',
  'newest',
  'oldest',
] as const;

export function EntityToolbar({
  sortValue,
  onSortChange,
  sortKeys = SORT_OPTIONS_KEYS,
  statusFilter,
  onStatusFilterChange,
  leading,
  extraFilters,
  primaryAction,
  bulkAction,
  selectedCount = 0,
  trailing,
}: ToolbarProps) {
  const { t } = useTranslation();
  const hasSearch = Boolean(leading);
  const hasPrimary = Boolean(primaryAction);
  const hasTrailing = Boolean(trailing);
  const hasActions = hasPrimary || hasTrailing;
  const selectCount =
    1 + (onStatusFilterChange ? 1 : 0) + countFilterNodes(extraFilters);

  /** Mobile: 1 select + switcher, no CTAs → one row. */
  const mobileInlineTrailing =
    selectCount === 1 && !hasPrimary && hasTrailing;
  /** Mobile: odd select count → switcher in the empty cell beside last select. */
  const mobileOddTrailing =
    hasTrailing && selectCount % 2 === 1 && !mobileInlineTrailing;
  /** iPad mini band (744px–1023px): n≥2 → selects row + actions below. */
  const miniStacked = selectCount >= 2;
  /** Large tablet / iPad Pro (1024px–1279px): n≥3 → stack; n<3 → one line. */
  const tabletStacked = selectCount >= 3;

  const sortOptions = sortKeys.map((id) => ({
    id,
    label: t(
      id === 'sortOrderAsc'
        ? 'userManagement:sort.orderAsc'
        : id === 'sortOrderDesc'
          ? 'userManagement:sort.orderDesc'
          : id === 'nameAsc'
            ? 'userManagement:sort.nameAsc'
            : id === 'nameDesc'
              ? 'userManagement:sort.nameDesc'
              : id === 'newest'
                ? 'userManagement:sort.newest'
                : 'userManagement:sort.oldest',
    ),
  }));

  /** Full width until desktop xl; chip only on xl+ single-row layout. */
  const selectClass =
    'h-9 !w-full min-w-0 !max-w-none xl:!w-40 xl:max-w-full xl:flex-none xl:shrink-0';
  const extraClass =
    'contents [&>*]:h-9 [&>*]:min-w-0 [&>*]:!w-full [&>*]:!max-w-none xl:[&>*]:!w-40 xl:[&>*]:flex-none xl:[&>*]:shrink-0';

  function renderSelects() {
    return (
      <>
        <UmSelect
          filter
          className={selectClass}
          value={sortValue}
          onChange={onSortChange}
          aria-label={t('userManagement:sort.label')}
          options={sortOptions}
        />
        {onStatusFilterChange ? (
          <UmSelect
            filter
            className={selectClass}
            value={statusFilter ?? ''}
            onChange={onStatusFilterChange}
            aria-label={t('userManagement:filters.allStatuses')}
            placeholder={t('userManagement:filters.allStatuses')}
            options={[
              { id: '', label: t('userManagement:filters.allStatuses') },
              { id: 'active', label: t('userManagement:status.active') },
              { id: 'inactive', label: t('userManagement:status.inactive') },
            ]}
          />
        ) : null}
        {extraFilters ? <div className={extraClass}>{extraFilters}</div> : null}
      </>
    );
  }

  /** Equal-width select row (full width of each column). */
  function renderSelectsEqualRow() {
    return (
      <div
        className="grid w-full items-center gap-2"
        style={{
          gridTemplateColumns: `repeat(${selectCount}, minmax(0, 1fr))`,
        }}
      >
        {renderSelects()}
      </div>
    );
  }

  /** @param mobileGrid — size to content + end of cell (avoids stretched excess width). */
  function renderTrailing(mobileGrid = false) {
    if (!hasTrailing) return null;
    return (
      <div
        className={[
          'flex h-9 shrink-0 items-center',
          mobileGrid ? 'w-fit justify-self-end' : 'justify-end',
        ].join(' ')}
      >
        {trailing}
      </div>
    );
  }

  /** CTAs + switcher on one line (tablet / large). */
  function renderActionsRow() {
    if (!hasActions) return null;
    return (
      <div
        className={[
          'flex h-9 shrink-0 flex-nowrap items-center justify-end gap-2',
          '[&_a]:cursor-pointer [&_button]:cursor-pointer',
          '[&_button]:h-9 [&_button]:shrink-0 [&_button]:whitespace-nowrap',
          '[&>div]:flex [&>div]:h-9 [&>div]:flex-nowrap [&>div]:items-center [&>div]:gap-2',
        ].join(' ')}
      >
        {hasPrimary ? primaryAction : null}
        {renderTrailing()}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* gap-2 = uniform control spacing on mobile / mini / Pro / desktop */}
      <div className="flex w-full min-w-0 flex-col gap-2">
        {/* Search: full width on mobile + tablet (thru iPad Pro); xl places it in filters row */}
        {hasSearch ? (
          <div className="flex h-9 w-full min-w-0 items-center xl:hidden">
            {leading}
          </div>
        ) : null}

        {/* —— Phone (<744px): 2-col grid —— */}
        {mobileInlineTrailing ? (
          <div className="flex items-center gap-2 min-[744px]:hidden">
            <div className="min-w-0 flex-1">{renderSelects()}</div>
            {renderTrailing(true)}
          </div>
        ) : (
          <div className="grid grid-cols-2 items-center gap-2 min-[744px]:hidden [&_button]:h-9 [&_button]:!w-full">
            {renderSelects()}
            {mobileOddTrailing ? renderTrailing(true) : null}
            {hasPrimary ? (
              <div className="contents [&>div]:contents">{primaryAction}</div>
            ) : null}
            {hasTrailing && !mobileOddTrailing ? (
              <div className="col-span-2 flex h-9 w-fit items-center justify-self-end">
                {trailing}
              </div>
            ) : null}
          </div>
        )}

        {/* —— iPad mini only (744px–1023px): n≥2 stack —— */}
        <div className="hidden w-full flex-col gap-2 min-[744px]:flex lg:hidden">
          {miniStacked ? (
            <>
              {renderSelectsEqualRow()}
              {hasActions ? (
                <div className="flex h-9 w-full items-center justify-end">
                  {renderActionsRow()}
                </div>
              ) : null}
            </>
          ) : (
            <div className="flex h-9 w-full items-center justify-between gap-2">
              <div className="min-w-0 flex-1">{renderSelectsEqualRow()}</div>
              {renderActionsRow()}
            </div>
          )}
        </div>

        {/* —— iPad Pro / large tablet (1024px–1279px): n≥3 stack —— */}
        <div className="hidden w-full flex-col gap-2 lg:flex xl:hidden">
          {tabletStacked ? (
            <>
              {renderSelectsEqualRow()}
              {hasActions ? (
                <div className="flex h-9 w-full items-center justify-end">
                  {renderActionsRow()}
                </div>
              ) : null}
            </>
          ) : (
            <div className="flex h-9 w-full items-center justify-between gap-2">
              <div className="min-w-0 flex-1">{renderSelectsEqualRow()}</div>
              {renderActionsRow()}
            </div>
          )}
        </div>

        {/* —— Desktop (≥xl): items-center; actions never wrap —— */}
        <div className="hidden h-9 w-full items-center justify-between gap-2 xl:flex">
          <div className="flex h-9 min-w-0 flex-wrap items-center gap-2">
            {hasSearch ? (
              <div className="flex h-9 w-64 max-w-full shrink-0 items-center">
                {leading}
              </div>
            ) : null}
            {renderSelects()}
          </div>
          {renderActionsRow()}
        </div>
      </div>

      {selectedCount > 0 && bulkAction ? (
        <div className="border-brand-border bg-brand-hover/60 flex items-center gap-3 rounded-full border px-3 py-1.5">
          <span className="text-brand-muted text-xs">
            {t('userManagement:selected', { count: selectedCount })}
          </span>
          {bulkAction}
        </div>
      ) : null}
    </div>
  );
}

export function parseSortValue(sortValue: string): {
  sortBy: string;
  sortOrder: 'asc' | 'desc';
} {
  switch (sortValue) {
    case 'nameAsc':
      return { sortBy: 'name', sortOrder: 'asc' };
    case 'nameDesc':
      return { sortBy: 'name', sortOrder: 'desc' };
    case 'oldest':
      return { sortBy: 'createdAt', sortOrder: 'asc' };
    case 'statusAsc':
      return { sortBy: 'status', sortOrder: 'asc' };
    case 'statusDesc':
      return { sortBy: 'status', sortOrder: 'desc' };
    case 'codeAsc':
      return { sortBy: 'code', sortOrder: 'asc' };
    case 'codeDesc':
      return { sortBy: 'code', sortOrder: 'desc' };
    case 'sortOrderAsc':
      return { sortBy: 'order', sortOrder: 'asc' };
    case 'sortOrderDesc':
      return { sortBy: 'order', sortOrder: 'desc' };
    case 'typeAsc':
      return { sortBy: 'type', sortOrder: 'asc' };
    case 'typeDesc':
      return { sortBy: 'type', sortOrder: 'desc' };
    default:
      return { sortBy: 'createdAt', sortOrder: 'desc' };
  }
}

export function formatSortValue(
  sortBy: string,
  sortOrder: 'asc' | 'desc',
): string {
  if (sortBy === 'name') {
    return sortOrder === 'asc' ? 'nameAsc' : 'nameDesc';
  }
  if (sortBy === 'status') {
    return sortOrder === 'asc' ? 'statusAsc' : 'statusDesc';
  }
  if (sortBy === 'code') {
    return sortOrder === 'asc' ? 'codeAsc' : 'codeDesc';
  }
  if (sortBy === 'sortOrder' || sortBy === 'order') {
    return sortOrder === 'asc' ? 'sortOrderAsc' : 'sortOrderDesc';
  }
  if (sortBy === 'type') {
    return sortOrder === 'asc' ? 'typeAsc' : 'typeDesc';
  }
  return sortOrder === 'desc' ? 'newest' : 'oldest';
}

export function sortParams(sortValue: string) {
  return parseSortValue(sortValue);
}

export function CardGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-3">
      {children}
    </div>
  );
}

export {
  ListPageFrame,
  ListPagination,
  UM_PAGE_SIZE,
  UM_PAGE_SIZE_OPTIONS,
  useClampListPage,
  useListPage,
} from './list-pagination.js';

export { UmSelect } from './um-select.js';
export { RequiredLabel, firstErrorMessage } from './field-label.js';
export type { FieldErrors } from './field-label.js';
export type { UmSelectOption } from './um-select.js';
export { useListViewMode } from './list-view-mode.js';
export type { ListViewMode } from './list-view-mode.js';
export { ListViewSwitcher } from './list-view-switcher.js';
export {
  EntityCollection,
  EntityListRow,
  ListViewResults,
} from './entity-collection.js';
export type { EntityCardModel } from './entity-collection.js';
