import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from '@clm/language';
import { useModulesList, usePermissionsList } from '../../api/queries.js';
import type { Permission } from '../../api/types.js';
import {
  EmptyState,
  EntityCollection,
  EntityToolbar,
  formatSortValue,
  ListPageFrame,
  ListPagination,
  ListViewSwitcher,
  parseSortValue,
  sortParams,
  StatusBadge,
  UM_PAGE_SIZE,
  UM_PAGE_SIZE_OPTIONS,
  UmSelect,
  useClampListPage,
  useListPage,
  useListViewMode,
} from '../shared/entity-ui.js';
import { CellText, type RowTableColumn } from '../shared/row-table.js';

/** Permissions tab is view-only (no add/edit UI). */
export function PermissionsTab({ search }: { search: string }) {
  const { t } = useTranslation();
  const { page, setPage, resetPage, clampPage } = useListPage();
  const [pageSize, setPageSize] = useState(UM_PAGE_SIZE);
  const [sortValue, setSortValue] = useState('sortOrderAsc');
  const [statusFilter, setStatusFilter] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [viewMode, setViewMode] = useListViewMode();

  useEffect(() => {
    resetPage();
  }, [search, resetPage]);

  const { sortBy, sortOrder } = parseSortValue(sortValue);

  const modules = useModulesList({
    pageSize: 100,
    sortBy: 'order',
    sortOrder: 'asc',
  });
  const params = useMemo(
    () => ({
      page,
      pageSize,
      search,
      status: statusFilter || undefined,
      moduleId: moduleFilter || undefined,
      ...sortParams(sortValue),
    }),
    [page, pageSize, search, sortValue, statusFilter, moduleFilter],
  );
  const { data, isLoading, isError } = usePermissionsList(params);
  useClampListPage(data?.totalPages, clampPage);

  const columns = useMemo<RowTableColumn<Permission>[]>(
    () => [
      {
        id: 'name',
        header: t('userManagement:fields.name'),
        sortKey: 'name',
        width: 'minmax(0, 1.6fr)',
        render: (p) => <CellText value={p.name} className="font-medium" />,
      },
      {
        id: 'module',
        header: t('userManagement:fields.module'),
        width: 'minmax(0, 1fr)',
        render: (p) => <CellText value={p.moduleName} />,
      },
      {
        id: 'status',
        header: t('userManagement:fields.status'),
        sortKey: 'status',
        width: '6.5rem',
        align: 'start',
        render: (p) => <StatusBadge status={p.status} />,
      },
    ],
    [t],
  );

  return (
    <ListPageFrame
      toolbar={
        <EntityToolbar
          sortValue={sortValue}
          onSortChange={(v) => {
            setSortValue(v);
            resetPage();
          }}
          statusFilter={statusFilter}
          onStatusFilterChange={(v) => {
            setStatusFilter(v);
            resetPage();
          }}
          extraFilters={
            <UmSelect
              filter
              value={moduleFilter}
              onChange={(v) => {
                setModuleFilter(v);
                resetPage();
              }}
              placeholder={t('userManagement:filters.allModules')}
              options={[
                { id: '', label: t('userManagement:filters.allModules') },
                ...(modules.data?.items
                  .map((m) => ({
                    id: m.id,
                    label: m.name,
                  }))
                  .sort((a, b) =>
                    a.label.localeCompare(b.label, undefined, {
                      sensitivity: 'base',
                    }),
                  ) ?? []),
              ]}
            />
          }
          trailing={
            <ListViewSwitcher value={viewMode} onChange={setViewMode} />
          }
        />
      }
      footer={
        data && data.items.length > 0 ? (
          <ListPagination
            page={data.page}
            totalPages={data.totalPages}
            total={data.total}
            pageSize={data.pageSize}
            onPage={setPage}
            pageSizeOptions={UM_PAGE_SIZE_OPTIONS}
            onPageSizeChange={(n) => {
              setPageSize(n);
              resetPage();
            }}
          />
        ) : null
      }
    >
      {isLoading && (
        <p className="text-brand-muted text-sm">{t('common:loading')}</p>
      )}
      {isError && (
        <p className="text-danger text-sm">
          {t('userManagement:errors.loadFailed')}
        </p>
      )}
      {data && data.items.length === 0 && (
        <EmptyState message={t('userManagement:empty.permissions')} />
      )}
      {data && data.items.length > 0 ? (
        <EntityCollection
          mode={viewMode}
          items={data.items}
          rowKey={(p) => String(p.id)}
          columns={columns}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortColumn={(nextSortBy, nextSortOrder) => {
            setSortValue(formatSortValue(nextSortBy, nextSortOrder));
            resetPage();
          }}
          getCard={(p) => ({
            title: p.name,
            subtitle: p.moduleName ?? undefined,
            status: p.status,
          })}
          minWidth="40rem"
        />
      ) : null}
    </ListPageFrame>
  );
}
