-- V6__files_docuseal_referback.sql-- Theme: Files, DocuSeal, refer-back, history-- Original Flyway range: V30 through V35 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V30__file_upload_schema.sql  (Flyway V30)
--------------------------------------------------------------------------------

-- ==========================================================
-- V30: File Upload / Attachments Schema
-- Polymorphic file metadata for logos, form submissions,
-- and user profile avatars (actual bytes live in object storage).
-- ==========================================================

CREATE TABLE IF NOT EXISTS forms."fileAttachments"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    -- Polymorphic owner: which domain entity this file belongs to
    --   logo           -> organisation / brand logo
    --   form_submission -> form submission related file
    --   user_profile   -> user profile avatar / document
    "sourceType" VARCHAR(50) NOT NULL,
    "sourceId" UUID NOT NULL,

    -- File category within the source
    --   msa      -> MSA document
    --   signed   -> signed / executed document
    --   avatar   -> profile picture
    --   field    -> form field upload (use fieldKey)
    --   document -> generic attachment
    kind VARCHAR(50) NOT NULL,

    -- Form field key when kind = 'field' (null for other kinds)
    "fieldKey" VARCHAR(100),

    -- Object-storage object key / path (not a public URL)
    "fileKey" TEXT NOT NULL,

    -- Original client file name and MIME / content type
    "originalFileName" VARCHAR(255),
    "fileType" VARCHAR(100),

    -- File size in bytes
    "sizeInBytes" BIGINT,

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,

    CONSTRAINT chk_file_attachments_source_type
        CHECK ("sourceType" IN ('logo', 'form_submission', 'user_profile')),

    CONSTRAINT chk_file_attachments_kind
        CHECK (kind IN ('msa', 'signed', 'avatar', 'field', 'document')),

    CONSTRAINT fk_file_attachments_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_file_attachments_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
);

-- Lookup files by owning entity
CREATE INDEX IF NOT EXISTS idx_file_attachments_source
    ON forms."fileAttachments" ("sourceType", "sourceId");

-- Soft-delete / active filter
CREATE INDEX IF NOT EXISTS idx_file_attachments_active
    ON forms."fileAttachments" ("isActive");

-- Filter by attachment category
CREATE INDEX IF NOT EXISTS idx_file_attachments_kind
    ON forms."fileAttachments" (kind);
    

--------------------------------------------------------------------------------
-- ORIGINAL: V31__workflow_engine_schema_updates.sql  (Flyway V31)
--------------------------------------------------------------------------------

-- Level condition group: AND (all) / OR (any)
-- Expand business-condition operators for form-field matching at submit

ALTER TABLE workflow."workflowLevels"
ADD COLUMN IF NOT EXISTS "conditionMatch" VARCHAR(10) NOT NULL DEFAULT 'all';

ALTER TABLE workflow."workflowLevels"
DROP CONSTRAINT IF EXISTS chk_workflow_levels_condition_match;

ALTER TABLE workflow."workflowLevels"
ADD CONSTRAINT chk_workflow_levels_condition_match
CHECK ("conditionMatch" IN ('all', 'any'));

-- Operator check was unnamed in V12; drop common auto name + recreate
ALTER TABLE workflow."workflowBusinessConditions"
DROP CONSTRAINT IF EXISTS "workflowBusinessConditions_operatorType_check";

ALTER TABLE workflow."workflowBusinessConditions"
DROP CONSTRAINT IF EXISTS chk_workflow_business_conditions_operator;

ALTER TABLE workflow."workflowBusinessConditions"
ADD CONSTRAINT chk_workflow_business_conditions_operator
CHECK (
    "operatorType" IN (
        'equals',
        'not_equals',
        'less_than',
        'less_than_equals',
        'greater_than',
        'greater_than_equals',
        'contains',
        'not_contains',
        'exists',
        'missing'
    )
);

-- Longer text for contains / string equals
ALTER TABLE workflow."workflowBusinessConditions"
ALTER COLUMN "fieldValueText" TYPE VARCHAR(255);

--------------------------------------------------------------------------------
-- ORIGINAL: V32__questionnaire_form_type_and_module_updates.sql  (Flyway V32)
--------------------------------------------------------------------------------

-- ==========================================================
-- Questionnaire form type seed
-- Form Builder module order
-- Contract Repository page URL
-- ==========================================================

INSERT INTO forms."formTypes"
(
    name,
    code,
    description
)
SELECT
    'Questionnaire',
    'questionnaire',
    'Questionnaire Forms'
WHERE NOT EXISTS (
    SELECT 1
    FROM forms."formTypes" ft
    WHERE ft.code = 'questionnaire'
);

UPDATE "userAccess".modules
SET
    "order" = 2,
    "updatedAt" = NOW()
WHERE code = 'form_builder';

UPDATE "userAccess".modules
SET
    "pageUrl" = '/contract-repository',
    "updatedAt" = NOW()
WHERE code = 'contract_repository';

--------------------------------------------------------------------------------
-- ORIGINAL: V33__referback.sql  (Flyway V33)
--------------------------------------------------------------------------------

ALTER TABLE workflow."submissionApprovals"
DROP CONSTRAINT "submissionApprovals_approvalStatus_check";

ALTER TABLE workflow."submissionApprovals"
ADD CONSTRAINT "submissionApprovals_approvalStatus_check"
CHECK (
    "approvalStatus" IN (
        'pending',
        'upcoming',
        'approved',
        'reject',
        'referback'
    )
);

UPDATE notifications."notificationTemplateTypes"
SET code = 'referback'
WHERE name = 'Refer Back';

INSERT INTO "userAccess".roles
(
    "name",
    code,
    description
)
SELECT
    'Reporting Manager',
    'reporting_manager',
    'Role responsible for reviewing and approving requests from direct reporting employees.'
WHERE NOT EXISTS (
    SELECT 1
    FROM "userAccess".roles
    WHERE code = 'reporting_manager'
);

--------------------------------------------------------------------------------
-- ORIGINAL: V34__docuseal.sql  (Flyway V34)
--------------------------------------------------------------------------------

-- DocuSeal e-sign — template-based MVP (single master table per workflow run attempt).

CREATE SCHEMA IF NOT EXISTS docuseal;

CREATE TABLE docuseal."contractSignatures" (
  "id"                    uuid PRIMARY KEY DEFAULT uuidv7(),
  "workflowRunId"         uuid NOT NULL,
  "attemptNumber"         integer NOT NULL DEFAULT 1,
  "isCurrent"             boolean NOT NULL DEFAULT true,
  "contractSubmissionId"  uuid,
  "contractTitle"         text,
  "callbackUrl"           text,
  "callbackSecret"        text,
  "overallStatus"         text NOT NULL DEFAULT 'Pending',
  "approvalLevels"        jsonb NOT NULL DEFAULT '{}'::jsonb,
  "finalCountersignature" jsonb,
  "createdBy"             uuid,
  "createdAt"             timestamptz NOT NULL DEFAULT now(),
  "updatedAt"             timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX "contractSignatures_run_attempt_idx"
  ON docuseal."contractSignatures" ("workflowRunId", "attemptNumber");
CREATE UNIQUE INDEX "contractSignatures_one_current_per_run_idx"
  ON docuseal."contractSignatures" ("workflowRunId") WHERE "isCurrent" = true;
CREATE INDEX "contractSignatures_overallStatus_idx" ON docuseal."contractSignatures" ("overallStatus");
CREATE INDEX "contractSignatures_approvalLevels_gin_idx" ON docuseal."contractSignatures" USING gin ("approvalLevels");
CREATE INDEX "contractSignatures_finalCountersignature_gin_idx" ON docuseal."contractSignatures" USING gin ("finalCountersignature");

-- Callback URL/secret for outbound HMAC notifications to the consuming app.

ALTER TABLE docuseal."contractSignatures"
  ADD COLUMN IF NOT EXISTS "callbackUrl" text,
  ADD COLUMN IF NOT EXISTS "callbackSecret" text;

-- Contract requestor email for decline / lifecycle notifications (CLM notification lib).

ALTER TABLE docuseal."contractSignatures"
  ADD COLUMN IF NOT EXISTS "requestorEmail" text;

-- Link DocuSeal runs to contracts (form submissions) and workflow approval rows.

ALTER TABLE docuseal."contractSignatures"
  ADD COLUMN IF NOT EXISTS "docusealSubmissionId" text,
  ADD COLUMN IF NOT EXISTS "workflowApprovalLevelId" uuid;

CREATE INDEX IF NOT EXISTS "contractSignatures_submission_idx"
  ON docuseal."contractSignatures" ("contractSubmissionId");

CREATE INDEX IF NOT EXISTS "contractSignatures_approval_level_idx"
  ON docuseal."contractSignatures" ("workflowApprovalLevelId");

-- Backfill run id from contract when present (manual tests may differ).
UPDATE docuseal."contractSignatures"
SET "workflowRunId" = "contractSubmissionId"
WHERE "contractSubmissionId" IS NOT NULL
  AND "workflowRunId" IS DISTINCT FROM "contractSubmissionId";

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_contract_signatures_submission'
  ) THEN
    ALTER TABLE docuseal."contractSignatures"
      ADD CONSTRAINT fk_contract_signatures_submission
      FOREIGN KEY ("contractSubmissionId")
      REFERENCES forms."formSubmissions"(id)
      ON DELETE RESTRICT;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_contract_signatures_approval_level'
  ) THEN
    ALTER TABLE docuseal."contractSignatures"
      ADD CONSTRAINT fk_contract_signatures_approval_level
      FOREIGN KEY ("workflowApprovalLevelId")
      REFERENCES workflow."submissionApprovals"(id)
      ON DELETE SET NULL;
  END IF;
END $$;

--------------------------------------------------------------------------------
-- ORIGINAL: V35__formapprovals_history_changes.sql  (Flyway V35)
--------------------------------------------------------------------------------

-- ==========================================================
-- submissionApprovalsHistory: reporting-manager and delegate fields
-- ==========================================================

ALTER TABLE workflow."submissionApprovalsHistory"
ADD COLUMN IF NOT EXISTS "isReportingManager" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE workflow."submissionApprovalsHistory"
ADD COLUMN IF NOT EXISTS "delegateUserId" UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_submission_approval_history_delegate_user_id'
    ) THEN
        ALTER TABLE workflow."submissionApprovalsHistory"
        ADD CONSTRAINT fk_submission_approval_history_delegate_user_id
            FOREIGN KEY ("delegateUserId")
            REFERENCES "userAccess"."userProfiles"(id)
            ON UPDATE CASCADE
            ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_submission_approval_history_delegate_user
ON workflow."submissionApprovalsHistory"("delegateUserId");


-- ==========================================================
-- Update submission approvals history trigger function
-- Added support for:
--   - delegateUserId
--   - isReportingManager
-- ==========================================================

CREATE OR REPLACE FUNCTION workflow.fn_submission_approvals_history()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    v_actor UUID;
    v_name VARCHAR(200);
    v_email VARCHAR(100);
BEGIN
    v_actor := COALESCE(NEW."userId", NEW."updatedBy", NEW."createdBy");

    SELECT s."userName", s."userEmail"
    INTO v_name, v_email
    FROM forms.resolve_user_audit_snapshot(v_actor) s;

    INSERT INTO workflow."submissionApprovalsHistory"
    (
        "sourceType", "sourceId", "actionType", "historyAt",
        "submissionId", "workflowLevelId", "departmentId", "roleId",
        "userId", "delegateUserId", "isReportingManager",
        "userName", "userEmail",
        "approvalStatus", "actionAt", comments, "slaExceedsAt", "isAutoApproved",
        "esignInitiatedAt", "esignCompletedAt",
        "witnessName", "witnessEmail",
        "witnessSignInitiatedAt", "witnessSignCompletedAt",
        "envelopeId", "envelopeStatus", "envelopsummary", "esignDocumentUrl",
        "slaEnabled", "slaDuration", "slaUnit",
        "slaAutoApproveEnabled", "slaEsclateToManager", "slaEsclateNotificationSent",
        "approveQuestionairePopup", "approveQuestionnaireFormTemplateId",
        "approvalNotificationToRequester", "approvalNotificationToNextApprover",
        "esignEnabled", "witnessEsignEnabled",
        "rejectCommentsRequired", "rejectQuestionnairePopup", "rejectQuestionnaireFormTemplateId",
        "referbackCommentsRequired", "referbackReinitiateFlow",
        "groupApprovalResolution", "isFinalApprover", "approveCommentsRequired",
        "isActive", "createdAt", "updatedAt", "createdBy", "updatedBy"
    )
    VALUES
    (
        'approval', NEW.id, TG_OP, NOW(),
        NEW."submissionId", NEW."workflowLevelId", NEW."departmentId", NEW."roleId",
        NEW."userId", NEW."delegateUserId", NEW."isReportingManager",
        v_name, v_email,
        NEW."approvalStatus", NEW."actionAt", NEW.comments, NEW."slaExceedsAt", NEW."isAutoApproved",
        NEW."esignInitiatedAt", NEW."esignCompletedAt",
        NEW."witnessName", NEW."witnessEmail",
        NEW."witnessSignInitiatedAt", NEW."witnessSignCompletedAt",
        NEW."envelopeId", NEW."envelopeStatus", NEW."envelopsummary", NEW."esignDocumentUrl",
        NEW."slaEnabled", NEW."slaDuration", NEW."slaUnit",
        NEW."slaAutoApproveEnabled", NEW."slaEsclateToManager", NEW."slaEsclateNotificationSent",
        NEW."approveQuestionairePopup", NEW."approveQuestionnaireFormTemplateId",
        NEW."approvalNotificationToRequester", NEW."approvalNotificationToNextApprover",
        NEW."esignEnabled", NEW."witnessEsignEnabled",
        NEW."rejectCommentsRequired", NEW."rejectQuestionnairePopup", NEW."rejectQuestionnaireFormTemplateId",
        NEW."referbackCommentsRequired", NEW."referbackReinitiateFlow",
        NEW."groupApprovalResolution", NEW."isFinalApprover", NEW."approveCommentsRequired",
        NEW."isActive", NEW."createdAt", NEW."updatedAt", NEW."createdBy", NEW."updatedBy"
    );

    RETURN NEW;
END;
$function$;


-- ============================================================================
-- Update Function: workflow.get_submission_approval_audit_history
-- Description:
--   - Display 'Auto Approver' for system auto approvals.
--   - Display 'Delegated User' when action is performed by a delegated user.
-- ============================================================================

CREATE OR REPLACE FUNCTION workflow.get_submission_approval_audit_history(
    p_form_submission_id UUID
)
RETURNS TABLE
(
    "sourceId" UUID,
    "sourceType" VARCHAR,
    status VARCHAR,
    "userName" VARCHAR,
    "userEmail" VARCHAR,
    "updatedAt" TIMESTAMPTZ,
    "Department" VARCHAR,
    "Role" VARCHAR,
    "Vendor" VARCHAR
)
LANGUAGE sql
STABLE
AS $function$

SELECT
    x."sourceId",
    x."sourceType",
    x.status,
    x."userName",
    x."userEmail",
    x."updatedAt",
    x."Department",
    x."Role",
    x."Vendor"
FROM
(
    SELECT
        a."sourceId",
        a."sourceType",
        a."approvalStatus" AS status,
        a."userName",
        a."userEmail",
        a."actionAt" AS "updatedAt",
        d.name AS "Department",
        CASE
            WHEN a."approvalStatus" = 'approved'
                 AND COALESCE(BTRIM(a."userName"), '') = ''
                 AND COALESCE(BTRIM(a."userEmail"), '') = ''
            THEN 'Auto Approver'

            WHEN a."delegateUserId" IS NOT NULL
                 AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
                 AND COALESCE(BTRIM(a."userName"), '') <> ''
                 AND COALESCE(BTRIM(a."userEmail"), '') <> ''
            THEN 'Delegated User'

            ELSE r.name
        END AS "Role",
        o."organisationName" AS "Vendor"
    FROM workflow."submissionApprovalsHistory" a
    INNER JOIN workflow."submissionApprovals" b
        ON a."sourceId" = b.id
       AND a."sourceType" = 'approval'
    LEFT JOIN forms."formSubmissions" fs
        ON fs.id = a."submissionId"
    LEFT JOIN master.organisations o
        ON o.id = fs."vendorId"
    LEFT JOIN "userAccess".departments d
        ON d.id = a."departmentId"
    LEFT JOIN "userAccess".roles r
        ON r.id = a."roleId"
    WHERE b."submissionId" = p_form_submission_id
      AND a."actionAt" IS NOT NULL

    UNION ALL

    SELECT
        a."sourceId",
        a."sourceType",
        a."approvalStatus" AS status,
        a."userName",
        a."userEmail",
        a."actionAt" AS "updatedAt",
        d.name AS "Department",
        r.name AS "Role",
        o."organisationName" AS "Vendor"
    FROM workflow."submissionApprovalsHistory" a
    INNER JOIN workflow."submissionApprovalsSubset" b
        ON a."sourceId" = b.id
       AND a."sourceType" = 'subset'
    LEFT JOIN forms."formSubmissions" fs
        ON fs.id = a."submissionId"
    LEFT JOIN master.organisations o
        ON o.id = fs."vendorId"
    LEFT JOIN "userAccess".departments d
        ON d.id = a."departmentId"
    LEFT JOIN "userAccess".roles r
        ON r.id = a."roleId"
    WHERE b."submissionId" = p_form_submission_id
      AND a."actionAt" IS NOT NULL
) x
ORDER BY x."updatedAt", x."sourceId";

$function$;
