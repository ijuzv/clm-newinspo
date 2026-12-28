-- V8__guide_article_related_module.sql
-- Related module on guide articles (admin): moduleCode only.
-- Set by Guides builder (GET /guides/related-modules). Others = 'others'.

ALTER TABLE guides."guideArticles"
    DROP CONSTRAINT IF EXISTS fk_guide_articles_module;

ALTER TABLE guides."guideArticles"
    DROP COLUMN IF EXISTS "moduleId";

ALTER TABLE guides."guideArticles"
    ADD COLUMN IF NOT EXISTS "moduleCode" varchar(50) NULL;

CREATE INDEX IF NOT EXISTS idx_guide_articles_module_code
    ON guides."guideArticles" ("moduleCode")
    WHERE "isActive" = true;
