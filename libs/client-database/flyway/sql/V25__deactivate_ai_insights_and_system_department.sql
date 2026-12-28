-- Soft-deactivate AI Insights module and its components.
-- Add isSystemDepartment flag on departments.

UPDATE "userAccess".components
SET "isActive" = FALSE,
    "updatedAt" = NOW()
WHERE "moduleId" IN (
    SELECT id
    FROM "userAccess".modules
    WHERE code = 'ai_insights'
);

UPDATE "userAccess".modules
SET "isActive" = FALSE,
    "updatedAt" = NOW()
WHERE code = 'ai_insights';

ALTER TABLE "userAccess".departments
ADD COLUMN IF NOT EXISTS "isSystemDepartment" BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE "userAccess".departments
SET "isSystemDepartment" = TRUE,
    "updatedAt" = NOW()
WHERE code = 'general';

-- Persist formheader decorative props (metaline, logo URL, banner color)
ALTER TABLE forms."formFields"
    ADD COLUMN IF NOT EXISTS "metaText" TEXT,
    ADD COLUMN IF NOT EXISTS "imageUrl" TEXT,
    ADD COLUMN IF NOT EXISTS "bannerColor" TEXT;

COMMENT ON COLUMN forms."formFields"."metaText" IS
    'Form header metaline (address / phone / website)';
COMMENT ON COLUMN forms."formFields"."imageUrl" IS
    'Form header logo / brand image URL';
COMMENT ON COLUMN forms."formFields"."bannerColor" IS
    'Form header banner base color';

-- DROP FUNCTION "admin".truncate_clm_data();

CREATE OR REPLACE FUNCTION admin.truncate_clm_data()
 RETURNS text
 LANGUAGE plpgsql
AS $function$
BEGIN
    TRUNCATE TABLE
        signature."contractSignatures",
        ai."documentChunks",
        ai.documents,
        workflow."submissionQuestionnairesHistory",
        workflow."submissionApprovalsHistory",
        workflow."submissionSubsetQuestionnaires",
        workflow."submissionApprovalsSubset",
        workflow."submissionQuestionnaires",
        workflow."submissionApprovals",
        workflow."workflowBusinessConditions",
        workflow."workflowLevelOptions",
        workflow."workflowLevels",
        workflow."workflowSetups",
        forms."formSubmissionResponsesHistory",
        forms."formSubmissionsHistory",
        forms."formSubmissionResponses",
        forms."formSubmissions",
        forms."rfpSubmissionResponsesHistory",
        forms."rfpSubmissionsHistory",
        forms."proposalSubmissionResponsesHistory",
        forms."proposalSubmissionsHistory",
        forms."rfpVendorInvitationsHistory",
        forms."proposalEvaluationApprovalHistory",
        forms."rfpVendorQuestionDocuments",
        forms."rfpVendorQuestions",
        forms."proposalClarificationDocuments",
        forms."proposalClarifications",
        forms."proposalDocuments",
        forms."proposalEvaluationScores",
        forms."proposalEvaluationApproval",
        forms."rfpAwardsResponses",
        forms."rfpAwards",
        forms."rfpVendorInvitations",
        forms."rfpEvaluationCriteria",
        forms."rfpDocuments",
        forms."rfpSubmissionResponses",
        forms."proposalSubmissionResponses",
        forms."proposalSubmissions",
        forms."rfpSubmissions",
        forms."fieldSetValueRuleConditions",
        forms."fieldDependencies",
        forms."fieldSetValueRules",
        forms."formFieldInputOptions",
        forms."formFields",
        forms."formTemplates",
        contracts."contractDetailsHistory",
        contracts."linkedContractDetails",
        contracts."contractDetails"
    RESTART IDENTITY;

    RETURN 'CLM transactional + history + workflow setup truncated successfully.';

EXCEPTION
    WHEN OTHERS THEN
        RETURN 'Failed to truncate CLM data. Error: ' || SQLERRM;
END;
$function$
;

-- Reset module code sequence counters
UPDATE admin."modulePrefixSettings"
SET "lastGeneratedCode" = 0,
    "updatedAt" = NOW();

-- Platform branding: dark logo FK + website title on admin.platformSettings

ALTER TABLE admin."platformSettings"
    ADD COLUMN IF NOT EXISTS "darkLogoId" UUID;

ALTER TABLE admin."platformSettings"
    ADD COLUMN IF NOT EXISTS "websiteTitle" VARCHAR(120);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_platform_settings_dark_logo'
    ) THEN
        ALTER TABLE admin."platformSettings"
            ADD CONSTRAINT fk_platform_settings_dark_logo
            FOREIGN KEY ("darkLogoId")
            REFERENCES forms."fileAttachments" (id)
            ON UPDATE NO ACTION
            ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_platform_settings_dark_logo
    ON admin."platformSettings" ("darkLogoId");

-- Tenant copy of published guide collections, written by the admin guide sync.

CREATE SCHEMA IF NOT EXISTS guides;

CREATE TABLE IF NOT EXISTS guides."guideCollections" (
    id uuid PRIMARY KEY,
    title varchar(200) NOT NULL,
    slug varchar(200) NOT NULL,
    description text,
    "publishedAt" timestamptz,
    "sortOrder" integer NOT NULL DEFAULT 0,
    "isActive" boolean NOT NULL DEFAULT true,
    "createdAt" timestamptz NOT NULL DEFAULT now(),
    "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS guides."guideArticles" (
    id uuid PRIMARY KEY,
    "collectionId" uuid NOT NULL REFERENCES guides."guideCollections" (id) ON DELETE CASCADE,
    title varchar(200) NOT NULL,
    slug varchar(200) NOT NULL,
    summary text,
    "sortOrder" integer NOT NULL DEFAULT 0,
    version integer NOT NULL DEFAULT 1,
    "isActive" boolean NOT NULL DEFAULT true,
    "createdAt" timestamptz NOT NULL DEFAULT now(),
    "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_guides_articles_collection
    ON guides."guideArticles" ("collectionId", "sortOrder")
    WHERE "isActive" = true;

CREATE TABLE IF NOT EXISTS guides."guideArticleBlocks" (
    id uuid PRIMARY KEY,
    "articleId" uuid NOT NULL REFERENCES guides."guideArticles" (id) ON DELETE CASCADE,
    "blockType" varchar(20) NOT NULL,
    "sortOrder" integer NOT NULL DEFAULT 0,
    body text,
    config jsonb NOT NULL DEFAULT '{}'::jsonb,
    "isActive" boolean NOT NULL DEFAULT true,
    "createdAt" timestamptz NOT NULL DEFAULT now(),
    "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_guides_blocks_article
    ON guides."guideArticleBlocks" ("articleId", "sortOrder")
    WHERE "isActive" = true;

ALTER TABLE guides."guideCollections"
    ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;

-- Proposal status when parent RFP is cancelled.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_enum e
        JOIN pg_type t ON t.oid = e.enumtypid
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = 'forms'
          AND t.typname = 'proposal_status'
          AND e.enumlabel = 'cancelled'
    ) THEN
        ALTER TYPE forms.proposal_status ADD VALUE 'cancelled';
    END IF;
END
$$;
