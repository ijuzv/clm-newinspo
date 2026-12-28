import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from '@clm/language';
import { useFeaturesList } from '../../api/queries.js';
import type { Feature } from '../../api/types.js';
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
  useClampListPage,
  useListPage,
  useListViewMode,
} from '../shared/entity-ui.js';
import {
  PrimarySecondaryCell,
  CellTextLines,
  type RowTableColumn,
} from '../shared/row-table.js';

/** Features tab is view-only (no add/edit UI). */
export function FeaturesTab({ search }: { search: string }) {
  const { t } = useTranslation();
  const { page, setPage, resetPage, clampPage } = useListPage();
  const [pageSize, setPageSize] = useState(UM_PAGE_SIZE);
  const [sortValue, setSortValue] = useState('sortOrderAsc');
  const [statusFilter, setStatusFilter] = useState('');
  const [viewMode, setViewMode] = useListViewMode();

  useEffect(() => {
    resetPage();
  }, [search, resetPage]);

  const { sortBy, sortOrder } = parseSortValue(sortValue);

  const params = useMemo(
    () => ({
      page,
      pageSize,
      search,
      status: statusFilter || undefined,
      ...sortParams(sortValue),
    }),
    [page, pageSize, search, sortValue, statusFilter],
  );
  const { data, isLoading, isError } = useFeaturesList(params);
  useClampListPage(data?.totalPages, clampPage);

  const columns = useMemo<RowTableColumn<Feature>[]>(
    () => [
      {
        id: 'name',
        header: t('userManagement:fields.name'),
        sortKey: 'name',
        width: 'minmax(9rem, 1.2fr)',
        render: (f) => <PrimarySecondaryCell primary={f.name} />,
      },
      {
        id: 'description',
        header: t('userManagement:fields.description'),
        width: 'minmax(12rem, 2fr)',
        render: (f) => (
          <CellTextLines
            value={f.description}
            className="text-brand-ink/70 text-sm"
          />
        ),
      },
      {
        id: 'status',
        header: t('userManagement:fields.status'),
        sortKey: 'status',
        width: '6.5rem',
        align: 'start',
        render: (f) => <StatusBadge status={f.status} />,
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
        <EmptyState message={t('userManagement:empty.features')} />
      )}
      {data && data.items.length > 0 ? (
        <EntityCollection
          mode={viewMode}
          items={data.items}
          rowKey={(f) => String(f.id)}
          columns={columns}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortColumn={(nextSortBy, nextSortOrder) => {
            setSortValue(formatSortValue(nextSortBy, nextSortOrder));
            resetPage();
          }}
          getCard={(f) => ({
            title: f.name,
            subtitle: f.description ?? undefined,
            status: f.status,
          })}
          minWidth="40rem"
        />
      ) : null}
    </ListPageFrame>
  );
}
