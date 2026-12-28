import type { ReactNode } from 'react';
import { Checkbox } from '@heroui/react';
import {
  EntityCard,
  CardGrid,
  StatusBadge,
  type EntityAuditMeta,
} from './entity-ui.js';
import {
  RowTable,
  type RowTableColumn,
  type RowTableProps,
} from './row-table.js';
import type { ListViewMode } from './list-view-mode.js';
import { cn } from '../../../form-builder/lib/utils.js';

export type { EntityAuditMeta };

export type EntityCardModel = {
  title: string;
  subtitle?: string;
  status?: string;
  /** Optional chip next to the title (e.g. verified). */
  titleBadge?: ReactNode;
  meta?: string[];
  audit?: EntityAuditMeta;
};

export function EntityListRow({
  id,
  title,
  subtitle,
  status,
  titleBadge,
  meta = [],
  actions,
  selectable,
  selected,
  onSelect,
  onOpen,
}: EntityCardModel & {
  id: string;
  actions?: ReactNode;
  selectable?: boolean;
  selected?: boolean;
  onSelect?: (id: string, checked: boolean) => void;
  onOpen?: () => void;
}) {
  const openable = Boolean(onOpen);
  return (
    <div
      className={cn(
        'clm-entity-list-row',
        openable && 'cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand',
      )}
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
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 truncate font-[family-name:var(--font-display)] text-base font-semibold text-brand-ink">
            {title}
          </p>
          {titleBadge}
          {status ? <StatusBadge status={status} /> : null}
        </div>
        {subtitle ? (
          <p className="mt-0.5 truncate text-sm text-brand-ink/55">{subtitle}</p>
        ) : null}
        {meta.length > 0 ? (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {meta.map((m) => (
              <span key={m} className="clm-entity-list-meta" title={m}>
                {m}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div
          className="clm-entity-list-actions"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {actions}
        </div>
      ) : null}
    </div>
  );
}

type EntityCollectionProps<T> = {
  mode: ListViewMode;
  items: T[];
  rowKey: (row: T) => string;
  getCard: (row: T) => EntityCardModel;
  actions?: (row: T) => ReactNode;
  /** Open detail/edit when body is clicked (card / list / table). */
  onOpen?: (row: T) => void;
  columns: RowTableColumn<T>[];
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  onSortColumn?: (sortBy: string, sortOrder: 'asc' | 'desc') => void;
  selectable?: boolean;
  isRowSelectable?: (row: T) => boolean;
  selectedIds?: Set<string>;
  onSelectRow?: (id: string, checked: boolean) => void;
  actionsWidth?: string;
  minWidth?: string;
  renderExpandedRow?: RowTableProps<T>['renderExpandedRow'];
  expandedIds?: Set<string>;
};

export function EntityCollection<T>({
  mode,
  items,
  rowKey,
  getCard,
  actions,
  onOpen,
  columns,
  sortBy,
  sortOrder,
  onSortColumn,
  selectable,
  isRowSelectable,
  selectedIds,
  onSelectRow,
  actionsWidth,
  minWidth,
  renderExpandedRow,
  expandedIds,
}: EntityCollectionProps<T>) {
  if (mode === 'table') {
    return (
      <RowTable
        columns={columns}
        rows={items}
        rowKey={rowKey}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortColumn={onSortColumn}
        selectable={selectable}
        isRowSelectable={isRowSelectable}
        selectedIds={selectedIds}
        onSelectRow={onSelectRow}
        actionsColumn={actions}
        actionsWidth={actionsWidth}
        minWidth={minWidth}
        renderExpandedRow={renderExpandedRow}
        expandedIds={expandedIds}
        onRowOpen={onOpen}
      />
    );
  }

  if (mode === 'list') {
    return (
      <div className="clm-entity-list">
        {items.map((row) => {
          const id = rowKey(row);
          const card = getCard(row);
          const canSelect =
            selectable && (!isRowSelectable || isRowSelectable(row));
          return (
            <EntityListRow
              key={id}
              id={id}
              {...card}
              actions={actions?.(row)}
              selectable={canSelect}
              selected={selectedIds?.has(id)}
              onSelect={onSelectRow}
              onOpen={onOpen ? () => onOpen(row) : undefined}
            />
          );
        })}
      </div>
    );
  }

  return (
    <CardGrid>
      {items.map((row) => {
        const id = rowKey(row);
        const card = getCard(row);
        const canSelect =
          selectable && (!isRowSelectable || isRowSelectable(row));
        return (
          <EntityCard
            key={id}
            id={id}
            {...card}
            actions={actions?.(row)}
            selectable={canSelect}
            selected={selectedIds?.has(id)}
            onSelect={onSelectRow}
            onOpen={onOpen ? () => onOpen(row) : undefined}
          />
        );
      })}
    </CardGrid>
  );
}

/** Compact wrapper for custom card nodes (procurement lists). */
export function ListViewResults({
  mode,
  cards,
  table,
  list,
  className,
}: {
  mode: ListViewMode;
  cards: ReactNode;
  table: ReactNode;
  list: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        mode === 'table' && 'flex min-h-0 flex-1 flex-col overflow-hidden',
        className,
      )}
    >
      {mode === 'table' ? table : mode === 'list' ? list : cards}
    </div>
  );
}
