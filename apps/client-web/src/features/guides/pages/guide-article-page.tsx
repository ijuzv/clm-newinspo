import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { GuideContentRenderer } from '@clm/guide-content';
import { useTranslation } from '@clm/language';
import { Page, PageHeader } from '../../../components/layout/page.js';
import { fetchGuideArticle } from '../api.js';
import { GuideIconTile } from '../components/guide-card.js';

export function GuideArticlePage({
  collectionSlug,
  articleSlug,
}: {
  collectionSlug: string;
  articleSlug: string;
}) {
  const { t } = useTranslation();
  const article = useQuery({
    queryKey: ['guides', 'article', collectionSlug, articleSlug],
    queryFn: () => fetchGuideArticle(collectionSlug, articleSlug),
  });
  const data = article.data;

  return (
    <Page width="wide">
      <PageHeader
        title={data?.article.title ?? t('guides:article')}
        description={data?.article.summary ?? undefined}
        backTo={`/guides/${collectionSlug}`}
        backLabel={t('guides:backToCollection')}
      />
      {article.isLoading ? <p className="text-sm text-brand-muted">{t('guides:loading')}</p> : null}
      {article.isError ? (
        <p role="alert" className="text-sm text-danger">
          {t('guides:loadError')}
        </p>
      ) : null}
      {data ? (
        <div className="guide-article-layout">
            <article className="guide-article-stage">
              <GuideContentRenderer blocks={data.article.blocks} />
            </article>
            {data.related.length > 0 ? (
              <aside className="guide-related" aria-labelledby="guide-related-title">
                <h2 id="guide-related-title">{t('guides:related')}</h2>
                <ul>
                  {data.related.map((related) => (
                    <li key={related.slug}>
                      <Link
                        to="/guides/$collectionSlug/$articleSlug"
                        params={{ collectionSlug, articleSlug: related.slug }}
                        className="group"
                      >
                        <GuideIconTile title={related.title} size="sm" />
                        <span className="min-w-0">
                          <strong className="group-hover:text-primary">{related.title}</strong>
                          {related.summary ? <span>{related.summary}</span> : null}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </aside>
            ) : null}
        </div>
      ) : null}
    </Page>
  );
}
