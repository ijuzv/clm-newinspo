import type { ReactNode } from 'react';
import { Checkbox } from '@heroui/react';
import { useTranslation } from '@clm/language';

export type ColumnAlign = 'start' | 'center' | 'end';

export type RowTableColumn<T> = {
  id: string;
  header: string;
  sortKey?: string;
  width?: string;
  align?: ColumnAlign;
  headerAlign?: ColumnAlign;
  className?: string;
  render: (row: T) => ReactNode;
};

export type RowTableProps<T> = {
  columns: RowTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  onSortColumn?: (sortBy: string, sortOrder: 'asc' | 'desc') => void;
  selectable?: boolean;
  isRowSelectable?: (row: T) => boolean;
  selectedIds?: Set<string>;
  onSelectRow?: (id: string, checked: boolean) => void;
  actionsColumn?: (row: T) => ReactNode;
  renderExpandedRow?: (row: T) => ReactNode;
  expandedIds?: Set<string>;
  actionsWidth?: string;
  minWidth?: string;
  onRowOpen?: (row: T) => void;
};

const SELECT_COL = '1.75rem';
const DEFAULT_ACTIONS_COL = 'minmax(5.5rem, 7rem)';

function alignClass(align: ColumnAlign = 'start') {
  if (align === 'center') return 'justify-self-center text-center';
  if (align === 'end') return 'justify-self-end text-end';
  return 'justify-self-start text-start';
}

const EMPTY = '—';

function cellTitle(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed || undefined;
}

export function CellText({
  value,
  className = '',
  empty = EMPTY,
}: {
  value?: string | null;
  className?: string;
  empty?: string;
}) {
  const text = value?.trim() || empty;
  const title = cellTitle(value);
  return (
    <span
      className={`block w-full max-w-full overflow-hidden text-ellipsis whitespace-nowrap ${className}`.trim()}
      title={title && text !== empty ? title : undefined}
    >
      {text}
    </span>
  );
}

export function CellTextLines({
  value,
  lines = 2,
  className = '',
  empty = EMPTY,
}: {
  value?: string | null;
  lines?: 1 | 2;
  className?: string;
  empty?: string;
}) {
  const text = value?.trim() || empty;
  const title = cellTitle(value);
  const clamp = lines === 2 ? 'line-clamp-2' : 'truncate';
  return (
    <span
      className={`block ${clamp} ${className}`.trim()}
      title={title && text !== empty ? title : undefined}
    >
      {text}
    </span>
  );
}

export function truncateWithMore(
  items: string[],
  moreLabel: (count: number) => string,
  maxVisible = 1,
): ReactNode {
  if (items.length === 0) {
    return <span className="text-brand-ink/45">{EMPTY}</span>;
  }
  const fullTitle = items.join(', ');
  const [first, ...rest] = items;
  if (rest.length === 0) {
    return (
      <span
        className="block w-full max-w-full overflow-hidden text-ellipsis whitespace-nowrap"
        title={fullTitle}
      >
        {first}
      </span>
    );
  }
  return (
    <span
      className="block w-full max-w-full overflow-hidden text-ellipsis whitespace-nowrap"
      title={fullTitle}
    >
      {first}
      <span className="text-brand-muted"> {moreLabel(rest.length)}</span>
    </span>
  );
}

export function PrimarySecondaryCell({
  primary,
  secondary,
}: {
  primary: string;
  secondary?: string | null;
}) {
  const primaryText = primary.trim();
  const secondaryText = secondary?.trim();
  return (
    <div className="min-w-0 overflow-hidden">
      <p
        className="text-foreground w-full max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-sm font-medium leading-snug"
        title={primaryText || undefined}
      >
        {primaryText}
      </p>
      {secondaryText && (
        <p
          className="text-brand-muted w-full max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-xs leading-snug"
          title={secondaryText}
        >
          {secondaryText}
        </p>
      )}
    </div>
  );
}

export function RowActions({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-end gap-0.5 whitespace-nowrap">
      {children}
    </div>
  );
}

function shrinkableWidth(width?: string): string {
  if (!width) return 'minmax(0, 1fr)';
  if (/^\d+(\.\d+)?rem$/.test(width)) return `minmax(0, ${width})`;
  const minmax = width.match(/^minmax\([^,]+,\s*(.+)\)$/);
  if (minmax) return `minmax(0, ${minmax[1]})`;
  return width;
}

function buildGridTemplate<T>(
  columns: RowTableColumn<T>[],
  selectable: boolean,
  hasActions: boolean,
  actionsWidth: string,
) {
  const parts: string[] = [];
  if (selectable) parts.push(SELECT_COL);
  for (const col of columns) {
    parts.push(shrinkableWidth(col.width));
  }
  if (hasActions) parts.push(shrinkableWidth(actionsWidth));
  return parts.join(' ');
}

const rowGridClass = 'grid w-full items-center gap-x-1.5 px-3 py-2.5';

const rowSurfaceClass =
  'group rounded-lg border border-brand-border bg-clm-surface transition-all duration-150 hover:border-brand/40 hover:bg-brand-hover';

export function RowTable<T>({
  columns,
  rows,
  rowKey,
  sortBy, 
  sortOrder,
  onSortColumn,
  selectable = false,
  isRowSelectable,
  selectedIds = new Set(),
  onSelectRow,
  actionsColumn,
  renderExpandedRow,
  expandedIds = new Set(),
  actionsWidth = DEFAULT_ACTIONS_COL,
  minWidth = '52rem',
  onRowOpen,
}: RowTableProps<T>) {
  const { t } = useTranslation();
  const gridTemplate = buildGridTemplate(
    columns,
    selectable,
    Boolean(actionsColumn),
    actionsWidth,
  );

  const selectableRows = selectable
    ? rows.filter((row) => !isRowSelectable || isRowSelectable(row))
    : [];
  const selectableIds = selectableRows.map((row) => rowKey(row));
  const allSelected =
    selectableIds.length > 0 &&
    selectableIds.every((id) => selectedIds.has(id));
  const someSelected =
    !allSelected && selectableIds.some((id) => selectedIds.has(id));

  function toggleSort(columnKey: string) {
    if (!onSortColumn) return;
    if (sortBy === columnKey) {
      onSortColumn(columnKey, sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      onSortColumn(columnKey, 'asc');
    }
  }

  return (
    <div className="clm-scroll-table max-h-full">
      <div className="space-y-2" style={{ minWidth }}>
        <div
          className={`${rowGridClass} text-brand-muted sticky top-0 z-10 bg-clm-canvas px-5 pb-1 pt-0.5 text-xs font-medium`}
          style={{ gridTemplateColumns: gridTemplate }}
        >
          {selectable && (
            <div className="flex items-center justify-center">
              <Checkbox
                isSelected={allSelected}
                isIndeterminate={someSelected}
                onChange={(checked) => {
                  for (const id of selectableIds) {
                    onSelectRow?.(id, checked);
                  }
                }}
                aria-label={t('userManagement:columns.selectAll')}
              />
            </div>
          )}
          {columns.map((col) => {
            const headerAlign = col.headerAlign ?? col.align ?? 'start';
            const headerClass = `${alignClass(headerAlign)} ${col.className ?? ''}`;
            if (col.sortKey && onSortColumn) {
              return (
                <button
                  key={col.id}
                  type="button"
                  className={`hover:text-foreground transition-colors ${headerClass} ${
                    sortBy === col.sortKey ? 'text-foreground' : ''
                  }`}
                  onClick={() => toggleSort(col.sortKey!)}
                >
                  <span className="inline-flex items-center gap-1">
                    {col.header}
                    {sortBy === col.sortKey && (
                      <span aria-hidden>{sortOrder === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </span>
                </button>
              );
            }
            return (
              <span key={col.id} className={headerClass}>
                {col.header}
              </span>
            );
          })}
          {actionsColumn && (
            <span className={alignClass('end')}>
              {t('userManagement:columns.actions')}
            </span>
          )}
        </div>

        {rows.map((row) => {
          const id = rowKey(row);
          const canSelect = !isRowSelectable || isRowSelectable(row);
          const expanded = expandedIds.has(id);
          const openable = Boolean(onRowOpen);
          return (
            <div key={id} className="space-y-1.5">
              <div
                className={`${rowGridClass} ${rowSurfaceClass}${
                  openable ? ' cursor-pointer' : ''
                }`}
                style={{ gridTemplateColumns: gridTemplate }}
                onClick={openable ? () => onRowOpen?.(row) : undefined}
                onKeyDown={
                  openable
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onRowOpen?.(row);
                        }
                      }
                    : undefined
                }
                role={openable ? 'link' : undefined}
                tabIndex={openable ? 0 : undefined}
              >
                {selectable && (
                  <div
                    className="flex items-center justify-center"
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <Checkbox
                      isSelected={selectedIds.has(id)}
                      isDisabled={!canSelect}
                      onChange={(checked) => onSelectRow?.(id, checked)}
                      aria-label={t('userManagement:columns.selectRow')}
                    />
                  </div>
                )}
                {columns.map((col) => (
                  <div
                    key={col.id}
                    className={`min-w-0 max-w-full overflow-hidden text-sm leading-snug ${alignClass(col.align)} ${col.className ?? ''}`}
                  >
                    {col.render(row)}
                  </div>
                ))}
                {actionsColumn && (
                  <div
                    className={`min-w-0 max-w-full overflow-hidden ${alignClass('end')}`}
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    {actionsColumn(row)}
                  </div>
                )}
              </div>
              {expanded && renderExpandedRow && (
                <div className="border-brand-border bg-clm-surface rounded-lg border px-4 py-3">
                  {renderExpandedRow(row)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
