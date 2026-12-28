import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { Card, Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { fetchClients, type Client } from '../lib/query.js';

const columnHelper = createColumnHelper<Client>();

export function ClientsPage() {
  const { t, i18n } = useTranslation();
  const clientsQuery = useQuery({
    queryKey: ['clients'],
    queryFn: fetchClients,
  });

  const columns = useMemo(
    () => [
      columnHelper.accessor('slug', { header: t('dashboard:slug') }),
      columnHelper.accessor('name', { header: t('dashboard:name') }),
      columnHelper.accessor('status', { header: t('dashboard:status') }),
    ],
    [t, i18n.language],
  );

  const table = useReactTable({
    data: clientsQuery.data ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="mx-auto max-w-4xl p-6">
      <Card>
        <Card.Header>
          <Card.Title>{t('dashboard:clientsTitle')}</Card.Title>
          <Card.Description>{t('dashboard:clientsDescription')}</Card.Description>
        </Card.Header>
        <Card.Content>
          {clientsQuery.isLoading ? (
            <Spinner />
          ) : clientsQuery.isError ? (
            <p className="text-danger">{t('errors:loadClients')}</p>
          ) : (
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
          )}
        </Card.Content>
      </Card>
    </div>
  );
}
