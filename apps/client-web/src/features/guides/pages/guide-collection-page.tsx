import { useMemo } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { PageHeader } from '../../../components/layout/page.js';
import { FeatureScrollPage } from '../../rfp-management/components/procurement-ui.js';
import {
  EmptyState,
  ListPageFrame,
  ListViewSwitcher,
  useListViewMode,
} from '../../user-management/components/shared/entity-ui.js';
import { fetchGuideArticles } from '../api.js';
import {
  articleModel,
  collectionModel,
  mediaDetail,
  versionDetail,
} from '../components/guide-details.js';
import { GuideHero } from '../components/guide-hero.js';
import { GuideViews } from '../components/guide-views.js';

export function GuideCollectionPage({ collectionSlug }: { collectionSlug: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useListViewMode();
  const collection = useQuery({
    queryKey: ['guides', 'articles', collectionSlug],
    queryFn: () => fetchGuideArticles(collectionSlug),
  });
  const data = collection.data;

  const items = useMemo(
    () =>
      (data?.articles ?? []).map((row) => ({
        ...articleModel(t, row, data?.publishedAt ?? null),
        slug: row.slug,
      })),
    [data, t],
  );

  const summary = data
    ? collectionModel(t, { ...data, id: data.slug, articleCount: data.articles.length })
    : null;

  return (
    <FeatureScrollPage
      bodyClassName="flex min-h-0 flex-1 flex-col gap-4 !overflow-hidden"
      header={
        <PageHeader
          title={t('guides:title')}
          backTo="/guides"
          backLabel={t('guides:backToGuides')}
        />
      }
    >
      {data && summary ? (
        <GuideHero
          title={data.title}
          kicker={t('guides:collection')}
          description={data.description}
          details={[
            summary.count,
            versionDetail(t, data.version),
            mediaDetail(t, data.hasMedia),
            summary.published,
            summary.updated,
          ]}
        />
      ) : null}
      <ListPageFrame
        toolbar={
          <div className="flex w-full items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-brand-ink">{t('guides:articles')}</h3>
            <ListViewSwitcher value={viewMode} onChange={setViewMode} />
          </div>
        }
      >
        {collection.isLoading ? (
          <p className="text-sm text-brand-muted">{t('guides:loading')}</p>
        ) : null}
        {collection.isError ? (
          <p role="alert" className="text-sm text-danger">
            {t('guides:loadError')}
          </p>
        ) : null}
        {data && items.length === 0 ? <EmptyState message={t('guides:emptyArticles')} /> : null}
        {items.length > 0 ? (
          <GuideViews
            mode={viewMode}
            items={items}
            countHeader={t('guides:detail.readingTime')}
            onOpen={(row) =>
              void navigate({
                to: '/guides/$collectionSlug/$articleSlug',
                params: { collectionSlug, articleSlug: row.slug },
              })
            }
          />
        ) : null}
      </ListPageFrame>
    </FeatureScrollPage>
  );
}
