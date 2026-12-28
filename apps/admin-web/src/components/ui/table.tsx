import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Table as HeroTable } from '@heroui/react';
import { Pagination } from './pagination.js';

export type TableColumn = {
  key: string;
  label: string;
  align?: 'start' | 'end';
  isRowHeader?: boolean;
};

export type TableRow = {
  id: string;
  cells: Record<string, ReactNode>;
};

export type TableProps = {
  columns: TableColumn[];
  rows: TableRow[];
  empty?: string;
  onRowClick?: (id: string) => void;
  stopClickKeys?: string[];
  pageSize?: number;
  /** Controlled page (optional). */
  page?: number;
  onPageChange?: (page: number) => void;
  'aria-label'?: string;
  className?: string;
  /** Show built-in pagination footer. Default true. */
  paginate?: boolean;
};

const DEFAULT_PAGE_SIZE = 10;

export function Table({
  columns,
  rows,
  empty = 'No results.',
  onRowClick,
  stopClickKeys = ['actions', 'link'],
  pageSize = DEFAULT_PAGE_SIZE,
  page: controlledPage,
  onPageChange,
  'aria-label': ariaLabel = 'Data table',
  className,
  paginate = true,
}: TableProps) {
  const [internalPage, setInternalPage] = useState(1);
  const page = controlledPage ?? internalPage;
  const setPage = onPageChange ?? setInternalPage;
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));

  useEffect(() => {
    setPage(1);
  }, [rows.length, pageSize]); // eslint-disable-line react-hooks/exhaustive-deps

  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    if (!paginate) return rows;
    const start = (safePage - 1) * pageSize;
    return rows.slice(start, start + pageSize);
  }, [rows, safePage, pageSize, paginate]);

  const clickable = Boolean(onRowClick);

  return (
    <HeroTable
      variant="secondary"
      className={['ui-table', className].filter(Boolean).join(' ')}
    >
      <HeroTable.ScrollContainer>
        <HeroTable.Content
          aria-label={ariaLabel}
          className="min-w-[48rem]"
          onRowAction={clickable ? (key) => onRowClick?.(String(key)) : undefined}
        >
          <HeroTable.Header>
            {columns.map((col) => (
              <HeroTable.Column
                key={col.key}
                id={col.key}
                isRowHeader={col.isRowHeader ?? col.key === columns[0]?.key}
                className={col.align === 'end' ? 'text-end' : undefined}
              >
                {col.label}
              </HeroTable.Column>
            ))}
          </HeroTable.Header>
          <HeroTable.Body
            renderEmptyState={() => (
              <div className="ui-table-empty">{empty}</div>
            )}
          >
            {pageRows.map((row) => (
              <HeroTable.Row
                key={row.id}
                id={row.id}
                className={clickable ? 'ui-table-row-clickable' : undefined}
              >
                {columns.map((col) => (
                  <HeroTable.Cell
                    key={col.key}
                    className={col.align === 'end' ? 'text-end' : undefined}
                  >
                    {stopClickKeys.includes(col.key) ? (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        {row.cells[col.key]}
                      </div>
                    ) : (
                      row.cells[col.key]
                    )}
                  </HeroTable.Cell>
                ))}
              </HeroTable.Row>
            ))}
          </HeroTable.Body>
        </HeroTable.Content>
      </HeroTable.ScrollContainer>
      {paginate && rows.length > 0 ? (
        <HeroTable.Footer>
          <Pagination
            page={safePage}
            pageSize={pageSize}
            total={rows.length}
            onPageChange={setPage}
          />
        </HeroTable.Footer>
      ) : null}
    </HeroTable>
  );
}
