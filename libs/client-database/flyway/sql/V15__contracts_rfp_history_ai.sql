-- V15__contracts_rfp_history_ai.sql-- Theme: Contract flush, RFP/proposal history, AI-- Original Flyway range: V93 through V100 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V93__contract_table_flush_update.sql  (Flyway V93)
--------------------------------------------------------------------------------

-- ============================================================
-- RFP Status - Add Pre-Award Approval Status
-- ============================================================

ALTER TYPE forms.rfp_status
ADD VALUE IF NOT EXISTS 'preaward approval'
AFTER 'under evaluation';

-- Distinguish New Contract (form) from Excel import (import).
-- Existing rows default to 'form'.

ALTER TABLE forms."formSubmissions"
    ADD COLUMN IF NOT EXISTS "createdSource" VARCHAR(20) NOT NULL DEFAULT 'form';

ALTER TABLE forms."formSubmissions"
    DROP CONSTRAINT IF EXISTS chk_form_submissions_created_source;

ALTER TABLE forms."formSubmissions"
    ADD CONSTRAINT chk_form_submissions_created_source
        CHECK ("createdSource" IN ('form', 'import'));

-- ============================================================================
-- Migration: Update admin.truncate_clm_data
-- Purpose  : Also flush contracts repository tables
-- ============================================================================

DROP FUNCTION IF EXISTS admin.truncate_clm_data();

CREATE OR REPLACE FUNCTION admin.truncate_clm_data()
RETURNS text
LANGUAGE plpgsql
AS $function$
BEGIN

    TRUNCATE TABLE workflow."submissionQuestionnairesHistory";
    TRUNCATE TABLE workflow."submissionApprovalsHistory";
    TRUNCATE TABLE workflow."submissionSubsetQuestionnaires";
    TRUNCATE TABLE workflow."submissionApprovalsSubset" CASCADE;
    TRUNCATE TABLE workflow."submissionQuestionnaires";
    TRUNCATE TABLE workflow."submissionApprovals" CASCADE;
    TRUNCATE TABLE workflow."workflowBusinessConditions";
    TRUNCATE TABLE workflow."workflowLevelOptions";
    TRUNCATE TABLE workflow."workflowLevels" CASCADE;
    TRUNCATE TABLE workflow."workflowSetups" CASCADE;

    TRUNCATE TABLE forms."formSubmissionResponsesHistory";
    TRUNCATE TABLE forms."formSubmissionsHistory";
    TRUNCATE TABLE forms."formSubmissionResponses";
    TRUNCATE TABLE forms."formSubmissions" CASCADE;
    TRUNCATE TABLE forms."fieldSetValueRuleConditions";
    TRUNCATE TABLE forms."fieldDependencies";
    TRUNCATE TABLE forms."fieldSetValueRules" CASCADE;
    TRUNCATE TABLE forms."formFieldInputOptions" CASCADE;
    TRUNCATE TABLE forms."formFields" CASCADE;
    TRUNCATE TABLE forms."formTemplates" CASCADE;

    TRUNCATE TABLE contracts."contractDetailsHistory" CASCADE;
    TRUNCATE TABLE contracts."linkedContractDetails" CASCADE;
    TRUNCATE TABLE contracts."contractDetails" CASCADE;

    RETURN 'CLM data truncated successfully.';

EXCEPTION
    WHEN OTHERS THEN
        RETURN 'Failed to truncate CLM data. Error: ' || SQLERRM;
END;
$function$;

--------------------------------------------------------------------------------
-- ORIGINAL: V94__proposal_permissions_vendor_invitation_open_and_vendor_users.sql  (Flyway V94)
--------------------------------------------------------------------------------

-- =============================================================================
-- V93 (consolidated): proposal role permissions (ex-V92),
-- vendor invitation `open` enum (ex-V93), vendor login users for seed orgs,
-- RFP vendor invite email template.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Proposal permissions for vendor (create/draft/submit) and admin (insights).
-- ---------------------------------------------------------------------------

INSERT INTO "userAccess".components
(
    "moduleId",
    name,
    code,
    description,
    "order"
)
SELECT
    m.id,
    v.name,
    v.code,
    v.description,
    v.ord
FROM "userAccess".modules m
CROSS JOIN (
    VALUES
        ('View Proposal Vendor List', 'view_proposal_vendor_list', 'View vendor proposal list and details', 4),
        ('Create Proposal Submission', 'create_proposal_submission', 'Create a proposal against an invited RFP', 5),
        ('Edit Proposal Submission', 'edit_proposal_submission', 'Save a proposal draft', 6),
        ('Submit Proposal Submission', 'submit_proposal_submission', 'Submit a proposal', 7),
        ('View Proposal Internal Insights', 'view_proposal_internal_insights', 'View internal proposal insights by RFP', 8)
) AS v(name, code, description, ord)
WHERE m.code = 'proposals'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess".components c
      WHERE c."moduleId" = m.id
        AND c.code = v.code
  );

INSERT INTO "userAccess"."rolePermissions"
(
    "roleId",
    "moduleId",
    "componentId"
)
SELECT
    r.id,
    m.id,
    c.id
FROM "userAccess".roles r
JOIN "userAccess".modules m ON m.code = 'proposals'
JOIN "userAccess".components c ON c."moduleId" = m.id
    AND c.code IN (
        'view_proposals_page',
        'view_proposal_vendor_list',
        'create_proposal_submission',
        'edit_proposal_submission',
        'submit_proposal_submission'
    )
WHERE r.code = 'vendor'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id
        AND rp."moduleId" = m.id
        AND rp."componentId" = c.id
  );

INSERT INTO "userAccess"."rolePermissions"
(
    "roleId",
    "moduleId",
    "componentId"
)
SELECT
    r.id,
    m.id,
    c.id
FROM "userAccess".roles r
JOIN "userAccess".modules m ON m.code = 'proposals'
JOIN "userAccess".components c ON c."moduleId" = m.id
    AND c.code IN (
        'view_proposals_page',
        'view_proposal_vendor_list',
        'view_proposal_internal_insights',
        'add_winner_page',
        'award_create_contract_page'
    )
WHERE r.code = 'admin'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id
        AND rp."moduleId" = m.id
        AND rp."componentId" = c.id
  );

-- ---------------------------------------------------------------------------
-- Invitation pre-cron state is `open`, not `pending`.
-- Skipped when enum already migrated (e.g. old V93 applied).
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM pg_enum e
        JOIN pg_type t ON e.enumtypid = t.oid
        JOIN pg_namespace n ON t.typnamespace = n.oid
        WHERE n.nspname = 'forms'
          AND t.typname = 'vendor_invitation_status'
          AND e.enumlabel = 'pending'
    ) THEN
        ALTER TYPE forms.vendor_invitation_status RENAME TO vendor_invitation_status_old;

        CREATE TYPE forms.vendor_invitation_status AS ENUM (
            'invited',
            'viewed',
            'responded',
            'declined',
            'expired',
            'open'
        );

        ALTER TABLE forms."rfpVendorInvitations"
            ALTER COLUMN status TYPE forms.vendor_invitation_status
            USING (
                CASE
                    WHEN status::text = 'pending' THEN 'open'
                    ELSE status::text
                END
            )::forms.vendor_invitation_status;

        DROP TYPE forms.vendor_invitation_status_old;
    END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Vendor login users for seeded organisations.
-- Default password: vendor123 (same as vendor onboard).
-- ---------------------------------------------------------------------------

-- ponytail: hash precomputed once via better-auth/crypto hashPassword('vendor123')
-- b779d77643bfa48b64e98c1334f958bf:d3eb8203ab23ec6ed51763ade24193c63d306f5a1194033005528e625d17682b5545d557f326304eb57f8e855799893c9f242f9c45ad6a5100b050b8015132c5

INSERT INTO "userAccess"."userProfiles"
(
    "firstName",
    "lastName",
    email,
    "userAccountType",
    "isActive",
    "createdBy",
    "updatedBy",
    "updatedAt"
)
SELECT
    v.first_name,
    v.last_name,
    v.email,
    'external'::master.user_account_type,
    TRUE,
    admin.id,
    admin.id,
    NOW()
FROM (
    VALUES
        ('ACME',     'vignesh.u+22@sstcloud.com.au',  'Vignesh', 'U'),
        ('SST',      'mohan.m+44@sstcloud.com.au',    'Mohan',   'M'),
        ('NEXUS',    'boopesh.d+66@sstcloud.com.au',  'Boopesh', 'D'),
        ('APEX',     'swathi.c+88@sstcloud.com.au',   'Swathi',  'C'),
        ('ZENITH',   'bharath.c+99@sstcloud.com.au',  'Bharath', 'C'),
        ('MERIDIAN', 'akhila.s+55@sstcloud.com.au',  'Akhila', 'S')
) AS v(org_code, email, first_name, last_name)
CROSS JOIN (
    SELECT id
    FROM "userAccess"."userProfiles"
    WHERE email = 'admin@sstcloud.com.au'
    LIMIT 1
) AS admin
WHERE NOT EXISTS (
    SELECT 1
    FROM "userAccess"."userProfiles" up
    WHERE up.email = v.email
);

UPDATE "userAccess"."userProfiles" up
SET
    "userAccountType" = 'external'::master.user_account_type,
    "updatedAt" = NOW()
WHERE up.email IN (
    'vignesh.u+22@sstcloud.com.au',
    'mohan.m+44@sstcloud.com.au',
    'boopesh.d+66@sstcloud.com.au',
    'swathi.c+88@sstcloud.com.au',
    'bharath.c+99@sstcloud.com.au',
    'akhila.s+55@sstcloud.com.au'
);

INSERT INTO auth."user"
(
    id,
    name,
    email,
    "emailVerified",
    "updatedAt"
)
SELECT
    v.auth_id,
    v.first_name || ' ' || v.last_name,
    v.email,
    TRUE,
    NOW()
FROM (
    VALUES
        ('usr_vendor_acme',     'vignesh.u+22@sstcloud.com.au',  'Vignesh', 'U'),
        ('usr_vendor_sst',      'mohan.m+44@sstcloud.com.au',    'Mohan',   'M'),
        ('usr_vendor_nexus',    'boopesh.d+66@sstcloud.com.au',  'Boopesh', 'D'),
        ('usr_vendor_apex',     'swathi.c+88@sstcloud.com.au',   'Swathi',  'C'),
        ('usr_vendor_zenith',   'bharath.c+99@sstcloud.com.au',  'Bharath', 'C'),
        ('usr_vendor_meridian', 'akhila.s+55@sstcloud.com.au',  'Akhila', 'S')
) AS v(auth_id, email, first_name, last_name)
WHERE NOT EXISTS (
    SELECT 1
    FROM auth."user" u
    WHERE u.email = v.email
);

INSERT INTO auth.account
(
    id,
    "accountId",
    "providerId",
    "userId",
    password,
    "updatedAt"
)
SELECT
    gen_random_uuid()::text,
    v.email,
    'credential',
    u.id,
    'b779d77643bfa48b64e98c1334f958bf:d3eb8203ab23ec6ed51763ade24193c63d306f5a1194033005528e625d17682b5545d557f326304eb57f8e855799893c9f242f9c45ad6a5100b050b8015132c5',
    NOW()
FROM (
    VALUES
        ('vignesh.u+22@sstcloud.com.au'),
        ('mohan.m+44@sstcloud.com.au'),
        ('boopesh.d+66@sstcloud.com.au'),
        ('swathi.c+88@sstcloud.com.au'),
        ('bharath.c+99@sstcloud.com.au'),
        ('akhila.s+55@sstcloud.com.au')
) AS v(email)
JOIN auth."user" u ON u.email = v.email
WHERE NOT EXISTS (
    SELECT 1
    FROM auth.account a
    WHERE a."accountId" = v.email
      AND a."providerId" = 'credential'
);

INSERT INTO "userAccess"."userMappings"
(
    "userId",
    "departmentId",
    "roleId",
    "effectiveFrom",
    "createdBy",
    "updatedBy",
    "updatedAt"
)
SELECT
    up.id,
    d.id,
    r.id,
    CURRENT_DATE,
    admin.id,
    admin.id,
    NOW()
FROM (
    VALUES
        ('vignesh.u+22@sstcloud.com.au'),
        ('mohan.m+44@sstcloud.com.au'),
        ('boopesh.d+66@sstcloud.com.au'),
        ('swathi.c+88@sstcloud.com.au'),
        ('bharath.c+99@sstcloud.com.au'),
        ('akhila.s+55@sstcloud.com.au')
) AS v(email)
JOIN "userAccess"."userProfiles" up ON up.email = v.email
JOIN "userAccess".departments d ON d.code = 'general'
JOIN "userAccess".roles r ON r.code = 'vendor'
CROSS JOIN (
    SELECT id
    FROM "userAccess"."userProfiles"
    WHERE email = 'admin@sstcloud.com.au'
    LIMIT 1
) AS admin
WHERE NOT EXISTS (
    SELECT 1
    FROM "userAccess"."userMappings" um
    WHERE um."userId" = up.id
      AND um."departmentId" = d.id
      AND um."roleId" = r.id
);

UPDATE master.organisations o
SET
    email = v.email,
    "linkedUserProfileId" = up.id,
    "updatedAt" = NOW()
FROM (
    VALUES
        ('ACME',     'vignesh.u+22@sstcloud.com.au'),
        ('SST',      'mohan.m+44@sstcloud.com.au'),
        ('NEXUS',    'boopesh.d+66@sstcloud.com.au'),
        ('APEX',     'swathi.c+88@sstcloud.com.au'),
        ('ZENITH',   'bharath.c+99@sstcloud.com.au'),
        ('MERIDIAN', 'akhila.s+55@sstcloud.com.au')
) AS v(org_code, email)
JOIN "userAccess"."userProfiles" up ON up.email = v.email
WHERE UPPER(o."organisationCode") = v.org_code;

-- ---------------------------------------------------------------------------
-- RFP vendor invite email — template body, subject, and notification params.
-- ---------------------------------------------------------------------------

UPDATE notifications."notificationTemplateTypes"
SET
    description = 'Sent when a vendor is invited to respond to an open RFP.',
    "notificationParams" = '"{{recipient_name}}", "{{rfp_name}}", "{{organization_name}}", "{{submission_deadline}}", "{{action_link_html}}", "{{redirect_link}}"',
    "updatedAt" = NOW()
WHERE code = 'vendor_invite';

UPDATE notifications."notificationTemplates" t
SET
    subject = 'RFP invitation — {{rfp_name}}',
    message = $html$
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#111;">
  <p>Dear {{recipient_name}},</p>
  <p>You have been invited to participate in <strong>{{rfp_name}}</strong> for <strong>{{organization_name}}</strong>.</p>
  <p>We invite you to review the RFP details and submit your proposal through our RFP portal before the submission deadline.</p>
  <p><strong>RFP Details</strong></p>
  <ul>
    <li><strong>RFP:</strong> {{rfp_name}}</li>
    <li><strong>Organization:</strong> {{organization_name}}</li>
    <li><strong>Submission Deadline:</strong> {{submission_deadline}}</li>
  </ul>
  <p>Please sign in to the portal to view the complete RFP requirements and submit your response.</p>
  <p>{{action_link_html}}</p>
  <p>If you have any questions regarding this RFP, please contact the RFP administrator through the portal.</p>
  <p>We look forward to receiving your proposal.</p>
  <p>Regards,<br><strong>CLM Team</strong></p>
</div>
$html$,
    "updatedAt" = NOW()
FROM notifications."notificationTemplateTypes" ty
WHERE t."templateTypeId" = ty.id
  AND ty.code = 'vendor_invite'
  AND t."isDefault" = TRUE;

--------------------------------------------------------------------------------
-- ORIGINAL: V95__rfp_submissions_history.sql  (Flyway V95)
--------------------------------------------------------------------------------

-- ============================================================================
-- RFP submission snapshot history (mirrors forms.formSubmissionsHistory)
-- ============================================================================

CREATE TABLE IF NOT EXISTS forms."rfpSubmissionsHistory"
(
    id SERIAL PRIMARY KEY,

    "sourceId" UUID NOT NULL,
    "actionType" VARCHAR(10) NOT NULL
        CHECK ("actionType" IN ('INSERT', 'UPDATE')),
    "historyAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "rfpName" VARCHAR(50),
    "rfpNumber" VARCHAR(25),
    "rfpCategory" forms.rfp_category,
    "rfpType" forms.rfp_type,
    priority forms.rfp_priority,

    description TEXT,
    "scopeOfWork" TEXT,
    "businessRequirements" TEXT,
    "expectedDeliverables" TEXT,
    "requiredServices" TEXT,
    "expectedOutcomes" TEXT,

    "requesterName" VARCHAR(50),
    "requesterEmail" VARCHAR(50),

    department UUID,

    "submissionStartDate" DATE,
    "submissionDeadline" DATE,
    "evaluationStartDate" DATE,

    "budgetType" forms.rfp_budget_type,
    "maximumBudget" NUMERIC(12, 2),
    currency VARCHAR(10),
    "taxIncluded" BOOLEAN DEFAULT TRUE,

    "rfpStatus" forms.rfp_status,
    "evaluationComments" TEXT,

    "isEvaluationCriteriaEnabled" BOOLEAN DEFAULT FALSE,

    "rfpTemplateId" UUID,
    "proposalTemplateId" UUID,
    "evaluationTemplateId" UUID,

    "isActive" BOOLEAN DEFAULT TRUE,
    "isWorkflowApprovalMapped" BOOLEAN NOT NULL DEFAULT FALSE,

    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMPTZ,
    "updatedAt" TIMESTAMPTZ,

    "userName" VARCHAR(200),
    "userEmail" VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_history_at
    ON forms."rfpSubmissionsHistory" ("historyAt");

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_history_source
    ON forms."rfpSubmissionsHistory" ("sourceId");

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_history_submission_at
    ON forms."rfpSubmissionsHistory" ("sourceId", "historyAt");

DROP TRIGGER IF EXISTS trg_rfp_submissions_history
    ON forms."rfpSubmissions";

CREATE OR REPLACE FUNCTION forms.fn_rfp_submissions_history()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    v_actor UUID;
    v_name VARCHAR(200);
    v_email VARCHAR(100);
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_actor := COALESCE(NEW."createdBy", NEW."updatedBy");
    ELSE
        v_actor := COALESCE(NEW."updatedBy", NEW."createdBy");
    END IF;

    SELECT s."userName", s."userEmail"
    INTO v_name, v_email
    FROM forms.resolve_user_audit_snapshot(v_actor) s;

    INSERT INTO forms."rfpSubmissionsHistory"
    (
        "sourceId", "actionType", "historyAt",
        "rfpName", "rfpNumber", "rfpCategory", "rfpType", priority,
        description, "scopeOfWork", "businessRequirements",
        "expectedDeliverables", "requiredServices", "expectedOutcomes",
        "requesterName", "requesterEmail", department,
        "submissionStartDate", "submissionDeadline", "evaluationStartDate",
        "budgetType", "maximumBudget", currency, "taxIncluded",
        "rfpStatus", "evaluationComments", "isEvaluationCriteriaEnabled",
        "rfpTemplateId", "proposalTemplateId", "evaluationTemplateId",
        "isActive", "isWorkflowApprovalMapped",
        "createdBy", "updatedBy", "createdAt", "updatedAt",
        "userName", "userEmail"
    )
    VALUES
    (
        NEW.id, TG_OP, NOW(),
        NEW."rfpName", NEW."rfpNumber", NEW."rfpCategory", NEW."rfpType", NEW.priority,
        NEW.description, NEW."scopeOfWork", NEW."businessRequirements",
        NEW."expectedDeliverables", NEW."requiredServices", NEW."expectedOutcomes",
        NEW."requesterName", NEW."requesterEmail", NEW.department,
        NEW."submissionStartDate", NEW."submissionDeadline", NEW."evaluationStartDate",
        NEW."budgetType", NEW."maximumBudget", NEW.currency, NEW."taxIncluded",
        NEW."rfpStatus", NEW."evaluationComments", NEW."isEvaluationCriteriaEnabled",
        NEW."rfpTemplateId", NEW."proposalTemplateId", NEW."evaluationTemplateId",
        NEW."isActive", NEW."isWorkflowApprovalMapped",
        NEW."createdBy", NEW."updatedBy", NEW."createdAt", NEW."updatedAt",
        v_name, v_email
    );

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_rfp_submissions_history
    ON forms."rfpSubmissions";

CREATE TRIGGER trg_rfp_submissions_history
AFTER INSERT OR UPDATE
ON forms."rfpSubmissions"
FOR EACH ROW
EXECUTE FUNCTION forms.fn_rfp_submissions_history();

--------------------------------------------------------------------------------
-- ORIGINAL: V96__rfp_submission_responses_history.sql  (Flyway V96)
--------------------------------------------------------------------------------

-- ============================================================================
-- RFP submission response snapshot history
-- (mirrors forms.formSubmissionResponsesHistory)
-- ============================================================================

CREATE TABLE IF NOT EXISTS forms."rfpSubmissionResponsesHistory"
(
    id SERIAL PRIMARY KEY,

    "sourceId" UUID NOT NULL,
    "actionType" VARCHAR(10) NOT NULL
        CHECK ("actionType" IN ('INSERT', 'UPDATE')),
    "historyAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "rfpSubmissionId" UUID NOT NULL,
    "fieldId" UUID NOT NULL,
    "optionValueRef" UUID,
    "lookupOptionRef" UUID,

    "valueText" TEXT,
    "valueNum" DOUBLE PRECISION,
    "valueBool" BOOLEAN,
    "valueDate" DATE,
    "valueTs" TIMESTAMP,
    "dateFrom" DATE,
    "dateTo" DATE,
    "dialCode" VARCHAR(5),
    "phoneNumber" VARCHAR(20),
    "currencyCode" VARCHAR(3),
    "valueAttachmentId" UUID,

    "createdAt" TIMESTAMPTZ,
    "updatedAt" TIMESTAMPTZ,
    "createdBy" UUID,
    "updatedBy" UUID,

    "userName" VARCHAR(200),
    "userEmail" VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS idx_rfp_submission_responses_history_at
    ON forms."rfpSubmissionResponsesHistory" ("historyAt");

CREATE INDEX IF NOT EXISTS idx_rfp_submission_responses_history_source
    ON forms."rfpSubmissionResponsesHistory" ("sourceId");

CREATE INDEX IF NOT EXISTS idx_rfp_submission_responses_history_submission
    ON forms."rfpSubmissionResponsesHistory" ("rfpSubmissionId", "historyAt");

CREATE OR REPLACE FUNCTION forms.fn_rfp_submission_responses_history()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    v_actor UUID;
    v_name VARCHAR(200);
    v_email VARCHAR(100);
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_actor := COALESCE(NEW."createdBy", NEW."updatedBy");
    ELSE
        v_actor := COALESCE(NEW."updatedBy", NEW."createdBy");
    END IF;

    SELECT s."userName", s."userEmail"
    INTO v_name, v_email
    FROM forms.resolve_user_audit_snapshot(v_actor) s;

    INSERT INTO forms."rfpSubmissionResponsesHistory"
    (
        "sourceId", "actionType", "historyAt",
        "rfpSubmissionId", "fieldId", "optionValueRef", "lookupOptionRef",
        "valueText", "valueNum", "valueBool", "valueDate", "valueTs",
        "dateFrom", "dateTo", "dialCode", "phoneNumber", "currencyCode",
        "valueAttachmentId",
        "createdAt", "updatedAt", "createdBy", "updatedBy",
        "userName", "userEmail"
    )
    VALUES
    (
        NEW.id, TG_OP, NOW(),
        NEW."rfpSubmissionId", NEW."fieldId", NEW."optionValueRef", NEW."lookupOptionRef",
        NEW."valueText", NEW."valueNum", NEW."valueBool", NEW."valueDate", NEW."valueTs",
        NEW."dateFrom", NEW."dateTo", NEW."dialCode", NEW."phoneNumber", NEW."currencyCode",
        NEW."valueAttachmentId",
        NEW."createdAt", NEW."updatedAt", NEW."createdBy", NEW."updatedBy",
        v_name, v_email
    );

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_rfp_submission_responses_history
    ON forms."rfpSubmissionResponses";

CREATE TRIGGER trg_rfp_submission_responses_history
AFTER INSERT OR UPDATE
ON forms."rfpSubmissionResponses"
FOR EACH ROW
EXECUTE FUNCTION forms.fn_rfp_submission_responses_history();

--------------------------------------------------------------------------------
-- ORIGINAL: V97__proposal_submissions_history.sql  (Flyway V97)
--------------------------------------------------------------------------------

-- ============================================================================
-- Proposal submission + response snapshot history
-- (mirrors forms.formSubmissionsHistory / formSubmissionResponsesHistory)
-- ============================================================================

CREATE TABLE IF NOT EXISTS forms."proposalSubmissionsHistory"
(
    id SERIAL PRIMARY KEY,

    "sourceId" UUID NOT NULL,
    "actionType" VARCHAR(10) NOT NULL
        CHECK ("actionType" IN ('INSERT', 'UPDATE')),
    "historyAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "proposalCode" TEXT,
    "rfpSubmissionId" UUID,
    "vendorId" UUID,
    "proposalDate" DATE,
    currency VARCHAR(25),
    "proposalSummary" TEXT,
    "proposedSolution" TEXT,
    "proposalAmount" NUMERIC(12, 2) DEFAULT 0 NOT NULL,
    declaration BOOLEAN DEFAULT TRUE,
    "vendorRepresentativeName" VARCHAR(100),
    "vendorRepresentativeEmail" VARCHAR(100),
    status forms.proposal_status,
    "isActive" BOOLEAN DEFAULT TRUE,

    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMPTZ,
    "updatedAt" TIMESTAMPTZ,

    "userName" VARCHAR(200),
    "userEmail" VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS idx_proposal_submissions_history_at
    ON forms."proposalSubmissionsHistory" ("historyAt");

CREATE INDEX IF NOT EXISTS idx_proposal_submissions_history_source
    ON forms."proposalSubmissionsHistory" ("sourceId");

CREATE INDEX IF NOT EXISTS idx_proposal_submissions_history_submission_at
    ON forms."proposalSubmissionsHistory" ("sourceId", "historyAt");

CREATE OR REPLACE FUNCTION forms.fn_proposal_submissions_history()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    v_actor UUID;
    v_name VARCHAR(200);
    v_email VARCHAR(100);
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_actor := COALESCE(NEW."createdBy", NEW."updatedBy");
    ELSE
        v_actor := COALESCE(NEW."updatedBy", NEW."createdBy");
    END IF;

    SELECT s."userName", s."userEmail"
    INTO v_name, v_email
    FROM forms.resolve_user_audit_snapshot(v_actor) s;

    INSERT INTO forms."proposalSubmissionsHistory"
    (
        "sourceId", "actionType", "historyAt",
        "proposalCode", "rfpSubmissionId", "vendorId", "proposalDate", currency,
        "proposalSummary", "proposedSolution", "proposalAmount", declaration,
        "vendorRepresentativeName", "vendorRepresentativeEmail",
        status, "isActive",
        "createdBy", "updatedBy", "createdAt", "updatedAt",
        "userName", "userEmail"
    )
    VALUES
    (
        NEW.id, TG_OP, NOW(),
        NEW."proposalCode", NEW."rfpSubmissionId", NEW."vendorId", NEW."proposalDate", NEW.currency,
        NEW."proposalSummary", NEW."proposedSolution", NEW."proposalAmount", NEW.declaration,
        NEW."vendorRepresentativeName", NEW."vendorRepresentativeEmail",
        NEW.status, NEW."isActive",
        NEW."createdBy", NEW."updatedBy", NEW."createdAt", NEW."updatedAt",
        v_name, v_email
    );

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_proposal_submissions_history
    ON forms."proposalSubmissions";

CREATE TRIGGER trg_proposal_submissions_history
AFTER INSERT OR UPDATE
ON forms."proposalSubmissions"
FOR EACH ROW
EXECUTE FUNCTION forms.fn_proposal_submissions_history();


-- ============================================================================
-- Proposal submission responses history
-- ============================================================================

CREATE TABLE IF NOT EXISTS forms."proposalSubmissionResponsesHistory"
(
    id SERIAL PRIMARY KEY,

    "sourceId" UUID NOT NULL,
    "actionType" VARCHAR(10) NOT NULL
        CHECK ("actionType" IN ('INSERT', 'UPDATE')),
    "historyAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "proposalSubmissionId" UUID NOT NULL,
    "fieldId" UUID NOT NULL,
    "optionValueRef" UUID,
    "lookupOptionRef" UUID,

    "valueText" TEXT,
    "valueNum" DOUBLE PRECISION,
    "valueBool" BOOLEAN,
    "valueDate" DATE,
    "valueTs" TIMESTAMP,
    "dateFrom" DATE,
    "dateTo" DATE,
    "dialCode" VARCHAR(5),
    "phoneNumber" VARCHAR(20),
    "currencyCode" VARCHAR(3),
    "valueAttachmentId" UUID,

    "createdAt" TIMESTAMPTZ,
    "updatedAt" TIMESTAMPTZ,
    "createdBy" UUID,
    "updatedBy" UUID,

    "userName" VARCHAR(200),
    "userEmail" VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS idx_proposal_submission_responses_history_at
    ON forms."proposalSubmissionResponsesHistory" ("historyAt");

CREATE INDEX IF NOT EXISTS idx_proposal_submission_responses_history_source
    ON forms."proposalSubmissionResponsesHistory" ("sourceId");

CREATE INDEX IF NOT EXISTS idx_proposal_submission_responses_history_submission
    ON forms."proposalSubmissionResponsesHistory" ("proposalSubmissionId", "historyAt");

CREATE OR REPLACE FUNCTION forms.fn_proposal_submission_responses_history()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    v_actor UUID;
    v_name VARCHAR(200);
    v_email VARCHAR(100);
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_actor := COALESCE(NEW."createdBy", NEW."updatedBy");
    ELSE
        v_actor := COALESCE(NEW."updatedBy", NEW."createdBy");
    END IF;

    SELECT s."userName", s."userEmail"
    INTO v_name, v_email
    FROM forms.resolve_user_audit_snapshot(v_actor) s;

    INSERT INTO forms."proposalSubmissionResponsesHistory"
    (
        "sourceId", "actionType", "historyAt",
        "proposalSubmissionId", "fieldId", "optionValueRef", "lookupOptionRef",
        "valueText", "valueNum", "valueBool", "valueDate", "valueTs",
        "dateFrom", "dateTo", "dialCode", "phoneNumber", "currencyCode",
        "valueAttachmentId",
        "createdAt", "updatedAt", "createdBy", "updatedBy",
        "userName", "userEmail"
    )
    VALUES
    (
        NEW.id, TG_OP, NOW(),
        NEW."proposalSubmissionId", NEW."fieldId", NEW."optionValueRef", NEW."lookupOptionRef",
        NEW."valueText", NEW."valueNum", NEW."valueBool", NEW."valueDate", NEW."valueTs",
        NEW."dateFrom", NEW."dateTo", NEW."dialCode", NEW."phoneNumber", NEW."currencyCode",
        NEW."valueAttachmentId",
        NEW."createdAt", NEW."updatedAt", NEW."createdBy", NEW."updatedBy",
        v_name, v_email
    );

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_proposal_submission_responses_history
    ON forms."proposalSubmissionResponses";

CREATE TRIGGER trg_proposal_submission_responses_history
AFTER INSERT OR UPDATE
ON forms."proposalSubmissionResponses"
FOR EACH ROW
EXECUTE FUNCTION forms.fn_proposal_submission_responses_history();

--------------------------------------------------------------------------------
-- ORIGINAL: V98__form_fields_lookup_selection.sql  (Flyway V98)
--------------------------------------------------------------------------------

-- Persist lookup single/multi mode (vendor, department, user, etc.)
ALTER TABLE forms."formFields"
    ADD COLUMN IF NOT EXISTS "lookupSelection" VARCHAR(10);

COMMENT ON COLUMN forms."formFields"."lookupSelection" IS
    'Lookup widget mode: single or multi';

--------------------------------------------------------------------------------
-- ORIGINAL: V99__ai_schema_update.sql  (Flyway V99)
--------------------------------------------------------------------------------

-- ============================================================================
-- ai.chatMessages: rename promptTokens -> inputTokens, add outputTokens
-- ============================================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'ai'
          AND table_name = 'chatMessages'
          AND column_name = 'promptTokens'
    ) AND NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'ai'
          AND table_name = 'chatMessages'
          AND column_name = 'inputTokens'
    ) THEN
        ALTER TABLE ai."chatMessages"
            RENAME COLUMN "promptTokens" TO "inputTokens";
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'ai'
          AND table_name = 'chatMessages'
    ) AND NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'ai'
          AND table_name = 'chatMessages'
          AND column_name = 'outputTokens'
    ) THEN
        ALTER TABLE ai."chatMessages"
            ADD COLUMN "outputTokens" INTEGER;
    END IF;
END $$;

-- ============================================================================
-- Drop ai.chatFeedback.messageId and its FK / unique / index.
-- Feedback stays at user + like/dislike + comment only.
-- ============================================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'ai'
          AND table_name = 'chatFeedback'
    ) THEN
        ALTER TABLE ai."chatFeedback"
            DROP CONSTRAINT IF EXISTS uq_chat_feedback_message_user;

        ALTER TABLE ai."chatFeedback"
            DROP CONSTRAINT IF EXISTS fk_chat_feedback_message_id;
    END IF;
END $$;

DROP INDEX IF EXISTS ai.idx_chat_feedback_message_id;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'ai'
          AND table_name = 'chatFeedback'
          AND column_name = 'messageId'
    ) THEN
        ALTER TABLE ai."chatFeedback"
            DROP COLUMN "messageId";
    END IF;
END $$;

-- ============================================================================
-- ai.documents: link each document to contracts.contractDetails
-- ============================================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'ai'
          AND table_name = 'documents'
    ) AND NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'ai'
          AND table_name = 'documents'
          AND column_name = 'contractId'
    ) THEN
        ALTER TABLE ai.documents
            ADD COLUMN "contractId" UUID;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'ai'
          AND table_name = 'documents'
          AND column_name = 'contractId'
    ) AND EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'contracts'
          AND table_name = 'contractDetails'
    ) AND NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_ai_documents_contract_id'
    ) THEN
        ALTER TABLE ai.documents
            ADD CONSTRAINT fk_ai_documents_contract_id
                FOREIGN KEY ("contractId")
                REFERENCES contracts."contractDetails"(id)
                ON UPDATE CASCADE
                ON DELETE RESTRICT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_ai_documents_contract_id
    ON ai.documents ("contractId")
    WHERE "isActive" = TRUE AND "isDeleted" = FALSE;

-- ============================================================================
-- ai.document_processing_status: add chunk_ready
-- ai.documents: rename processingStatus -> status
-- ============================================================================

ALTER TYPE ai.document_processing_status
    ADD VALUE IF NOT EXISTS 'chunk_ready';

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'ai'
          AND table_name = 'documents'
          AND column_name = 'processingStatus'
    ) AND NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'ai'
          AND table_name = 'documents'
          AND column_name = 'status'
    ) THEN
        ALTER TABLE ai.documents
            RENAME COLUMN "processingStatus" TO status;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'ai'
          AND table_name = 'documents'
    ) AND NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'ai'
          AND table_name = 'documents'
          AND column_name = 'summary'
    ) THEN
        ALTER TABLE ai.documents
            ADD COLUMN "summary" TEXT;
    END IF;
END $$;

DROP INDEX IF EXISTS ai.idx_ai_documents_processing_status;

CREATE INDEX IF NOT EXISTS idx_ai_documents_status
    ON ai.documents (status)
    WHERE "isActive" = TRUE AND "isDeleted" = FALSE;

-- ============================================================================
-- userAccess.modules: Ask AI under Overview
-- ============================================================================

INSERT INTO "userAccess".modules
(
    "featureId",
    name,
    code,
    description,
    "order"
)
SELECT
    f.id,
    'Ask AI',
    'ask_ai',
    'Chat with AI to search contracts, ask questions, and get insights from documents.',
    3
FROM "userAccess".features f
WHERE f.name = 'Overview'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess".modules m
      WHERE m.name = 'Ask AI'
  );

-- ============================================================================
-- userAccess.components: View AI Dashboard Page under Ask AI
-- ============================================================================

INSERT INTO "userAccess".components
(
    "moduleId",
    name,
    code,
    description,
    "order"
)
SELECT
    m.id,
    'View Ask AI Page',
    'view_ask_ai_page',
    'Open the Ask AI page to chat and view AI-powered answers.',
    1
FROM "userAccess".modules m
WHERE m.name = 'Ask AI'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess".components c
      WHERE c.code = 'view_ask_ai_page'
  );

--------------------------------------------------------------------------------
-- ORIGINAL: V100__ai_feedback_schema.sql  (Flyway V100)
--------------------------------------------------------------------------------

-- Drop isUpcoming from contracts.contractDetails
ALTER TABLE contracts."contractDetails"
    DROP COLUMN IF EXISTS "isUpcoming";

-- Drop existing chatFeedback table
DROP TABLE IF EXISTS ai."chatFeedback";

-- Create new table to get the userFeedback

CREATE TABLE IF NOT EXISTS ai."userFeedback"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "userId" UUID NOT NULL,

    "feedbackComment" TEXT,

    "questionaryCount" INTEGER NOT NULL DEFAULT 0,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_user_feedback_user
        FOREIGN KEY ("userId")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS ai."feedbackQuestions"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    category VARCHAR(100) NOT NULL,

    "feedbackQuestion" TEXT NOT NULL,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_feedback_questions_category
        UNIQUE (category)
);

INSERT INTO ai."feedbackQuestions"
(
    category,
    "feedbackQuestion"
)
VALUES
(
    'Speed',
    'How satisfied are you with the response speed?'
),
(
    'Accuracy',
    'How accurate was the AI response?'
),
(
    'Reliability',
    'How reliable and trustworthy was the AI response?'
),
(
    'Completeness',
    'How complete was the response in addressing your question?'
),
(
    'Clear Understanding',
    'How clearly did the AI understand and respond to your question?'
);

CREATE TABLE IF NOT EXISTS ai."userFeedbackDetails"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "feedbackId" UUID NOT NULL,

    "questionId" UUID NOT NULL,

    rating INTEGER,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_user_feedback_details_feedback
        FOREIGN KEY ("feedbackId")
        REFERENCES ai."userFeedback"(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

    CONSTRAINT fk_user_feedback_details_question
        FOREIGN KEY ("questionId")
        REFERENCES ai."feedbackQuestions"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);
