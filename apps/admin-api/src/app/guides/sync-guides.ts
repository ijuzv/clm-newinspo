import type pg from 'pg';
import { buildGuideChunkDrafts } from './guide-chunk-text.js';
import { idsToDeactivate } from './guide-copy.js';

export type GuideSyncBlock = {
  id: string;
  blockType: string;
  sortOrder: number;
  body: string | null;
  config: unknown;
};

export type GuideSyncArticle = {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  moduleCode: string | null;
  sortOrder: number;
  version: number;
  blocks: GuideSyncBlock[];
};

export type GuideSyncCollection = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  publishedAt: Date | null;
  sortOrder: number;
  version: number;
  articles: GuideSyncArticle[];
};

export type GuideSyncResult = {
  syncedArticleIds: string[];
};

export async function upsertGuides(
  client: pg.Client,
  collections: GuideSyncCollection[],
): Promise<GuideSyncResult> {
  const syncedArticleIds: string[] = [];
  const existing = await client.query<{ id: string }>(
    'SELECT id FROM guides."guideCollections"',
  );
  const drop = idsToDeactivate(
    existing.rows.map((row) => row.id),
    collections.map((row) => row.id),
  );
  if (drop.length > 0) {
    await client.query(
      `UPDATE guides."guideCollections"
       SET "isActive" = false, "updatedAt" = NOW()
       WHERE id = ANY($1::uuid[])`,
      [drop],
    );
    const deactivated = await client.query<{ id: string }>(
      `UPDATE guides."guideArticles"
       SET "isActive" = false, "updatedAt" = NOW()
       WHERE "collectionId" = ANY($1::uuid[])
       RETURNING id`,
      [drop],
    );
    if (deactivated.rows.length > 0) {
      await client.query(
        `UPDATE ai."guideArticleChunks"
         SET "isActive" = false, "updatedAt" = NOW()
         WHERE "guideArticleId" = ANY($1::uuid[])`,
        [deactivated.rows.map((row) => row.id)],
      );
    }
  }

  for (const collection of collections) {
    await client.query(
      `INSERT INTO guides."guideCollections" (
         id, title, slug, description, "publishedAt", "sortOrder", version, "isActive", "createdAt", "updatedAt"
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,true,NOW(),NOW())
       ON CONFLICT (id) DO UPDATE SET
         title = EXCLUDED.title,
         slug = EXCLUDED.slug,
         description = EXCLUDED.description,
         "publishedAt" = EXCLUDED."publishedAt",
         "sortOrder" = EXCLUDED."sortOrder",
         "isActive" = true,
         "updatedAt" = CASE WHEN guides."guideCollections".version IS DISTINCT FROM EXCLUDED.version
           THEN NOW() ELSE guides."guideCollections"."updatedAt" END,
         version = EXCLUDED.version`,
      [
        collection.id,
        collection.title,
        collection.slug,
        collection.description,
        collection.publishedAt,
        collection.sortOrder,
        collection.version,
      ],
    );

    const articleIds = collection.articles.map((article) => article.id);
    if (articleIds.length === 0) {
      const deactivated = await client.query<{ id: string }>(
        `UPDATE guides."guideArticles"
         SET "isActive" = false, "updatedAt" = NOW()
         WHERE "collectionId" = $1
         RETURNING id`,
        [collection.id],
      );
      if (deactivated.rows.length > 0) {
        await client.query(
          `UPDATE ai."guideArticleChunks"
           SET "isActive" = false, "updatedAt" = NOW()
           WHERE "guideArticleId" = ANY($1::uuid[])`,
          [deactivated.rows.map((row) => row.id)],
        );
      }
    } else {
      const deactivated = await client.query<{ id: string }>(
        `UPDATE guides."guideArticles"
         SET "isActive" = false, "updatedAt" = NOW()
         WHERE "collectionId" = $1
           AND NOT (id = ANY($2::uuid[]))
         RETURNING id`,
        [collection.id, articleIds],
      );
      if (deactivated.rows.length > 0) {
        await client.query(
          `UPDATE ai."guideArticleChunks"
           SET "isActive" = false, "updatedAt" = NOW()
           WHERE "guideArticleId" = ANY($1::uuid[])`,
          [deactivated.rows.map((row) => row.id)],
        );
      }
    }

    for (const article of collection.articles) {
      await client.query(
        `INSERT INTO guides."guideArticles" (
           id, "collectionId", title, slug, summary, "moduleCode",
           "sortOrder", version, "isActive", "createdAt", "updatedAt"
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,NOW(),NOW())
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title,
           slug = EXCLUDED.slug,
           summary = EXCLUDED.summary,
           "moduleCode" = EXCLUDED."moduleCode",
           "sortOrder" = EXCLUDED."sortOrder",
           "isActive" = true,
           "updatedAt" = CASE WHEN guides."guideArticles".version IS DISTINCT FROM EXCLUDED.version
             THEN NOW() ELSE guides."guideArticles"."updatedAt" END,
           version = EXCLUDED.version`,
        [
          article.id,
          collection.id,
          article.title,
          article.slug,
          article.summary,
          article.moduleCode,
          article.sortOrder,
          article.version,
        ],
      );

      const blockIds = article.blocks.map((block) => block.id);
      if (blockIds.length === 0) {
        await client.query(
          `UPDATE guides."guideArticleBlocks"
           SET "isActive" = false, "updatedAt" = NOW()
           WHERE "articleId" = $1`,
          [article.id],
        );
      } else {
        await client.query(
          `UPDATE guides."guideArticleBlocks"
           SET "isActive" = false, "updatedAt" = NOW()
           WHERE "articleId" = $1
             AND NOT (id = ANY($2::uuid[]))`,
          [article.id, blockIds],
        );
      }

      for (const block of article.blocks) {
        await client.query(
          `INSERT INTO guides."guideArticleBlocks" (
             id, "articleId", "blockType", "sortOrder", body, config, "isActive", "createdAt", "updatedAt"
           ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,true,NOW(),NOW())
           ON CONFLICT (id) DO UPDATE SET
             "blockType" = EXCLUDED."blockType",
             "sortOrder" = EXCLUDED."sortOrder",
             body = EXCLUDED.body,
             config = EXCLUDED.config,
             "isActive" = true,
             "updatedAt" = NOW()`,
          [
            block.id,
            article.id,
            block.blockType,
            block.sortOrder,
            block.body,
            JSON.stringify(block.config ?? {}),
          ],
        );
      }

      await rebuildArticleChunks(client, {
        articleId: article.id,
        moduleCode: article.moduleCode ?? 'others',
        articleVersion: article.version,
        blocks: article.blocks,
      });

      syncedArticleIds.push(article.id);
    }
  }

  return { syncedArticleIds };
}

async function rebuildArticleChunks(
  client: pg.Client,
  input: {
    articleId: string;
    moduleCode: string;
    articleVersion: number;
    blocks: GuideSyncBlock[];
  },
): Promise<void> {
  const drafts = buildGuideChunkDrafts(input.blocks);
  const keepBlockIds = drafts.map((draft) => draft.blockId);

  if (keepBlockIds.length === 0) {
    await client.query(
      `UPDATE ai."guideArticleChunks"
       SET "isActive" = false, "updatedAt" = NOW()
       WHERE "guideArticleId" = $1 AND "isActive" = true`,
      [input.articleId],
    );
    return;
  }

  await client.query(
    `UPDATE ai."guideArticleChunks"
     SET "isActive" = false, "updatedAt" = NOW()
     WHERE "guideArticleId" = $1
       AND "isActive" = true
       AND NOT ("blockId" = ANY($2::uuid[]))`,
    [input.articleId, keepBlockIds],
  );

  for (const draft of drafts) {
    const existing = await client.query<{
      id: string;
      contentHash: string;
      status: string;
    }>(
      `SELECT id, "contentHash", status
       FROM ai."guideArticleChunks"
       WHERE "guideArticleId" = $1 AND "blockId" = $2 AND "isActive" = true
       LIMIT 1`,
      [input.articleId, draft.blockId],
    );
    const row = existing.rows[0];
    if (row && row.contentHash === draft.contentHash && row.status === 'completed') {
      await client.query(
        `UPDATE ai."guideArticleChunks"
         SET "chunkIndex" = $2,
             "chunkKind" = $3,
             "moduleCode" = $4,
             "articleVersion" = $5,
             "updatedAt" = NOW()
         WHERE id = $1`,
        [
          row.id,
          draft.chunkIndex,
          draft.chunkKind,
          input.moduleCode,
          input.articleVersion,
        ],
      );
      continue;
    }

    if (row) {
      await client.query(
        `UPDATE ai."guideArticleChunks"
         SET "chunkIndex" = $2,
             "chunkKind" = $3,
             content = $4,
             "contentHash" = $5,
             "moduleCode" = $6,
             "articleVersion" = $7,
             embedding = NULL,
             "embeddingModel" = NULL,
             "embeddingDimensions" = NULL,
             status = 'pending',
             "processingError" = NULL,
             "updatedAt" = NOW()
         WHERE id = $1`,
        [
          row.id,
          draft.chunkIndex,
          draft.chunkKind,
          draft.content,
          draft.contentHash,
          input.moduleCode,
          input.articleVersion,
        ],
      );
      continue;
    }

    await client.query(
      `INSERT INTO ai."guideArticleChunks" (
         "guideArticleId", "blockId", "chunkIndex", "chunkKind", content, "contentHash",
         "moduleCode", "articleVersion", status, "isActive", "createdAt", "updatedAt"
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending',true,NOW(),NOW())`,
      [
        input.articleId,
        draft.blockId,
        draft.chunkIndex,
        draft.chunkKind,
        draft.content,
        draft.contentHash,
        input.moduleCode,
        input.articleVersion,
      ],
    );
  }
}
