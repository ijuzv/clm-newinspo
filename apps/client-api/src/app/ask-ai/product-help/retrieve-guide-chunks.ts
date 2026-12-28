/**
 * Retrieve top guide chunks for a product-help question.
 * Flow: embed Q → nearest chunk module → top-k in module → else others.
 */

import { Prisma, PrismaService } from '@clm/client-database';
import { embedText, vectorLiteral } from './embed-text.js';

export type RetrievedGuideChunk = {
  id: string;
  content: string;
  moduleCode: string;
  score: number;
};

export type GuideChunkRetrievalDebug = {
  topK: number;
  minScore: number;
  seedModuleCode: string | null;
  seedScore: number | null;
  usedOthersFallback: boolean;
  noMatchReason: 'ok' | 'no_seed' | 'seed_below_threshold' | 'no_hits_in_module';
};

export type GuideChunkRetrieval = {
  chunks: RetrievedGuideChunk[];
  debug: GuideChunkRetrievalDebug;
};

const DEFAULT_TOP_K = 3;
const DEFAULT_MIN_SCORE = 0.75;

function topK(): number {
  const raw = Number(process.env.GUIDE_ASK_AI_TOP_K ?? DEFAULT_TOP_K);
  return Number.isFinite(raw) && raw > 0 ? Math.min(Math.floor(raw), 10) : DEFAULT_TOP_K;
}

function minScore(): number {
  const raw = Number(process.env.GUIDE_ASK_AI_MIN_SCORE ?? DEFAULT_MIN_SCORE);
  return Number.isFinite(raw) ? raw : DEFAULT_MIN_SCORE;
}

type ChunkRow = {
  id: string;
  content: string;
  moduleCode: string;
  score: number;
};

async function nearestChunks(
  db: PrismaService,
  vector: string,
  moduleCode: string | null,
  limit: number,
): Promise<ChunkRow[]> {
  if (moduleCode) {
    return db.$queryRaw<ChunkRow[]>(Prisma.sql`
      SELECT
        c.id,
        c.content,
        c."moduleCode" AS "moduleCode",
        (1 - (c.embedding <=> ${vector}::vector))::float8 AS score
      FROM ai."guideArticleChunks" c
      WHERE c."isActive" = true
        AND c.status = 'completed'
        AND c.embedding IS NOT NULL
        AND c."moduleCode" = ${moduleCode}
      ORDER BY c.embedding <=> ${vector}::vector ASC
      LIMIT ${limit}
    `);
  }
  return db.$queryRaw<ChunkRow[]>(Prisma.sql`
    SELECT
      c.id,
      c.content,
      c."moduleCode" AS "moduleCode",
      (1 - (c.embedding <=> ${vector}::vector))::float8 AS score
    FROM ai."guideArticleChunks" c
    WHERE c."isActive" = true
      AND c.status = 'completed'
      AND c.embedding IS NOT NULL
    ORDER BY c.embedding <=> ${vector}::vector ASC
    LIMIT ${limit}
  `);
}

function empty(
  topKVal: number,
  threshold: number,
  noMatchReason: GuideChunkRetrievalDebug['noMatchReason'],
  seed?: { moduleCode: string; score: number },
): GuideChunkRetrieval {
  return {
    chunks: [],
    debug: {
      topK: topKVal,
      minScore: threshold,
      seedModuleCode: seed?.moduleCode ?? null,
      seedScore: seed?.score ?? null,
      usedOthersFallback: false,
      noMatchReason,
    },
  };
}

export async function retrieveGuideChunks(
  db: PrismaService,
  question: string,
): Promise<GuideChunkRetrieval> {
  const embedding = await embedText(question);
  const vector = vectorLiteral(embedding);
  const k = topK();
  const threshold = minScore();

  const nearest = await nearestChunks(db, vector, null, 1);
  const seed = nearest[0];
  if (!seed) return empty(k, threshold, 'no_seed');
  if (seed.score < threshold) {
    return empty(k, threshold, 'seed_below_threshold', {
      moduleCode: seed.moduleCode || 'others',
      score: seed.score,
    });
  }

  const moduleCode = seed.moduleCode || 'others';
  let hits = (await nearestChunks(db, vector, moduleCode, k)).filter(
    (row) => row.score >= threshold,
  );
  let usedOthersFallback = false;

  if (hits.length === 0 && moduleCode !== 'others') {
    usedOthersFallback = true;
    hits = (await nearestChunks(db, vector, 'others', k)).filter(
      (row) => row.score >= threshold,
    );
  }

  if (hits.length === 0) {
    return {
      chunks: [],
      debug: {
        topK: k,
        minScore: threshold,
        seedModuleCode: moduleCode,
        seedScore: seed.score,
        usedOthersFallback,
        noMatchReason: 'no_hits_in_module',
      },
    };
  }

  return {
    chunks: hits.map((row) => ({
      id: row.id,
      content: row.content,
      moduleCode: row.moduleCode,
      score: row.score,
    })),
    debug: {
      topK: k,
      minScore: threshold,
      seedModuleCode: moduleCode,
      seedScore: seed.score,
      usedOthersFallback,
      noMatchReason: 'ok',
    },
  };
}
