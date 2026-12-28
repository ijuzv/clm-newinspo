import type { ReactNode } from 'react';
import { Card } from './card.js';
import { Table, type TableColumn } from './table.js';
import type { ViewMode } from './view-switcher.js';

export type CollectionCard = {
  title: string;
  description?: string;
  badge?: ReactNode;
  meta?: ReactNode;
  progress?: { done: number; total: number };
  actions?: ReactNode;
};

export function ListCollection<T>({
  mode,
  items,
  empty,
  getId,
  onOpen,
  columns,
  cells,
  card,
  actions,
  stopClickKeys,
}: {
  mode: ViewMode;
  items: T[];
  empty: string;
  getId: (item: T) => string;
  onOpen?: (id: string) => void;
  columns: TableColumn[];
  cells: (item: T) => Record<string, ReactNode>;
  card: (item: T) => CollectionCard;
  /** Row/card actions (edit, etc.). Click is stopped so it does not open the row. */
  actions?: (item: T) => ReactNode;
  stopClickKeys?: string[];
}) {
  if (mode === 'cards') {
    return (
      <div className="ui-card-grid">
        {items.map((item) => {
          const id = getId(item);
          const c = card(item);
          return (
            <Card
              key={id}
              title={c.title}
              description={c.description}
              badge={c.badge}
              meta={c.meta}
              progress={c.progress}
              actions={c.actions}
              onClick={onOpen ? () => onOpen(id) : undefined}
            />
          );
        })}
      </div>
    );
  }

  if (mode === 'list') {
    return (
      <div className="ui-entity-list">
        {items.map((item) => {
          const id = getId(item);
          const c = card(item);
          const rowActions = actions?.(item);

          const inner = (
            <>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="tenant-list-row-title">{c.title}</p>
                  {c.badge}
                </div>
                {c.description ? (
                  <p className="tenant-list-row-sub">{c.description}</p>
                ) : null}
                {c.meta ? (
                  <div className="tenant-list-row-meta">{c.meta}</div>
                ) : null}
              </div>
              {rowActions ? (
                <div
                  className="tenant-list-row-actions"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  {rowActions}
                </div>
              ) : null}
            </>
          );
          if (c.actions) {
            return (
              <div key={id} className="tenant-list-row">
                {onOpen ? (
                  <button
                    type="button"
                    className="ui-collection-row-open"
                    onClick={() => onOpen(id)}
                  >
                    {inner}
                  </button>
                ) : (
                  inner
                )}
                <div className="tenant-list-row-actions">{c.actions}</div>
              </div>
            );
          }
          return onOpen ? (
            <button
              key={id}
              type="button"
              className="tenant-list-row"
              onClick={() => onOpen(id)}
            >
              {inner}
            </button>
          ) : (
            <div key={id} className="tenant-list-row">
              {inner}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <Table
      empty={empty}
      onRowClick={onOpen}
      stopClickKeys={stopClickKeys}
      columns={columns}
      rows={items.map((item) => ({
        id: getId(item),
        cells: cells(item),
      }))}
    />
  );
}
