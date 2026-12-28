import type { GuideBlock } from '@clm/guide-content';
import { clientFetch } from '../../lib/query.js';

export type GuideCollectionCard = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  publishedAt: string | null;
  updatedAt: string;
  version: number;
  articleCount: number;
  hasMedia: boolean;
};

export type GuideArticleCard = {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  updatedAt: string;
  version: number;
  hasMedia: boolean;
  readingMinutes: number;
};

export function fetchGuideCollections(page: number, pageSize: number, q?: string) {
  const search = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (q?.trim()) search.set('q', q.trim());
  return clientFetch<{
    items: GuideCollectionCard[];
    total: number;
    page: number;
    pageSize: number;
  }>(`/guides/collections?${search.toString()}`);
}

export function fetchGuideArticles(collectionSlug: string) {
  return clientFetch<{
    title: string;
    slug: string;
    description: string | null;
    publishedAt: string | null;
    updatedAt: string;
    version: number;
    hasMedia: boolean;
    articles: GuideArticleCard[];
  }>(`/guides/collections/${collectionSlug}`);
}

export function fetchGuideArticle(collectionSlug: string, articleSlug: string) {
  return clientFetch<{
    collection: { title: string; slug: string };
    article: {
      title: string;
      slug: string;
      summary: string | null;
      publishedAt: string | null;
      updatedAt: string;
      version: number;
      readingMinutes: number;
      hasMedia: boolean;
      blocks: GuideBlock[];
    };
    related: { title: string; slug: string; summary: string | null }[];
  }>(`/guides/collections/${collectionSlug}/${articleSlug}`);
}
