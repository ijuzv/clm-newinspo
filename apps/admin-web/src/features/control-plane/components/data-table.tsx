import type { KeyboardEvent, ReactNode } from 'react';

export function DataTable({
  columns,
  rows,
  empty,
  onRowClick,
  stopClickKeys = ['actions', 'link'],
}: {
  columns: { key: string; label: string; align?: 'start' | 'end' }[];
  rows: { id: string; cells: Record<string, ReactNode> }[];
  empty?: string;
  onRowClick?: (id: string) => void;
  /** Column keys that should not trigger row navigation. */
  stopClickKeys?: string[];
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-[var(--admin-muted)]">{empty ?? '—'}</p>;
  }

  const clickable = Boolean(onRowClick);

  function handleRowKeyDown(e: KeyboardEvent<HTMLTableRowElement>, id: string) {
    if (!onRowClick) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onRowClick(id);
    }
  }

  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                className={col.align === 'end' ? 'text-end' : undefined}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className={clickable ? 'admin-table-row-clickable' : undefined}
              tabIndex={clickable ? 0 : undefined}
              role={clickable ? 'link' : undefined}
              onClick={() => onRowClick?.(row.id)}
              onKeyDown={(e) => handleRowKeyDown(e, row.id)}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={col.align === 'end' ? 'text-end' : undefined}
                  onClick={
                    stopClickKeys.includes(col.key)
                      ? (e) => e.stopPropagation()
                      : undefined
                  }
                  onKeyDown={
                    stopClickKeys.includes(col.key)
                      ? (e) => e.stopPropagation()
                      : undefined
                  }
                >
                  {row.cells[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
