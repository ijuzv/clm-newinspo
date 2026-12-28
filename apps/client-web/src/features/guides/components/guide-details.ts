import {
  CalendarDaysIcon,
  ClockIcon,
  DocumentTextIcon,
  PhotoIcon,
  TagIcon,
} from '@heroicons/react/24/outline';
import type { TFunction } from 'i18next';
import { formatAppDate } from '../../../lib/datetime/format-app-date.js';
import type { GuideArticleCard, GuideCollectionCard } from '../api.js';
import type { GuideIcon } from '@clm/guide-content';

export type GuideDetail = {
  key: 'count' | 'version' | 'media' | 'published' | 'updated';
  icon: GuideIcon;
  label: string;
  value: string;
};

export type GuideItemModel = {
  id: string;
  title: string;
  description: string | null;
  version: number;
  hasMedia: boolean;
  /** Articles count for collections, reading time for articles. */
  count: GuideDetail;
  published: GuideDetail;
  updated: GuideDetail;
};

export function mediaDetail(t: TFunction, hasMedia: boolean): GuideDetail {
  return {
    key: 'media',
    icon: PhotoIcon,
    label: t('guides:detail.media'),
    value: hasMedia ? t('guides:detail.mediaIncluded') : t('guides:detail.textOnly'),
  };
}

export function versionDetail(t: TFunction, version: number): GuideDetail {
  return {
    key: 'version',
    icon: TagIcon,
    label: t('guides:detail.version'),
    value: `v${version}`,
  };
}

function dateDetail(
  t: TFunction,
  key: 'published' | 'updated',
  value: string | null,
): GuideDetail {
  return {
    key,
    icon: key === 'published' ? CalendarDaysIcon : ClockIcon,
    label: t(`guides:detail.${key}`),
    value: value ? formatAppDate(value) : '—',
  };
}

export function collectionModel(t: TFunction, row: GuideCollectionCard): GuideItemModel {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    version: row.version,
    hasMedia: row.hasMedia,
    count: {
      key: 'count',
      icon: DocumentTextIcon,
      label: t('guides:articles'),
      value: t('guides:detail.articleCount', { count: row.articleCount }),
    },
    published: dateDetail(t, 'published', row.publishedAt),
    updated: dateDetail(t, 'updated', row.updatedAt),
  };
}

export function articleModel(
  t: TFunction,
  row: GuideArticleCard,
  publishedAt: string | null,
): GuideItemModel {
  return {
    id: row.id,
    title: row.title,
    description: row.summary,
    version: row.version,
    hasMedia: row.hasMedia,
    count: {
      key: 'count',
      icon: ClockIcon,
      label: t('guides:detail.readingTime'),
      value: t('guides:detail.minRead', { count: row.readingMinutes }),
    },
    published: dateDetail(t, 'published', publishedAt),
    updated: dateDetail(t, 'updated', row.updatedAt),
  };
}
