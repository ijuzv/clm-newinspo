-- V17__vendor_rfp_evaluation.sql-- Theme: Vendor/RFP unique, evaluation workflow-- Original Flyway range: V107 through V113 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V107__vendor_proposal_open_and_org_contacts.sql  (Flyway V107)
--------------------------------------------------------------------------------

-- Open proposal rows per invited vendor, vendor self-edit contacts, vendor role perms.

ALTER TABLE master.organisations
    ADD COLUMN IF NOT EXISTS "secondaryContactName" VARCHAR(150),
    ADD COLUMN IF NOT EXISTS "secondaryEmail" VARCHAR(150);

ALTER TABLE forms."rfpVendorInvitations"
    ADD COLUMN IF NOT EXISTS "declineReason" TEXT;

ALTER TABLE forms."rfpVendorInvitations"
    ADD COLUMN IF NOT EXISTS "clarificationEndDate" TEXT;

ALTER TABLE forms."proposalSubmissions"
    ADD COLUMN IF NOT EXISTS "withdrawReason" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_proposal_submissions_rfp_vendor_active
    ON forms."proposalSubmissions" ("rfpSubmissionId", "vendorId")
    WHERE "isActive" IS TRUE
      AND "rfpSubmissionId" IS NOT NULL
      AND "vendorId" IS NOT NULL;

-- Vendor role: no RFP module.
DELETE FROM "userAccess"."rolePermissions" rp
USING "userAccess".roles r,
      "userAccess".modules m
WHERE rp."roleId" = r.id
  AND rp."moduleId" = m.id
  AND r.code = 'vendor'
  AND m.code = 'rfp_management';

-- Vendor role: view + add (edit) vendor management.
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
JOIN "userAccess".modules m ON m.code = 'vendor_management'
JOIN "userAccess".components c ON c."moduleId" = m.id
    AND c.code IN ('view_vendor_page', 'add_vendor_page')
WHERE r.code = 'vendor'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id
        AND rp."moduleId" = m.id
        AND rp."componentId" = c.id
  );

--------------------------------------------------------------------------------
-- ORIGINAL: V108__rfp_proposal_unique.sql  (Flyway V108)
--------------------------------------------------------------------------------

ALTER TABLE forms."rfpVendorInvitations"
ADD COLUMN IF NOT EXISTS "declineReason" TEXT;

ALTER TABLE forms."rfpVendorInvitations"
ADD COLUMN IF NOT EXISTS "clarificationEndDate" DATE;

-- ============================================================================
-- One approval row per workflow level per RFP / proposal submission
-- (mirrors uq_submission_approvals_submission_level for contracts)
-- ============================================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'uk_workflow_level_rfpsubmission'
          AND conrelid = 'workflow."submissionApprovals"'::regclass
    ) THEN
        ALTER TABLE workflow."submissionApprovals"
            ADD CONSTRAINT uk_workflow_level_rfpsubmission
            UNIQUE ("workflowLevelId", "rfpSubmissionId");
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'uk_workflow_level_proposalsubmission'
          AND conrelid = 'workflow."submissionApprovals"'::regclass
    ) THEN
        ALTER TABLE workflow."submissionApprovals"
            ADD CONSTRAINT uk_workflow_level_proposalsubmission
            UNIQUE ("workflowLevelId", "proposalSubmissionId");
    END IF;
END
$$;

UPDATE ai."feedbackQuestions"
SET "isEnabled" = FALSE
WHERE category = 'Reliability';

--------------------------------------------------------------------------------
-- ORIGINAL: V109__vendor_invitation_history.sql  (Flyway V109)
--------------------------------------------------------------------------------

-- ============================================================================
-- RFP vendor invitation snapshot history
-- (mirrors forms.formSubmissionsHistory / forms.rfpSubmissionsHistory)
-- ============================================================================

CREATE TABLE IF NOT EXISTS forms."rfpVendorInvitationsHistory"
(
    id SERIAL PRIMARY KEY,

    "sourceId" UUID NOT NULL,
    "actionType" VARCHAR(10) NOT NULL
        CHECK ("actionType" IN ('INSERT', 'UPDATE')),
    "historyAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "rfpSubmissionId" UUID NOT NULL,
    "vendorId" UUID NOT NULL,

    status forms.vendor_invitation_status,

    "isActive" BOOLEAN DEFAULT TRUE,

    "invitationAt" TIMESTAMPTZ,
    "viewedAt" TIMESTAMPTZ,
    "respondedAt" TIMESTAMPTZ,
    "declinedAt" TIMESTAMPTZ,
    "expiredAt" TIMESTAMPTZ,

    "declineReason" TEXT,
    "clarificationEndDate" DATE,

    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMPTZ,
    "updatedAt" TIMESTAMPTZ,

    "userName" VARCHAR(200),
    "userEmail" VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_invitations_history_at
    ON forms."rfpVendorInvitationsHistory" ("historyAt");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_invitations_history_source
    ON forms."rfpVendorInvitationsHistory" ("sourceId");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_invitations_history_source_at
    ON forms."rfpVendorInvitationsHistory" ("sourceId", "historyAt");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_invitations_history_submission
    ON forms."rfpVendorInvitationsHistory" ("rfpSubmissionId", "historyAt");

-- ============================================================================
-- Trigger function: snapshot row on INSERT / UPDATE
-- ============================================================================

CREATE OR REPLACE FUNCTION forms.fn_rfp_vendor_invitations_history()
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

    INSERT INTO forms."rfpVendorInvitationsHistory"
    (
        "sourceId", "actionType", "historyAt",
        "rfpSubmissionId", "vendorId", status, "isActive",
        "invitationAt", "viewedAt", "respondedAt", "declinedAt", "expiredAt",
        "declineReason", "clarificationEndDate",
        "createdBy", "updatedBy", "createdAt", "updatedAt",
        "userName", "userEmail"
    )
    VALUES
    (
        NEW.id, TG_OP, NOW(),
        NEW."rfpSubmissionId", NEW."vendorId", NEW.status, NEW."isActive",
        NEW."invitationAt", NEW."viewedAt", NEW."respondedAt", NEW."declinedAt", NEW."expiredAt",
        NEW."declineReason", NEW."clarificationEndDate",
        NEW."createdBy", NEW."updatedBy", NEW."createdAt", NEW."updatedAt",
        v_name, v_email
    );

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_rfp_vendor_invitations_history
    ON forms."rfpVendorInvitations";

CREATE TRIGGER trg_rfp_vendor_invitations_history
AFTER INSERT OR UPDATE
ON forms."rfpVendorInvitations"
FOR EACH ROW
EXECUTE FUNCTION forms.fn_rfp_vendor_invitations_history();

-- ============================================================================
-- Audit history reader (invitation-only; not combined with other history tables)
-- ============================================================================

DROP FUNCTION IF EXISTS forms.get_rfp_vendor_invitation_audit_history(uuid);

CREATE OR REPLACE FUNCTION forms.get_rfp_vendor_invitation_audit_history(p_source_id uuid)
RETURNS TABLE
(
    "sourceId" uuid,
    "rfpSubmissionId" uuid,
    status character varying,
    "actionType" character varying,
    "userName" character varying,
    "userEmail" character varying,
    "updatedAt" timestamp with time zone,
    "historyAt" timestamp with time zone,
    "Vendor" character varying,
    "invitationAt" timestamp with time zone,
    "viewedAt" timestamp with time zone,
    "respondedAt" timestamp with time zone,
    "declinedAt" timestamp with time zone,
    "expiredAt" timestamp with time zone,
    "declineReason" text,
    "clarificationEndDate" date
)
LANGUAGE sql
STABLE
AS $function$
    WITH history AS
    (
        SELECT
            a."sourceId",
            a."rfpSubmissionId",
            a.status::varchar AS status,
            a."actionType",
            a."userName",
            a."userEmail",
            a."updatedAt",
            a."historyAt",
            o."organisationName" AS "Vendor",
            a."invitationAt",
            a."viewedAt",
            a."respondedAt",
            a."declinedAt",
            a."expiredAt",
            a."declineReason",
            a."clarificationEndDate"
        FROM forms."rfpVendorInvitationsHistory" a
        LEFT JOIN master.organisations o
            ON o.id = a."vendorId"
        WHERE a."sourceId" = p_source_id
    ),
    deduped AS
    (
        SELECT
            h.*,
            LAG(h.status) OVER
            (
                PARTITION BY h."sourceId"
                ORDER BY h."historyAt", h."updatedAt"
            ) AS prev_status,
            LAG(h."userEmail") OVER
            (
                PARTITION BY h."sourceId"
                ORDER BY h."historyAt", h."updatedAt"
            ) AS prev_user_email
        FROM history h
    )
    SELECT
        d."sourceId",
        d."rfpSubmissionId",
        d.status,
        d."actionType",
        d."userName",
        d."userEmail",
        d."updatedAt",
        d."historyAt",
        d."Vendor",
        d."invitationAt",
        d."viewedAt",
        d."respondedAt",
        d."declinedAt",
        d."expiredAt",
        d."declineReason",
        d."clarificationEndDate"
    FROM deduped d
    WHERE NOT
    (
        d.status IS NOT DISTINCT FROM d.prev_status
        AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
    )
    ORDER BY
        d."historyAt",
        d."updatedAt";
$function$;

-- ============================================================================
-- Update admin.truncate_clm_data to flush invitation history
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
    TRUNCATE TABLE forms."rfpVendorInvitationsHistory";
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
-- ORIGINAL: V110__rfp_vendor_questions_subject_document.sql  (Flyway V110)
--------------------------------------------------------------------------------

-- ============================================================================
-- RFP vendor questions: subject + clarification document attachment
-- Align rfpVendorInvitations.clarificationEndDate to DATE
-- ============================================================================

ALTER TABLE forms."rfpVendorQuestions"
ADD COLUMN IF NOT EXISTS subject VARCHAR(255);

ALTER TABLE forms."rfpVendorQuestions"
ADD COLUMN IF NOT EXISTS "clarificationDocumentAttachmentId" UUID;

COMMENT ON COLUMN forms."rfpVendorQuestions".subject
    IS 'Subject line for the vendor question/clarification';

COMMENT ON COLUMN forms."rfpVendorQuestions"."clarificationDocumentAttachmentId"
    IS 'Foreign key to fileAttachments for the clarification supporting document';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_vendor_questions_clarification_document'
    ) THEN
        ALTER TABLE forms."rfpVendorQuestions"
            ADD CONSTRAINT fk_rfp_vendor_questions_clarification_document
            FOREIGN KEY ("clarificationDocumentAttachmentId")
            REFERENCES forms."fileAttachments"(id)
            ON UPDATE NO ACTION
            ON DELETE SET NULL;
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_questions_clarification_document
    ON forms."rfpVendorQuestions" ("clarificationDocumentAttachmentId");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_enum
        WHERE enumtypid = 'forms.file_attachment_source_type'::regtype
          AND enumlabel = 'rfp_clarification'
    ) THEN
        ALTER TYPE forms.file_attachment_source_type
            ADD VALUE 'rfp_clarification';
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_enum
        WHERE enumtypid = 'forms.file_attachment_kind'::regtype
          AND enumlabel = 'clarification_document'
    ) THEN
        ALTER TYPE forms.file_attachment_kind
            ADD VALUE 'clarification_document';
    END IF;
END
$$;

-- V107 added clarificationEndDate as TEXT; V108 DATE add was a no-op if TEXT existed.
-- History trigger expects DATE — TEXT → DATE insert fails.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'forms'
          AND table_name = 'rfpVendorInvitations'
          AND column_name = 'clarificationEndDate'
          AND data_type IN ('text', 'character varying')
    ) THEN
        ALTER TABLE forms."rfpVendorInvitations"
            ALTER COLUMN "clarificationEndDate" TYPE DATE
            USING NULLIF(TRIM("clarificationEndDate"), '')::DATE;
    ELSIF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'forms'
          AND table_name = 'rfpVendorInvitations'
          AND column_name = 'clarificationEndDate'
    ) THEN
        ALTER TABLE forms."rfpVendorInvitations"
            ADD COLUMN "clarificationEndDate" DATE;
    END IF;
END
$$;

CREATE OR REPLACE FUNCTION forms.fn_rfp_vendor_invitations_history()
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

    INSERT INTO forms."rfpVendorInvitationsHistory"
    (
        "sourceId", "actionType", "historyAt",
        "rfpSubmissionId", "vendorId", status, "isActive",
        "invitationAt", "viewedAt", "respondedAt", "declinedAt", "expiredAt",
        "declineReason", "clarificationEndDate",
        "createdBy", "updatedBy", "createdAt", "updatedAt",
        "userName", "userEmail"
    )
    VALUES
    (
        NEW.id, TG_OP, NOW(),
        NEW."rfpSubmissionId", NEW."vendorId", NEW.status, NEW."isActive",
        NEW."invitationAt", NEW."viewedAt", NEW."respondedAt", NEW."declinedAt", NEW."expiredAt",
        NEW."declineReason", NEW."clarificationEndDate"::DATE,
        NEW."createdBy", NEW."updatedBy", NEW."createdAt", NEW."updatedAt",
        v_name, v_email
    );

    RETURN NEW;
END;
$function$;

-- Proposal status: declined (invitation declined)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_enum e
        JOIN pg_type t ON t.oid = e.enumtypid
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = 'forms'
          AND t.typname = 'proposal_status'
          AND e.enumlabel = 'declined'
    ) THEN
        ALTER TYPE forms.proposal_status ADD VALUE 'declined';
    END IF;
END
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V111__proposal_evaluation_rfp_level_workflow.sql  (Flyway V111)
--------------------------------------------------------------------------------

-- Proposal evaluation: RFP-level submissionApprovals (isProposalEvaluation)
-- + link proposalEvaluationApproval → submissionApprovals (submissionApprovalId).
-- Expand evaluation_submission_status for pending/upcoming/skipped/award/withdraw.

-- ============================================================
-- Enum: evaluation_submission_status
-- ============================================================

ALTER TYPE forms.evaluation_submission_status ADD VALUE IF NOT EXISTS 'pending';
ALTER TYPE forms.evaluation_submission_status ADD VALUE IF NOT EXISTS 'upcoming';
ALTER TYPE forms.evaluation_submission_status ADD VALUE IF NOT EXISTS 'skipped';
ALTER TYPE forms.evaluation_submission_status ADD VALUE IF NOT EXISTS 'selected';
ALTER TYPE forms.evaluation_submission_status ADD VALUE IF NOT EXISTS 'withdrawn';

-- ============================================================
-- workflow.submissionApprovals.isProposalEvaluation
-- false = contract / RFP publish; true = proposal evaluation chain
-- ============================================================

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "isProposalEvaluation" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_submission_approvals_is_proposal_evaluation
    ON workflow."submissionApprovals" ("isProposalEvaluation")
    WHERE "isProposalEvaluation" = true;

CREATE INDEX IF NOT EXISTS idx_submission_approvals_rfp_eval_flag
    ON workflow."submissionApprovals" ("rfpSubmissionId", "isProposalEvaluation")
    WHERE "rfpSubmissionId" IS NOT NULL;

-- ============================================================
-- forms.proposalEvaluationApproval.submissionApprovalId
-- ============================================================

ALTER TABLE forms."proposalEvaluationApproval"
    ADD COLUMN IF NOT EXISTS "submissionApprovalId" UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_proposal_evaluation_approval_submission_approval'
          AND conrelid = 'forms."proposalEvaluationApproval"'::regclass
    ) THEN
        ALTER TABLE forms."proposalEvaluationApproval"
            ADD CONSTRAINT "fk_proposal_evaluation_approval_submission_approval"
            FOREIGN KEY ("submissionApprovalId")
            REFERENCES workflow."submissionApprovals"(id)
            ON DELETE RESTRICT
            ON UPDATE NO ACTION;
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_approval_submission_approval
    ON forms."proposalEvaluationApproval" ("submissionApprovalId");

-- One evaluation row per proposal per workflow level
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'uq_proposal_evaluation_approval_submission_proposal'
          AND conrelid = 'forms."proposalEvaluationApproval"'::regclass
    ) THEN
        ALTER TABLE forms."proposalEvaluationApproval"
            ADD CONSTRAINT "uq_proposal_evaluation_approval_submission_proposal"
            UNIQUE ("submissionApprovalId", "proposalSubmissionId");
    END IF;
END
$$;

COMMENT ON COLUMN workflow."submissionApprovals"."isProposalEvaluation" IS
    'true = RFP proposal-evaluation workflow; false = contract or RFP publish';

COMMENT ON COLUMN forms."proposalEvaluationApproval"."submissionApprovalId" IS
    'Links this proposal×level evaluation row to the shared RFP-level approval step';

-- ============================================================
-- forms.proposalEvaluationScores.score (evaluator-entered score)
-- ============================================================

ALTER TABLE forms."proposalEvaluationScores"
    ADD COLUMN IF NOT EXISTS score NUMERIC(12, 2);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_proposal_evaluation_scores_score'
          AND conrelid = 'forms."proposalEvaluationScores"'::regclass
    ) THEN
        ALTER TABLE forms."proposalEvaluationScores"
            ADD CONSTRAINT "chk_proposal_evaluation_scores_score"
            CHECK (score IS NULL OR (score >= 0 AND score <= 100));
    END IF;
END
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V112__notification_proposal_withdrawn.sql  (Flyway V112)
--------------------------------------------------------------------------------

-- ==========================================================
-- Add Proposal Withdrawn Notification Template Type
-- ==========================================================

INSERT INTO "notifications"."notificationTemplateTypes"
(
    name,
    code,
    description,
    "notificationParams",
    "isActive"
)
VALUES
(
    'Proposal Withdrawn',
    'proposal_withdrawn',
    'Sent when a vendor withdraws their submitted proposal',
    '"{{recipient_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{rfp_label}}", "{{withdraw_reason}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

-- ==========================================================
-- Add Default Notification Template Content
-- ==========================================================

INSERT INTO "notifications"."notificationTemplates"
(
    name,
    "templateTypeId",
    "triggerType",
    subject,
    message,
    "isDefault",
    "isActive"
)
SELECT
    s.name,
    t.id,
    'automatic',
    s.subject,
    s.message,
    TRUE,
    TRUE
FROM (
    VALUES
    (
        'proposal_withdrawn',
        'Proposal Withdrawn Default Template',
        'Proposal Withdrawn — {{rfp_label}}',
        $html$
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#111;">
  <p>Dear {{recipient_name}},</p>
  <p>Vendor <strong>{{vendor_name}}</strong> has withdrawn their proposal for RFP <strong>{{rfp_label}}</strong>.</p>
  <p><strong>Withdrawal Reason:</strong></p>
  <p style="padding:12px;background-color:#f5f5f5;border-left:3px solid #d0d0d0;margin:12px 0;">{{withdraw_reason}}</p>
  <p>Please review the details and take necessary action.</p>
  <p>Regards,<br><strong>CLM Team</strong></p>
</div>
$html$
    )
) AS s(code, name, subject, message)
INNER JOIN "notifications"."notificationTemplateTypes" t
    ON t.code = s.code
WHERE NOT EXISTS (
    SELECT 1
    FROM "notifications"."notificationTemplates" nt
    WHERE nt."templateTypeId" = t.id
      AND nt."isDefault" = TRUE
);

--------------------------------------------------------------------------------
-- ORIGINAL: V113__proposal_evaluation_approval_history.sql  (Flyway V113)
--------------------------------------------------------------------------------

-- ============================================================================
-- Proposal evaluation approval snapshot history
-- (mirrors forms.rfpVendorInvitationsHistory / forms.formSubmissionsHistory)
-- ============================================================================

CREATE TABLE IF NOT EXISTS forms."proposalEvaluationApprovalHistory"
(
    id SERIAL PRIMARY KEY,

    "sourceId" UUID NOT NULL,
    "actionType" VARCHAR(10) NOT NULL
        CHECK ("actionType" IN ('INSERT', 'UPDATE')),
    "historyAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "evaluationNumber" VARCHAR(50) NOT NULL,
    "rfpSubmissionId" UUID NOT NULL,
    "proposalSubmissionId" UUID NOT NULL,
    "vendorId" UUID NOT NULL,
    "evaluatorID" UUID,
    "submissionApprovalId" UUID,

    recommendation forms.evaluation_recommendation,
    comments TEXT,

    status forms.evaluation_submission_status,

    "submittedAt" TIMESTAMPTZ,
    "completedAt" TIMESTAMPTZ,
    "evaluationDate" TIMESTAMPTZ,

    "isActive" BOOLEAN DEFAULT TRUE,

    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMPTZ,
    "updatedAt" TIMESTAMPTZ,

    "userName" VARCHAR(200),
    "userEmail" VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_approval_history_at
    ON forms."proposalEvaluationApprovalHistory" ("historyAt");

CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_approval_history_source
    ON forms."proposalEvaluationApprovalHistory" ("sourceId");

CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_approval_history_source_at
    ON forms."proposalEvaluationApprovalHistory" ("sourceId", "historyAt");

CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_approval_history_rfp
    ON forms."proposalEvaluationApprovalHistory" ("rfpSubmissionId", "historyAt");

CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_approval_history_proposal
    ON forms."proposalEvaluationApprovalHistory" ("proposalSubmissionId", "historyAt");

-- ============================================================================
-- Trigger function: snapshot row on INSERT / UPDATE
-- ============================================================================

CREATE OR REPLACE FUNCTION forms.fn_proposal_evaluation_approval_history()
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

    INSERT INTO forms."proposalEvaluationApprovalHistory"
    (
        "sourceId", "actionType", "historyAt",
        "evaluationNumber", "rfpSubmissionId", "proposalSubmissionId",
        "vendorId", "evaluatorID", "submissionApprovalId",
        recommendation, comments, status,
        "submittedAt", "completedAt", "evaluationDate",
        "isActive",
        "createdBy", "updatedBy", "createdAt", "updatedAt",
        "userName", "userEmail"
    )
    VALUES
    (
        NEW.id, TG_OP, NOW(),
        NEW."evaluationNumber", NEW."rfpSubmissionId", NEW."proposalSubmissionId",
        NEW."vendorId", NEW."evaluatorID", NEW."submissionApprovalId",
        NEW.recommendation, NEW.comments, NEW.status,
        NEW."submittedAt", NEW."completedAt", NEW."evaluationDate",
        NEW."isActive",
        NEW."createdBy", NEW."updatedBy", NEW."createdAt", NEW."updatedAt",
        v_name, v_email
    );

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_proposal_evaluation_approval_history
    ON forms."proposalEvaluationApproval";

CREATE TRIGGER trg_proposal_evaluation_approval_history
AFTER INSERT OR UPDATE
ON forms."proposalEvaluationApproval"
FOR EACH ROW
EXECUTE FUNCTION forms.fn_proposal_evaluation_approval_history();

-- ============================================================================
-- Audit history reader (evaluation-approval-only; not combined with other history tables)
-- ============================================================================

DROP FUNCTION IF EXISTS forms.get_proposal_evaluation_approval_audit_history(uuid);

CREATE OR REPLACE FUNCTION forms.get_proposal_evaluation_approval_audit_history(p_source_id uuid)
RETURNS TABLE
(
    "sourceId" uuid,
    "evaluationNumber" character varying,
    "rfpSubmissionId" uuid,
    "proposalSubmissionId" uuid,
    "submissionApprovalId" uuid,
    status character varying,
    recommendation character varying,
    comments text,
    "actionType" character varying,
    "userName" character varying,
    "userEmail" character varying,
    "updatedAt" timestamp with time zone,
    "historyAt" timestamp with time zone,
    "Vendor" character varying,
    "submittedAt" timestamp with time zone,
    "completedAt" timestamp with time zone,
    "evaluationDate" timestamp with time zone
)
LANGUAGE sql
STABLE
AS $function$
    WITH history AS
    (
        SELECT
            a."sourceId",
            a."evaluationNumber",
            a."rfpSubmissionId",
            a."proposalSubmissionId",
            a."submissionApprovalId",
            a.status::varchar AS status,
            a.recommendation::varchar AS recommendation,
            a.comments,
            a."actionType",
            a."userName",
            a."userEmail",
            a."updatedAt",
            a."historyAt",
            o."organisationName" AS "Vendor",
            a."submittedAt",
            a."completedAt",
            a."evaluationDate"
        FROM forms."proposalEvaluationApprovalHistory" a
        LEFT JOIN master.organisations o
            ON o.id = a."vendorId"
        WHERE a."sourceId" = p_source_id
    ),
    deduped AS
    (
        SELECT
            h.*,
            LAG(h.status) OVER
            (
                PARTITION BY h."sourceId"
                ORDER BY h."historyAt", h."updatedAt"
            ) AS prev_status,
            LAG(h."userEmail") OVER
            (
                PARTITION BY h."sourceId"
                ORDER BY h."historyAt", h."updatedAt"
            ) AS prev_user_email
        FROM history h
    )
    SELECT
        d."sourceId",
        d."evaluationNumber",
        d."rfpSubmissionId",
        d."proposalSubmissionId",
        d."submissionApprovalId",
        d.status,
        d.recommendation,
        d.comments,
        d."actionType",
        d."userName",
        d."userEmail",
        d."updatedAt",
        d."historyAt",
        d."Vendor",
        d."submittedAt",
        d."completedAt",
        d."evaluationDate"
    FROM deduped d
    WHERE NOT
    (
        d.status IS NOT DISTINCT FROM d.prev_status
        AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
    )
    ORDER BY
        d."historyAt",
        d."updatedAt";
$function$;

-- ============================================================================
-- Update admin.truncate_clm_data to flush evaluation approval history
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
    TRUNCATE TABLE forms."rfpVendorInvitationsHistory";
    TRUNCATE TABLE forms."proposalEvaluationApprovalHistory";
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
