import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@clm/admin-database';
import { AdminPrismaService } from '@clm/admin-database';
import { ApiError } from '../common/api-error.js';
import { ClientDatabaseSyncService } from '../clients/client-database-sync.service.js';
import {
  normalizeGuideBlocks,
  slugifyGuideTitle,
  type GuideBlockInput,
} from './guide-blocks.js';
import { presignGuideDownload, presignGuideUpload } from './guide-media.js';
import { articleChanged, collectionChanged, collectionVersionChanged } from './guide-copy.js';
import { resolveArticleModule } from './resolve-article-module.js';
import type { GuideSyncCollection } from './sync-guides.js';

type ArticleInput = {
  id?: string;
  title: string;
  summary?: string | null;
  moduleCode?: string | null;
  sortOrder?: number;
  blocks?: GuideBlockInput[];
};

type SaveGuideInput = {
  title: string;
  description?: string | null;
  sortOrder?: number;
  articles?: ArticleInput[];
};

const articleInclude = {
  where: { isActive: true },
  orderBy: { sortOrder: 'asc' as const },
  include: {
    blocks: {
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' as const },
    },
  },
};

@Injectable()
export class GuidesService {
  constructor(
    private readonly db: AdminPrismaService,
    private readonly clientDbSync: ClientDatabaseSyncService,
  ) {}

  async list(query: {
    q?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const q = query.q?.trim();
    const where: Prisma.GuideCollectionWhereInput = {
      isActive: true,
      ...(query.status === 'draft' || query.status === 'published'
        ? { status: query.status }
        : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
              {
                articles: {
                  some: {
                    isActive: true,
                    OR: [
                      { title: { contains: q, mode: 'insensitive' } },
                      { summary: { contains: q, mode: 'insensitive' } },
                      { blocks: { some: blockTextWhere(q) } },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [total, rows, sync] = await Promise.all([
      this.db.guideCollection.count({ where }),
      this.db.guideCollection.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          _count: { select: { articles: { where: { isActive: true } } } },
          articles: {
            where: { isActive: true },
            select: {
              blocks: {
                where: { isActive: true, blockType: { in: ['image', 'video', 'file'] } },
                select: { id: true },
                take: 1,
              },
            },
          },
        },
      }),
      this.syncState(),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        title: row.title,
        slug: row.slug,
        description: row.description,
        status: row.status,
        publishedAt: row.publishedAt,
        updatedAt: row.updatedAt,
        version: row.version,
        articleCount: row._count.articles,
        hasMedia: row.articles.some((a) => a.blocks.length > 0),
      })),
      total,
      page,
      pageSize,
      sync,
    };
  }

  async get(id: string) {
    const row = await this.findOrThrow(id);
    return this.withMedia(row);
  }

  async relatedModules() {
    const rows = await this.db.catalogModule.findMany({
      where: { isActive: true, isAddon: false },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
      select: { id: true, code: true, name: true },
    });
    return {
      items: [
        ...rows.map((row) => ({ id: row.id, code: row.code, name: row.name })),
        { id: null as string | null, code: 'others', name: 'Others' },
      ],
    };
  }

  async create(input: SaveGuideInput, actorId: string) {
    const title = this.requireTitle(input.title);
    const slug = await this.uniqueCollectionSlug(title);
    const articles = await this.normalizeArticles(input.articles, false);
    const id = crypto.randomUUID();

    await this.db.$transaction(async (tx) => {
      await tx.guideCollection.create({
        data: {
          id,
          title,
          slug,
          description: input.description?.trim() || null,
          sortOrder: input.sortOrder ?? 0,
          status: 'draft',
          createdBy: actorId,
          updatedBy: actorId,
        },
      });
      // Drafts are invisible to tenants, so creating one never needs a sync.
      await this.writeArticles(tx, id, articles, actorId);
    });

    return this.get(id);
  }

  async update(id: string, input: SaveGuideInput, actorId: string) {
    const existing = await this.findOrThrow(id);
    const title = this.requireTitle(input.title);
    const articles = await this.normalizeArticles(input.articles, false);
    const next = {
      title,
      description: input.description?.trim() || null,
      sortOrder: input.sortOrder ?? existing.sortOrder,
    };

    await this.db.$transaction(async (tx) => {
      await tx.guideCollection.update({
        where: { id },
        data: {
          ...next,
          updatedBy: actorId,
          ...(collectionVersionChanged(existing, next) ? { version: { increment: 1 } } : {}),
        },
      });
      const articlesChanged = await this.writeArticles(tx, id, articles, actorId);
      if (
        existing.status === 'published' &&
        (articlesChanged || collectionChanged(existing, next))
      ) {
        await this.markPending(tx);
      }
    });

    return this.get(id);
  }

  async publish(id: string, actorId: string) {
    const existing = await this.findOrThrow(id);
    const missing = existing.articles.filter(
      (article) => !article.moduleCode?.trim(),
    );
    if (missing.length > 0) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Each article needs a related module before publish.',
      );
    }
    await this.db.$transaction(async (tx) => {
      await tx.guideCollection.update({
        where: { id },
        data: {
          status: 'published',
          publishedAt: existing.publishedAt ?? new Date(),
          updatedBy: actorId,
        },
      });
      if (existing.status !== 'published') await this.markPending(tx);
    });
    return this.get(id);
  }

  async unpublish(id: string, actorId: string) {
    const existing = await this.findOrThrow(id);
    await this.db.$transaction(async (tx) => {
      await tx.guideCollection.update({
        where: { id },
        data: { status: 'draft', updatedBy: actorId },
      });
      if (existing.status === 'published') await this.markPending(tx);
    });
    return this.get(id);
  }

  async remove(id: string, actorId: string) {
    const existing = await this.findOrThrow(id);
    await this.db.$transaction(async (tx) => {
      await tx.guideCollection.update({
        where: { id },
        data: { isActive: false, updatedBy: actorId },
      });
      await tx.guideArticle.updateMany({
        where: { collectionId: id },
        data: { isActive: false, updatedBy: actorId },
      });
      if (existing.status === 'published') await this.markPending(tx);
    });
    return { id };
  }

  syncTenants() {
    return this.db.tenant.findMany({
      where: { isActive: true },
      select: { id: true, name: true, slug: true, guideSyncPending: true },
      orderBy: [{ guideSyncPending: 'desc' }, { name: 'asc' }],
    });
  }

  async syncTenant(tenantId: string) {
    const tenant = await this.db.tenant.findFirst({
      where: { id: tenantId, isActive: true },
      select: { id: true, slug: true, region: { select: { code: true } } },
    });
    if (!tenant) throw new ApiError('ENTITY_NOT_FOUND', 'Tenant was not found.');
    const client = await this.db.client.findFirst({
      where: { slug: tenant.slug },
      include: { infrastructures: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    const infra = client?.infrastructures[0];

    // Cleared before the snapshot so an edit made mid-sync flags the tenant again.
    await this.setTenantPending(tenant.id, false);
    try {
      await this.clientDbSync.syncGuidesDirectly({
        tenantSlug: tenant.slug,
        secretArn: infra?.databaseSecretArn,
        awsRegion: infra?.awsRegion || tenant.region.code,
        dbClusterIdentifier: infra?.dbClusterIdentifier,
        sqsQueueName: infra?.sqsQueueName,
        collections: await this.publishedSnapshot(),
      });
    } catch (err) {
      await this.setTenantPending(tenant.id, true);
      throw new ServiceUnavailableException(
        `Guide sync to ${tenant.slug} failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    return { id: tenant.id, guideSyncPending: false };
  }

  private setTenantPending(id: string, guideSyncPending: boolean) {
    return this.db.tenant.update({ where: { id }, data: { guideSyncPending } });
  }

  presignUpload(body: { filename?: string; contentType?: string }) {
    return presignGuideUpload({
      filename: body.filename ?? '',
      contentType: body.contentType ?? '',
    });
  }

  private async publishedSnapshot(): Promise<GuideSyncCollection[]> {
    const rows = await this.db.guideCollection.findMany({
      where: { isActive: true, status: 'published' },
      include: { articles: articleInclude },
      orderBy: { sortOrder: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      slug: row.slug,
      description: row.description,
      publishedAt: row.publishedAt,
      sortOrder: row.sortOrder,
      version: row.version,
      articles: row.articles.map((article) => ({
        id: article.id,
        title: article.title,
        slug: article.slug,
        summary: article.summary,
        moduleCode: article.moduleCode,
        sortOrder: article.sortOrder,
        version: article.version,
        blocks: article.blocks.map((block) => ({
          id: block.id,
          blockType: block.blockType,
          sortOrder: block.sortOrder,
          body: block.body,
          config: block.config,
        })),
      })),
    }));
  }

  private async writeArticles(
    tx: Prisma.TransactionClient,
    collectionId: string,
    articles: Awaited<ReturnType<GuidesService['normalizeArticles']>>,
    actorId: string,
  ): Promise<boolean> {
    const keep = articles.map((article) => article.id);
    const removed = await tx.guideArticle.updateMany({
      where: {
        collectionId,
        isActive: true,
        ...(keep.length > 0 ? { id: { notIn: keep } } : {}),
      },
      data: { isActive: false, updatedBy: actorId },
    });
    let anyChanged = removed.count > 0;

    for (const article of articles) {
      const existing = await tx.guideArticle.findUnique({
        where: { id: article.id },
        select: {
          slug: true,
          title: true,
          summary: true,
          moduleCode: true,
          sortOrder: true,
          isActive: true,
          blocks: {
            where: { isActive: true },
            select: { blockType: true, sortOrder: true, body: true, config: true },
          },
        },
      });
      const changed = articleChanged(existing, article);
      anyChanged ||=
        changed ||
        !existing?.isActive ||
        existing.sortOrder !== article.sortOrder;
      const slug =
        existing?.slug ??
        (await this.uniqueArticleSlug(tx, collectionId, article.title, article.id));
      await tx.guideArticle.upsert({
        where: { id: article.id },
        create: {
          id: article.id,
          collectionId,
          title: article.title,
          slug,
          summary: article.summary,
          moduleCode: article.moduleCode,
          sortOrder: article.sortOrder,
          isActive: true,
          createdBy: actorId,
          updatedBy: actorId,
        },
        update: {
          title: article.title,
          summary: article.summary,
          moduleCode: article.moduleCode,
          sortOrder: article.sortOrder,
          isActive: true,
          updatedBy: actorId,
          ...(changed ? { version: { increment: 1 } } : {}),
        },
      });
      await tx.guideArticleBlock.deleteMany({ where: { articleId: article.id } });
      if (article.blocks.length > 0) {
        await tx.guideArticleBlock.createMany({
          data: article.blocks.map((block) => ({
            id: block.id,
            articleId: article.id,
            blockType: block.blockType,
            sortOrder: block.sortOrder,
            body: block.body,
            config: block.config as Prisma.InputJsonValue,
            isActive: true,
          })),
        });
      }
    }
    return anyChanged;
  }

  private async normalizeArticles(
    articles: ArticleInput[] | undefined,
    requireModule: boolean,
  ) {
    const rows = articles ?? [];
    const out: {
      id: string;
      title: string;
      summary: string | null;
      moduleCode: string | null;
      sortOrder: number;
      blocks: ReturnType<typeof normalizeGuideBlocks>;
    }[] = [];
    for (let index = 0; index < rows.length; index += 1) {
      const article = rows[index]!;
      const title = article.title?.trim();
      if (!title) {
        throw new ApiError('VALIDATION_ERROR', 'Each article needs a title.');
      }
      const module = await resolveArticleModule(
        this.db,
        { moduleCode: article.moduleCode },
        { require: requireModule },
      );
      out.push({
        id: article.id?.trim() || crypto.randomUUID(),
        title,
        summary: article.summary?.trim() || null,
        moduleCode: module.moduleCode,
        sortOrder: Number.isFinite(article.sortOrder) ? Number(article.sortOrder) : index,
        blocks: normalizeGuideBlocks(article.blocks),
      });
    }
    return out;
  }

  private async uniqueCollectionSlug(titleOrSlug: string, ignoreId?: string) {
    const base = slugifyGuideTitle(titleOrSlug);
    return this.nextSlug(base, async (slug) => {
      const found = await this.db.guideCollection.findFirst({
        where: {
          slug,
          isActive: true,
          ...(ignoreId ? { id: { not: ignoreId } } : {}),
        },
        select: { id: true },
      });
      return Boolean(found);
    });
  }

  private async uniqueArticleSlug(
    tx: Prisma.TransactionClient,
    collectionId: string,
    title: string,
    ignoreId: string,
  ) {
    const base = slugifyGuideTitle(title);
    return this.nextSlug(base, async (slug) => {
      const found = await tx.guideArticle.findFirst({
        where: {
          collectionId,
          slug,
          isActive: true,
          id: { not: ignoreId },
        },
        select: { id: true },
      });
      return Boolean(found);
    });
  }

  private async nextSlug(base: string, taken: (slug: string) => Promise<boolean>) {
    let slug = base;
    let n = 2;
    while (await taken(slug)) {
      slug = `${base}-${n}`;
      n += 1;
    }
    return slug;
  }

  private markPending(tx: Prisma.TransactionClient) {
    return tx.tenant.updateMany({
      where: { isActive: true, guideSyncPending: false },
      data: { guideSyncPending: true },
    });
  }

  private async syncState() {
    const pendingTenants = await this.db.tenant.count({
      where: { isActive: true, guideSyncPending: true },
    });
    return { pending: pendingTenants > 0, pendingTenants };
  }

  private async findOrThrow(id: string) {
    const row = await this.db.guideCollection.findFirst({
      where: { id, isActive: true },
      include: { articles: articleInclude },
    });
    if (!row) throw new ApiError('ENTITY_NOT_FOUND', 'Guide collection was not found.');
    return row;
  }

  private requireTitle(title: string | undefined) {
    const value = title?.trim();
    if (!value) throw new ApiError('VALIDATION_ERROR', 'Title is required.');
    return value;
  }

  private async withMedia<T extends { articles: { blocks: { config: unknown }[] }[] }>(
    row: T,
  ): Promise<T> {
    const keys = new Set<string>();
    for (const article of row.articles) {
      for (const block of article.blocks) collectFileKeys(block.config, keys);
    }
    const urls = new Map<string, string | null>();
    await Promise.all(
      [...keys].map(async (key) => {
        urls.set(key, await presignGuideDownload(key));
      }),
    );
    for (const article of row.articles) {
      for (const block of article.blocks) {
        block.config = attachUrls(block.config, urls);
      }
    }
    return row;
  }
}

/** ponytail: caption plus the first 8 files in a block. A full jsonb text scan is the upgrade. */
function blockTextWhere(term: string): Prisma.GuideArticleBlockWhereInput {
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
      { body: { contains: term, mode: 'insensitive' } },
      ...paths.map((path) => ({ config: { path, string_contains: term } })),
    ],
  };
}

function collectFileKeys(config: unknown, keys: Set<string>) {
  if (!config || typeof config !== 'object') return;
  const record = config as { file?: { fileKey?: string }; files?: { fileKey?: string }[] };
  if (record.file?.fileKey) keys.add(record.file.fileKey);
  for (const file of record.files ?? []) {
    if (file.fileKey) keys.add(file.fileKey);
  }
}

function attachUrls(config: unknown, urls: Map<string, string | null>) {
  if (!config || typeof config !== 'object') return config;
  const record = config as {
    file?: { fileKey?: string; url?: string | null };
    files?: { fileKey?: string; url?: string | null }[];
  };
  if (record.file?.fileKey) record.file.url = urls.get(record.file.fileKey) ?? null;
  for (const file of record.files ?? []) {
    if (file.fileKey) file.url = urls.get(file.fileKey) ?? null;
  }
  return record;
}
