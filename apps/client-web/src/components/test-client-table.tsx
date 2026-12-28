import { useMemo } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { Badge, Card } from '@heroui/react';
import { useTranslation } from '@clm/language';
import type { TestClientRow } from '../lib/test-client-fixture.js';

const columnHelper = createColumnHelper<TestClientRow>();

export function TestClientTable({ rows }: { rows: TestClientRow[] }) {
  const { t, i18n } = useTranslation();

  const columns = useMemo(
    () => [
      columnHelper.accessor('reference', {
        header: t('dashboard:reference'),
      }),
      columnHelper.accessor('title', { header: t('dashboard:title') }),
      columnHelper.accessor('counterparty', {
        header: t('dashboard:counterparty'),
      }),
      columnHelper.accessor('value', {
        header: t('dashboard:value'),
        cell: (info) => `$${Number(info.getValue()).toLocaleString()}`,
      }),
      columnHelper.accessor('status', {
        header: t('dashboard:status'),
        cell: (info) => (
          <Badge variant={info.getValue() === 'active' ? 'primary' : 'soft'}>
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
        <Card.Title>{t('dashboard:tenantContracts')}</Card.Title>
        <Card.Description>{t('dashboard:tenantContractsApi')}</Card.Description>
      </Card.Header>
      <Card.Content>
        <div className="clm-scroll-table max-h-full">
          <table className="text-start text-sm">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b border-brand-border">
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
                <tr key={row.id} className="border-b border-brand-border">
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
