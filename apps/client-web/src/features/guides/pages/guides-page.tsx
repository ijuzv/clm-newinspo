import { useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BookOpenIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { PageHeader } from '../../../components/layout/page.js';
import { FeatureScrollPage } from '../../rfp-management/components/procurement-ui.js';
import {
  EmptyState,
  EntitySearch,
  ListPageFrame,
  ListPagination,
  ListViewSwitcher,
  UM_PAGE_SIZE,
  UM_PAGE_SIZE_OPTIONS,
  useClampListPage,
  useListPage,
  useListViewMode,
} from '../../user-management/components/shared/entity-ui.js';
import { useDebouncedValue } from '../../../lib/use-debounced-value.js';
import { fetchGuideCollections } from '../api.js';
import { collectionModel } from '../components/guide-details.js';
import { GuideViews } from '../components/guide-views.js';

export function GuidesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { page, setPage, resetPage, clampPage } = useListPage();
  const [pageSize, setPageSize] = useState(UM_PAGE_SIZE);
  const [draft, setDraft] = useState('');
  const query = useDebouncedValue(draft);
  const [viewMode, setViewMode] = useListViewMode();

  const collections = useQuery({
    queryKey: ['guides', 'collections', page, pageSize, query],
    queryFn: () => fetchGuideCollections(page, pageSize, query),
    placeholderData: keepPreviousData,
  });
  const data = collections.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : undefined;
  useClampListPage(totalPages, clampPage);

  const items = useMemo(
    () => (data?.items ?? []).map((row) => ({ ...collectionModel(t, row), slug: row.slug })),
    [data?.items, t],
  );

  return (
    <FeatureScrollPage
      bodyClassName="flex min-h-0 flex-1 flex-col !overflow-hidden"
      header={
        <PageHeader
          title={t('guides:title')}
          description={t('guides:description')}
          icon={BookOpenIcon}
        />
      }
    >
      <ListPageFrame
        toolbar={
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <EntitySearch
              value={draft}
              onChange={(value) => {
                setDraft(value);
                resetPage();
              }}
              className="relative block w-full min-w-0 sm:w-52 sm:flex-none md:w-68"
            />
            <ListViewSwitcher value={viewMode} onChange={setViewMode} />
          </div>
        }
        footer={
          data && data.items.length > 0 ? (
            <ListPagination
              page={data.page}
              totalPages={totalPages ?? 1}
              total={data.total}
              pageSize={pageSize}
              onPage={setPage}
              pageSizeOptions={UM_PAGE_SIZE_OPTIONS}
              onPageSizeChange={(size) => {
                setPageSize(size);
                resetPage();
              }}
            />
          ) : null
        }
      >
        {collections.isLoading ? (
          <p className="text-sm text-brand-muted">{t('guides:loading')}</p>
        ) : null}
        {collections.isError ? (
          <p role="alert" className="text-sm text-danger">
            {t('guides:loadError')}
          </p>
        ) : null}
        {data && data.items.length === 0 ? (
          <EmptyState message={query ? t('guides:noResults') : t('guides:emptyCollections')} />
        ) : null}
        {items.length > 0 ? (
          <GuideViews
            mode={viewMode}
            items={items}
            countHeader={t('guides:articles')}
            onOpen={(row) =>
              void navigate({ to: '/guides/$collectionSlug', params: { collectionSlug: row.slug } })
            }
          />
        ) : null}
      </ListPageFrame>
    </FeatureScrollPage>
  );
}
