-- V41__guide_article_module_and_chunks.sql
-- Part A: related module on guide articles (moduleCode only; from admin sync).
-- Part B: ai.guideArticleChunks for Ask AI product-help embeddings.

--------------------------------------------------------------------------------
-- Part A — guides.guideArticles moduleCode
--------------------------------------------------------------------------------

ALTER TABLE guides."guideArticles"
    DROP CONSTRAINT IF EXISTS fk_guide_articles_module;

ALTER TABLE guides."guideArticles"
    DROP COLUMN IF EXISTS "moduleId";

ALTER TABLE guides."guideArticles"
    ADD COLUMN IF NOT EXISTS "moduleCode" varchar(50) NULL;

CREATE INDEX IF NOT EXISTS idx_guides_articles_module_code
    ON guides."guideArticles" ("moduleCode")
    WHERE "isActive" = true;

--------------------------------------------------------------------------------
-- Part B — ai.guideArticleChunks
--------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS ai."guideArticleChunks"
(
    id uuid PRIMARY KEY DEFAULT uuidv7(),
    "guideArticleId" uuid NOT NULL,
    "blockId" uuid NOT NULL,
    "chunkIndex" integer NOT NULL,
    "chunkKind" varchar(32) NOT NULL,
    content text NOT NULL,
    "contentHash" varchar(64) NOT NULL,
    "moduleCode" varchar(50) NOT NULL,
    "articleVersion" integer NOT NULL DEFAULT 1,
    embedding vector(1024),
    "embeddingModel" varchar(150),
    "embeddingDimensions" integer,
    status varchar(20) NOT NULL DEFAULT 'pending',
    "processingError" text,
    "isActive" boolean NOT NULL DEFAULT true,
    "createdAt" timestamptz NOT NULL DEFAULT now(),
    "updatedAt" timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_guide_article_chunks_article
        FOREIGN KEY ("guideArticleId")
        REFERENCES guides."guideArticles" (id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    CONSTRAINT ck_guide_article_chunks_kind
        CHECK ("chunkKind" IN ('richtext', 'callout', 'image_description')),
    CONSTRAINT ck_guide_article_chunks_status
        CHECK (status IN ('pending', 'processing', 'completed', 'failed'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_guide_article_chunks_article_block
    ON ai."guideArticleChunks" ("guideArticleId", "blockId")
    WHERE "isActive" = true;

CREATE INDEX IF NOT EXISTS idx_guide_article_chunks_module
    ON ai."guideArticleChunks" ("moduleCode")
    WHERE "isActive" = true AND status = 'completed';

CREATE INDEX IF NOT EXISTS idx_guide_article_chunks_article
    ON ai."guideArticleChunks" ("guideArticleId", "chunkIndex")
    WHERE "isActive" = true;

CREATE INDEX IF NOT EXISTS idx_guide_article_chunks_embedding_hnsw
    ON ai."guideArticleChunks"
    USING hnsw (embedding vector_cosine_ops)
    WHERE embedding IS NOT NULL AND "isActive" = true AND status = 'completed';
