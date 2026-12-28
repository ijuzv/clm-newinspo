import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from '@clm/language';
import { useFeaturesList, useModulesList } from '../../api/queries.js';
import type { Module } from '../../api/types.js';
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
import {
  CellText,
  CellTextLines,
  type RowTableColumn,
} from '../shared/row-table.js';

/** Modules tab is view-only (no add/edit UI). */
export function ModulesTab({ search }: { search: string }) {
  const { t } = useTranslation();
  const { page, setPage, resetPage, clampPage } = useListPage();
  const [pageSize, setPageSize] = useState(UM_PAGE_SIZE);
  const [sortValue, setSortValue] = useState('sortOrderAsc');
  const [statusFilter, setStatusFilter] = useState('');
  const [featureFilter, setFeatureFilter] = useState('');
  const [viewMode, setViewMode] = useListViewMode();

  useEffect(() => {
    resetPage();
  }, [search, resetPage]);

  const { sortBy, sortOrder } = parseSortValue(sortValue);

  const features = useFeaturesList({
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
      featureId: featureFilter || undefined,
      ...sortParams(sortValue),
    }),
    [page, pageSize, search, sortValue, statusFilter, featureFilter],
  );
  const { data, isLoading, isError } = useModulesList(params);
  useClampListPage(data?.totalPages, clampPage);

  const columns = useMemo<RowTableColumn<Module>[]>(
    () => [
      {
        id: 'name',
        header: t('userManagement:fields.name'),
        sortKey: 'name',
        width: 'minmax(0, 1.4fr)',
        render: (m) => <CellText value={m.name} className="font-medium" />,
      },
      {
        id: 'feature',
        header: t('userManagement:fields.feature'),
        width: 'minmax(0, 1fr)',
        render: (m) => <CellText value={m.featureName} />,
      },
      {
        id: 'description',
        header: t('userManagement:fields.description'),
        width: 'minmax(11rem, 2fr)',
        render: (m) => (
          <CellTextLines
            value={m.description}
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
        render: (m) => <StatusBadge status={m.status} />,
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
              value={featureFilter}
              onChange={(v) => {
                setFeatureFilter(v);
                resetPage();
              }}
              placeholder={t('userManagement:filters.allFeatures')}
              options={[
                { id: '', label: t('userManagement:filters.allFeatures') },
                ...(features.data?.items
                  .map((f) => ({
                    id: f.id,
                    label: f.name,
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
        <EmptyState message={t('userManagement:empty.modules')} />
      )}
      {data && data.items.length > 0 ? (
        <EntityCollection
          mode={viewMode}
          items={data.items}
          rowKey={(m) => String(m.id)}
          columns={columns}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortColumn={(nextSortBy, nextSortOrder) => {
            setSortValue(formatSortValue(nextSortBy, nextSortOrder));
            resetPage();
          }}
          getCard={(m) => ({
            title: m.name,
            subtitle: m.featureName ?? m.description ?? undefined,
            status: m.status,
            meta: m.description ? [m.description] : undefined,
          })}
          minWidth="48rem"
        />
      ) : null}
    </ListPageFrame>
  );
}
