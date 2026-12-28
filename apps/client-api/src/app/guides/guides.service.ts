import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ApiError } from '../user-management/common/api-error.js';
import { presignGuideDownload } from './guide-media.js';
import { hasMedia, latestDate, readingMinutes } from './guide-stats.js';

const blocksInclude = {
  where: { isActive: true },
  orderBy: { sortOrder: 'asc' as const },
};

@Injectable()
export class GuidesService {
  constructor(private readonly db: PrismaService) {}

  async collections(
    _session: UserSession,
    query: { q?: string; page?: number; pageSize?: number },
  ) {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, query.pageSize ?? 12));
    const where = this.collectionWhere(query.q);
    const [total, items] = await Promise.all([
      this.db.guideCollection.count({ where }),
      this.db.guideCollection.findMany({
        where,
        orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          articles: {
            where: { isActive: true },
            select: {
              updatedAt: true,
              blocks: { where: { isActive: true }, select: { blockType: true } },
            },
          },
        },
      }),
    ]);
    return {
      items: items.map((item) => ({
        id: item.id,
        title: item.title,
        slug: item.slug,
        description: item.description,
        publishedAt: item.publishedAt,
        updatedAt: latestDate([item.updatedAt, ...item.articles.map((a) => a.updatedAt)]),
        version: item.version,
        articleCount: item.articles.length,
        hasMedia: item.articles.some((a) => hasMedia(a.blocks)),
      })),
      total,
      page,
      pageSize,
    };
  }

  async articles(_session: UserSession, collectionSlug: string) {
    const collection = await this.collectionOrThrow(collectionSlug);
    return {
      title: collection.title,
      slug: collection.slug,
      description: collection.description,
      publishedAt: collection.publishedAt,
      updatedAt: latestDate([
        collection.updatedAt,
        ...collection.articles.map((a) => a.updatedAt),
      ]),
      version: collection.version,
      hasMedia: collection.articles.some((a) => hasMedia(a.blocks)),
      articles: collection.articles.map((article) => ({
        id: article.id,
        title: article.title,
        slug: article.slug,
        summary: article.summary,
        updatedAt: article.updatedAt,
        version: article.version,
        hasMedia: hasMedia(article.blocks),
        readingMinutes: readingMinutes(article.blocks),
      })),
    };
  }

  async article(_session: UserSession, collectionSlug: string, articleSlug: string) {
    const collection = await this.collectionOrThrow(collectionSlug);
    const article = collection.articles.find((row) => row.slug === articleSlug);
    if (!article) throw new ApiError('ENTITY_NOT_FOUND', 'Article was not found.');
    const related = [...collection.articles]
      .filter((row) => row.id !== article.id)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .slice(0, 4)
      .map((row) => ({ title: row.title, slug: row.slug, summary: row.summary }));
    const blocks = await this.withMedia(article.blocks);
    return {
      collection: { title: collection.title, slug: collection.slug },
      article: {
        title: article.title,
        slug: article.slug,
        summary: article.summary,
        publishedAt: collection.publishedAt,
        updatedAt: article.updatedAt,
        version: article.version,
        readingMinutes: readingMinutes(article.blocks),
        hasMedia: hasMedia(article.blocks),
        blocks,
      },
      related,
    };
  }

  private async collectionOrThrow(collectionSlug: string) {
    const collection = await this.db.guideCollection.findFirst({
      where: { slug: collectionSlug, isActive: true },
      include: {
        articles: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
          include: { blocks: blocksInclude },
        },
      },
    });
    if (!collection) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Guide collection was not found.');
    }
    return collection;
  }

  private collectionWhere(q?: string) {
    const term = q?.trim();
    return {
      isActive: true,
      ...(term
        ? {
            OR: [
              { title: { contains: term, mode: 'insensitive' as const } },
              { description: { contains: term, mode: 'insensitive' as const } },
              {
                articles: {
                  some: {
                    isActive: true,
                    OR: [
                      { title: { contains: term, mode: 'insensitive' as const } },
                      { summary: { contains: term, mode: 'insensitive' as const } },
                      { blocks: { some: blockTextWhere(term) } },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    };
  }

  private async withMedia<T extends { config: unknown }>(blocks: T[]) {
    const keys = new Set<string>();
    for (const block of blocks) collectFileKeys(block.config, keys);
    const urls = new Map<string, string | null>();
    await Promise.all(
      [...keys].map(async (key) => {
        urls.set(key, await presignGuideDownload(key));
      }),
    );
    return blocks.map((block) => ({
      ...block,
      config: attachUrls(block.config, urls),
    }));
  }
}

/** ponytail: caption plus the first 8 files in a block. A full jsonb text scan is the upgrade. */
function blockTextWhere(term: string) {
  const paths = [
    ['caption'],
    ['file', 'originalFileName'],
    ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((index) => [
      ['files', String(index), 'originalFileName'],
      ['files', String(index), 'label'],
    ]),
  ];
  return {
    isActive: true,
    OR: [
      { body: { contains: term, mode: 'insensitive' as const } },
      ...paths.map((path) => ({ config: { path, string_contains: term } })),
    ],
  };
}

function collectFileKeys(config: unknown, keys: Set<string>) {
  if (!config || typeof config !== 'object') return;
  const record = config as {
    file?: { fileKey?: string };
    files?: { fileKey?: string }[];
  };
  if (record.file?.fileKey) keys.add(record.file.fileKey);
  for (const file of record.files ?? []) {
    if (file.fileKey) keys.add(file.fileKey);
  }
}

function attachUrls(config: unknown, urls: Map<string, string | null>) {
  if (!config || typeof config !== 'object') return config;
  const next = structuredClone(config) as {
    file?: { fileKey?: string; url?: string | null };
    files?: { fileKey?: string; url?: string | null }[];
  };
  if (next.file?.fileKey) next.file.url = urls.get(next.file.fileKey) ?? null;
  for (const file of next.files ?? []) {
    if (file.fileKey) file.url = urls.get(file.fileKey) ?? null;
  }
  return next;
}
