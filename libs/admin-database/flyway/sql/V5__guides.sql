-- V5__guides.sql
-- Theme: Guide collections and guide management access
-- Original Flyway range: V22 through V23 (contiguous, original order)
-- Safe for a FRESH empty database only.

--------------------------------------------------------------------------------
-- ORIGINAL: V22__guide_collections.sql  (Flyway V22)
--------------------------------------------------------------------------------

-- Guide collections authored in the admin portal and synced to tenants per tenant.

CREATE SCHEMA IF NOT EXISTS guides;

CREATE TABLE IF NOT EXISTS guides."guideCollections" (
    id uuid PRIMARY KEY DEFAULT uuidv7(),
    title varchar(200) NOT NULL,
    slug varchar(200) NOT NULL,
    description text,
    status varchar(20) NOT NULL DEFAULT 'draft',
    "publishedAt" timestamptz,
    "sortOrder" integer NOT NULL DEFAULT 0,
    "isActive" boolean NOT NULL DEFAULT true,
    "createdAt" timestamptz NOT NULL DEFAULT now(),
    "updatedAt" timestamptz NOT NULL DEFAULT now(),
    "createdBy" uuid,
    "updatedBy" uuid,
    CONSTRAINT ck_guide_collections_status CHECK (status IN ('draft', 'published'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_guide_collections_slug
    ON guides."guideCollections" (slug)
    WHERE "isActive" = true;

CREATE INDEX IF NOT EXISTS idx_guide_collections_status
    ON guides."guideCollections" (status)
    WHERE "isActive" = true;

CREATE TABLE IF NOT EXISTS guides."guideArticles" (
    id uuid PRIMARY KEY DEFAULT uuidv7(),
    "collectionId" uuid NOT NULL REFERENCES guides."guideCollections" (id) ON DELETE CASCADE,
    title varchar(200) NOT NULL,
    slug varchar(200) NOT NULL,
    summary text,
    "sortOrder" integer NOT NULL DEFAULT 0,
    version integer NOT NULL DEFAULT 1,
    "isActive" boolean NOT NULL DEFAULT true,
    "createdAt" timestamptz NOT NULL DEFAULT now(),
    "updatedAt" timestamptz NOT NULL DEFAULT now(),
    "createdBy" uuid,
    "updatedBy" uuid
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_guide_articles_collection_slug
    ON guides."guideArticles" ("collectionId", slug)
    WHERE "isActive" = true;

CREATE INDEX IF NOT EXISTS idx_guide_articles_collection
    ON guides."guideArticles" ("collectionId", "sortOrder");

CREATE TABLE IF NOT EXISTS guides."guideArticleBlocks" (
    id uuid PRIMARY KEY DEFAULT uuidv7(),
    "articleId" uuid NOT NULL REFERENCES guides."guideArticles" (id) ON DELETE CASCADE,
    "blockType" varchar(20) NOT NULL,
    "sortOrder" integer NOT NULL DEFAULT 0,
    body text,
    config jsonb NOT NULL DEFAULT '{}'::jsonb,
    "isActive" boolean NOT NULL DEFAULT true,
    "createdAt" timestamptz NOT NULL DEFAULT now(),
    "updatedAt" timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_guide_article_blocks_type CHECK (
        "blockType" IN ('richtext', 'image', 'video', 'file', 'separator', 'callout')
    )
);

CREATE INDEX IF NOT EXISTS idx_guide_article_blocks_article
    ON guides."guideArticleBlocks" ("articleId", "sortOrder");

ALTER TABLE clients.tenants
    ADD COLUMN IF NOT EXISTS "guideSyncPending" boolean NOT NULL DEFAULT false;

--------------------------------------------------------------------------------
-- ORIGINAL: V23__guide_management_access.sql  (Flyway V23)
--------------------------------------------------------------------------------

ALTER TABLE guides."guideCollections"
    ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;

-- Guide Management nav and manage_guides permission for super admins.
-- Skipped entirely when the feature already exists.

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM "adminAccess".features WHERE code = 'guide_management') THEN
        RETURN;
    END IF;

    INSERT INTO "adminAccess".features (name, code, description, "order", "isActive")
    VALUES ('Guide Management', 'guide_management', 'Author guides for every tenant', 60, TRUE);

    INSERT INTO "adminAccess".modules ("featureId", name, code, description, "order", "pageUrl", "logoUrl", "isActive")
    SELECT f.id, 'Guides', 'guides', 'Guide collections', 10, '/guides', 'BookOpenIcon', TRUE
    FROM "adminAccess".features f
    WHERE f.code = 'guide_management';

    INSERT INTO "adminAccess".components ("moduleId", name, code, description, "order", "isActive")
    SELECT m.id, 'Manage Guides', 'manage_guides', 'Create and publish guides', 10, TRUE
    FROM "adminAccess".modules m
    WHERE m.code = 'guides';

    INSERT INTO "adminAccess"."rolePermissions" ("roleId", "moduleId", "componentId", "isActive")
    SELECT r.id, c."moduleId", c.id, TRUE
    FROM "adminAccess".roles r
    JOIN "adminAccess".components c ON c.code = 'manage_guides'
    WHERE r.code = 'super_admin';
END $$;

-- Align master.modules codes/names with client userAccess.modules renames.

UPDATE master.modules
SET
    code = 'investments',
    name = 'Investments',
    "updatedAt" = NOW()
WHERE code = 'investment';

UPDATE master.modules
SET
    code = 'contracts_finance',
    name = 'Contracts Finance',
    "updatedAt" = NOW()
WHERE code = 'contracts';

UPDATE master.modules
SET
    "isActive" = TRUE,
    "updatedAt" = NOW()
WHERE code = 'ai_insights';