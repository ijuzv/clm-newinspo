import { useMemo } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { Badge, Card } from '@heroui/react';
import { useTranslation } from '@clm/language';
import type { TestAdminRow } from '../lib/test-admin-fixture.js';

const columnHelper = createColumnHelper<TestAdminRow>();

export function TestAdminTable({ rows }: { rows: TestAdminRow[] }) {
  const { t, i18n } = useTranslation();

  const columns = useMemo(
    () => [
      columnHelper.accessor('task', { header: t('dashboard:task') }),
      columnHelper.accessor('category', { header: t('dashboard:category') }),
      columnHelper.accessor('priority', { header: t('dashboard:priority') }),
      columnHelper.accessor('status', {
        header: t('dashboard:status'),
        cell: (info) => (
          <Badge variant={info.getValue() === 'done' ? 'primary' : 'soft'}>
            {info.getValue()}
          </Badge>
        ),
      }),
    ],
    [t, i18n.language],
  );

  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <Card>
      <Card.Header>
        <Card.Title>{t('dashboard:controlPlaneTasks')}</Card.Title>
        <Card.Description>{t('dashboard:controlPlaneTasksApi')}</Card.Description>
      </Card.Header>
      <Card.Content>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b border-default-200">
                  {hg.headers.map((header) => (
                    <th key={header.id} className="p-2 font-medium">
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="border-b border-default-100">
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="p-2">
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card.Content>
    </Card>
  );
}
