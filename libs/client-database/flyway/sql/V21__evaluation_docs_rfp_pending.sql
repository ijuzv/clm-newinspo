-- V21__evaluation_docs_rfp_pending.sql-- Theme: Evaluation history, docs, pending RFP, later patches-- Original Flyway range: V136 through V145 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V136__proposal_evaluation_history.sql  (Flyway V136)
--------------------------------------------------------------------------------

-- ============================================================================
-- forms.get_proposal_evaluation_audit_history:
--   1) Vendor invitation timeline from rfpVendorInvitationsHistory
--      (invited → viewed → responded, or invited → declined)
--   2) proposalEvaluationApprovalHistory only when vendor responded
--      (skipped when invitation was declined)
--   + Department from workflow.submissionApprovals by rfpSubmissionId
--   + invitationAt / viewedAt / respondedAt
--   + levelOrder as "Level N"
--   + statusOverride (selected → awarded)
-- ============================================================================

DROP FUNCTION IF EXISTS forms.get_proposal_evaluation_audit_history(uuid);

DROP FUNCTION IF EXISTS forms.get_proposal_evaluation_audit_history(uuid, uuid);

CREATE OR REPLACE FUNCTION forms.get_proposal_evaluation_audit_history(
    p_rfp_submission_id uuid,
    p_vendor_id uuid
)
RETURNS TABLE
(
    "sourceId" uuid,
    "evaluationNumber" character varying,
    "rfpSubmissionId" uuid,
    "proposalSubmissionId" uuid,
    "submissionApprovalId" uuid,
    status character varying,
    "statusOverride" character varying,
    "userName" character varying,
    "updatedAt" timestamp with time zone,
    "historyAt" timestamp with time zone,
    "Vendor" character varying,
    "Department" character varying,
    "invitationAt" timestamp with time zone,
    "viewedAt" timestamp with time zone,
    "respondedAt" timestamp with time zone,
    "submittedAt" timestamp with time zone,
    "completedAt" timestamp with time zone,
    "evaluationDate" timestamp with time zone,
    "levelOrder" character varying
)
LANGUAGE sql
STABLE
AS $function$

    WITH invitation_raw AS
    (
        SELECT
            a."sourceId",
            a."rfpSubmissionId",
            ps.id AS "proposalSubmissionId",
            a.status::varchar AS status,
            a."userName",
            a."updatedAt",
            a."historyAt",
            o."organisationName" AS "Vendor",
            dept.name AS "Department",
            a."invitationAt",
            a."viewedAt",
            a."respondedAt"
        FROM forms."rfpVendorInvitationsHistory" a
        LEFT JOIN master.organisations o
            ON o.id = a."vendorId"
        LEFT JOIN forms."proposalSubmissions" ps
            ON ps."rfpSubmissionId" = a."rfpSubmissionId"
           AND ps."vendorId" = a."vendorId"
           AND ps."isActive" IS TRUE
        LEFT JOIN LATERAL
        (
            SELECT d.name
            FROM workflow."submissionApprovals" sa
            LEFT JOIN "userAccess".departments d
                ON d.id = sa."departmentId"
            WHERE sa."rfpSubmissionId" = a."rfpSubmissionId"
              AND sa."departmentId" IS NOT NULL
            ORDER BY sa."levelOrder"
            LIMIT 1
        ) dept ON TRUE
        WHERE a."rfpSubmissionId" = p_rfp_submission_id
          AND a."vendorId" = p_vendor_id
          AND a.status IN ('invited', 'viewed', 'responded', 'declined')
    ),
    invitation_deduped AS
    (
        SELECT
            r.*,
            LAG(r.status) OVER
            (
                PARTITION BY r."sourceId"
                ORDER BY r."historyAt", r."updatedAt"
            ) AS prev_status,
            LAG(r."userName") OVER
            (
                PARTITION BY r."sourceId"
                ORDER BY r."historyAt", r."updatedAt"
            ) AS prev_user_name
        FROM invitation_raw r
    ),
    invitation_history AS
    (
        SELECT
            d."sourceId",
            NULL::varchar AS "evaluationNumber",
            d."rfpSubmissionId",
            d."proposalSubmissionId",
            NULL::uuid AS "submissionApprovalId",
            d.status,
            d.status AS "statusOverride",
            d."userName",
            d."updatedAt",
            d."historyAt",
            d."Vendor",
            d."Department",
            d."invitationAt",
            d."viewedAt",
            d."respondedAt",
            NULL::timestamptz AS "submittedAt",
            NULL::timestamptz AS "completedAt",
            NULL::timestamptz AS "evaluationDate",
            NULL::varchar AS "levelOrder"
        FROM invitation_deduped d
        WHERE NOT
        (
            d.status IS NOT DISTINCT FROM d.prev_status
            AND d."userName" IS NOT DISTINCT FROM d.prev_user_name
        )
    ),
    invitation_flags AS
    (
        SELECT
            EXISTS
            (
                SELECT 1
                FROM invitation_history ih
                WHERE ih.status = 'responded'
            ) AS has_responded,
            EXISTS
            (
                SELECT 1
                FROM invitation_history ih
                WHERE ih.status = 'declined'
            ) AS has_declined
    ),
    evaluation_raw AS
    (
        SELECT
            h."sourceId",
            h."evaluationNumber",
            h."rfpSubmissionId",
            h."proposalSubmissionId",
            h."submissionApprovalId",
            h.status::varchar AS status,
            CASE
                WHEN h.status::varchar = 'selected' THEN 'awarded'
                ELSE h.status::varchar
            END AS "statusOverride",
            h."userName",
            h."updatedAt",
            h."historyAt",
            o."organisationName" AS "Vendor",
            dept.name AS "Department",
            h."submittedAt",
            h."completedAt",
            h."evaluationDate",
            CASE
                WHEN sa."levelOrder" IS NOT NULL
                THEN ('Level ' || sa."levelOrder"::text)::varchar
                ELSE NULL::varchar
            END AS "levelOrder"
        FROM forms."proposalEvaluationApprovalHistory" h
        CROSS JOIN invitation_flags f
        LEFT JOIN master.organisations o
            ON o.id = h."vendorId"
        LEFT JOIN workflow."submissionApprovals" sa
            ON sa.id = h."submissionApprovalId"
        LEFT JOIN LATERAL
        (
            SELECT d.name
            FROM workflow."submissionApprovals" sa2
            LEFT JOIN "userAccess".departments d
                ON d.id = sa2."departmentId"
            WHERE sa2."rfpSubmissionId" = h."rfpSubmissionId"
              AND sa2."departmentId" IS NOT NULL
            ORDER BY sa2."levelOrder"
            LIMIT 1
        ) dept ON TRUE
        WHERE f.has_responded IS TRUE
          AND f.has_declined IS FALSE
          AND h."rfpSubmissionId" = p_rfp_submission_id
          AND h."vendorId" = p_vendor_id
          AND h.status NOT IN ('pending', 'upcoming')
    ),
    evaluation_deduped AS
    (
        SELECT
            e.*,
            LAG(e.status) OVER
            (
                PARTITION BY e."sourceId"
                ORDER BY e."historyAt", e."updatedAt"
            ) AS prev_status,
            LAG(e."userName") OVER
            (
                PARTITION BY e."sourceId"
                ORDER BY e."historyAt", e."updatedAt"
            ) AS prev_user_name
        FROM evaluation_raw e
    ),
    evaluation_history AS
    (
        SELECT
            d."sourceId",
            d."evaluationNumber",
            d."rfpSubmissionId",
            d."proposalSubmissionId",
            d."submissionApprovalId",
            d.status,
            d."statusOverride",
            d."userName",
            d."updatedAt",
            d."historyAt",
            d."Vendor",
            d."Department",
            NULL::timestamptz AS "invitationAt",
            NULL::timestamptz AS "viewedAt",
            NULL::timestamptz AS "respondedAt",
            d."submittedAt",
            d."completedAt",
            d."evaluationDate",
            d."levelOrder"
        FROM evaluation_deduped d
        WHERE NOT
        (
            d.status IS NOT DISTINCT FROM d.prev_status
            AND d."userName" IS NOT DISTINCT FROM d.prev_user_name
        )
    )

    SELECT *
    FROM invitation_history

    UNION ALL

    SELECT *
    FROM evaluation_history

    ORDER BY
        "historyAt",
        "levelOrder",
        "updatedAt";

$function$;

--add new column for the document tag
ALTER TABLE forms."proposalDocuments"
ADD COLUMN IF NOT EXISTS "documentTag" TEXT;

ALTER TABLE forms."rfpDocuments"
ADD COLUMN IF NOT EXISTS "documentTag" TEXT;

ALTER TABLE forms."rfpVendorQuestions"
ADD COLUMN IF NOT EXISTS "documentTag" TEXT;

--------------------------------------------------------------------------------
-- ORIGINAL: V137__document_categories_clarification_docs.sql  (Flyway V137)
--------------------------------------------------------------------------------

-- ============================================================================
-- Document categories lookup + multi-file clarification documents
-- Open RFP: rfpVendorQuestionDocuments
-- Need clarification: proposalClarificationDocuments
-- Drop unused documentTag (added in V136)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Drop unused documentTag (replaced by documentCategories)
-- ---------------------------------------------------------------------------
ALTER TABLE forms."proposalDocuments"
    DROP COLUMN IF EXISTS "documentTag";

ALTER TABLE forms."rfpDocuments"
    DROP COLUMN IF EXISTS "documentTag";

ALTER TABLE forms."rfpVendorQuestions"
    DROP COLUMN IF EXISTS "documentTag";

-- ---------------------------------------------------------------------------
-- Direction enum
-- ---------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = 'forms'
          AND t.typname = 'clarification_document_direction'
    ) THEN
        CREATE TYPE forms.clarification_document_direction AS ENUM (
            'vendor_to_requestor',
            'requestor_to_vendor',
            'evaluator_to_vendor',
            'vendor_to_evaluator'
        );
    END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- documentCategories lookup
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS forms."documentCategories"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    code VARCHAR(100) NOT NULL,
    name VARCHAR(255) NOT NULL,
    "sortOrder" INT NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,

    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT "documentCategories_pkey" PRIMARY KEY (id),
    CONSTRAINT "documentCategories_code_key" UNIQUE (code),

    CONSTRAINT "fk_document_categories_created_by"
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_document_categories_updated_by"
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_document_categories_active
    ON forms."documentCategories" ("isActive");

CREATE INDEX IF NOT EXISTS idx_document_categories_sort
    ON forms."documentCategories" ("sortOrder");

INSERT INTO forms."documentCategories" (code, name, "sortOrder")
VALUES
    ('general_rfp', 'General RFP', 1),
    ('scope_of_work', 'Scope of Work', 2),
    ('business_requirements', 'Business Requirements', 3),
    ('technical_requirements', 'Technical Requirements', 4),
    ('expected_deliverables', 'Expected Deliverables', 5),
    ('required_services', 'Required Services', 6),
    ('expected_outcomes', 'Expected Outcomes', 7),
    ('implementation_requirements', 'Implementation Requirements', 8),
    ('support_requirements', 'Support Requirements', 9),
    ('timeline_and_deadlines', 'Timeline & Deadlines', 10),
    ('budget_and_commercial', 'Budget & Commercial', 11),
    ('payment_terms', 'Payment Terms', 12),
    ('payment_schedule', 'Payment Schedule', 13),
    ('evaluation_criteria', 'Evaluation Criteria', 14),
    ('rfp_documents', 'RFP Documents', 15),
    ('terms_and_conditions', 'Terms & Conditions', 16),
    ('other', 'Other', 17)
ON CONFLICT (code) DO NOTHING;

DROP TRIGGER IF EXISTS "trg_documentCategories_audit"
ON forms."documentCategories";

CREATE TRIGGER "trg_documentCategories_audit"
AFTER DELETE OR UPDATE
ON forms."documentCategories"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();

-- ---------------------------------------------------------------------------
-- rfpVendorQuestionDocuments (open RFP clarifications, many files per question)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS forms."rfpVendorQuestionDocuments"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    "rfpVendorQuestionId" UUID NOT NULL,
    "fileId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    description TEXT,
    direction forms.clarification_document_direction NOT NULL,

    "uploadedBy" UUID NOT NULL,
    "uploadedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,

    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT "rfpVendorQuestionDocuments_pkey" PRIMARY KEY (id),

    CONSTRAINT "fk_rfp_vendor_question_documents_question"
        FOREIGN KEY ("rfpVendorQuestionId")
        REFERENCES forms."rfpVendorQuestions"(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    CONSTRAINT "fk_rfp_vendor_question_documents_file"
        FOREIGN KEY ("fileId")
        REFERENCES forms."fileAttachments"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_rfp_vendor_question_documents_category"
        FOREIGN KEY ("categoryId")
        REFERENCES forms."documentCategories"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_rfp_vendor_question_documents_uploaded_by"
        FOREIGN KEY ("uploadedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_rfp_vendor_question_documents_created_by"
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_rfp_vendor_question_documents_updated_by"
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_question_documents_question
    ON forms."rfpVendorQuestionDocuments" ("rfpVendorQuestionId");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_question_documents_file
    ON forms."rfpVendorQuestionDocuments" ("fileId");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_question_documents_category
    ON forms."rfpVendorQuestionDocuments" ("categoryId");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_question_documents_active
    ON forms."rfpVendorQuestionDocuments" ("isActive");

DROP TRIGGER IF EXISTS "trg_rfpVendorQuestionDocuments_audit"
ON forms."rfpVendorQuestionDocuments";

CREATE TRIGGER "trg_rfpVendorQuestionDocuments_audit"
AFTER DELETE OR UPDATE
ON forms."rfpVendorQuestionDocuments"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();

-- ---------------------------------------------------------------------------
-- proposalClarificationDocuments (need-clarification, many files per question)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS forms."proposalClarificationDocuments"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    "proposalClarificationId" UUID NOT NULL,
    "fileId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    description TEXT,
    direction forms.clarification_document_direction NOT NULL,

    "uploadedBy" UUID NOT NULL,
    "uploadedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,

    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT "proposalClarificationDocuments_pkey" PRIMARY KEY (id),

    CONSTRAINT "fk_proposal_clarification_documents_clarification"
        FOREIGN KEY ("proposalClarificationId")
        REFERENCES forms."proposalClarifications"(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_clarification_documents_file"
        FOREIGN KEY ("fileId")
        REFERENCES forms."fileAttachments"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_clarification_documents_category"
        FOREIGN KEY ("categoryId")
        REFERENCES forms."documentCategories"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_clarification_documents_uploaded_by"
        FOREIGN KEY ("uploadedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_clarification_documents_created_by"
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_clarification_documents_updated_by"
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_proposal_clarification_documents_clarification
    ON forms."proposalClarificationDocuments" ("proposalClarificationId");

CREATE INDEX IF NOT EXISTS idx_proposal_clarification_documents_file
    ON forms."proposalClarificationDocuments" ("fileId");

CREATE INDEX IF NOT EXISTS idx_proposal_clarification_documents_category
    ON forms."proposalClarificationDocuments" ("categoryId");

CREATE INDEX IF NOT EXISTS idx_proposal_clarification_documents_active
    ON forms."proposalClarificationDocuments" ("isActive");

DROP TRIGGER IF EXISTS "trg_proposalClarificationDocuments_audit"
ON forms."proposalClarificationDocuments";

CREATE TRIGGER "trg_proposalClarificationDocuments_audit"
AFTER DELETE OR UPDATE
ON forms."proposalClarificationDocuments"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();

-- ---------------------------------------------------------------------------
-- Backfill: open RFP legacy single attachment → rfpVendorQuestionDocuments
-- ---------------------------------------------------------------------------
INSERT INTO forms."rfpVendorQuestionDocuments" (
    "rfpVendorQuestionId",
    "fileId",
    "categoryId",
    description,
    direction,
    "uploadedBy",
    "uploadedAt",
    "isActive",
    "createdBy",
    "updatedBy",
    "createdAt",
    "updatedAt"
)
SELECT
    q.id,
    q."clarificationDocumentAttachmentId",
    c.id,
    NULL,
    'vendor_to_requestor'::forms.clarification_document_direction,
    COALESCE(q."createdBy", fa."createdBy"),
    COALESCE(fa."createdAt", q."createdAt", NOW()),
    TRUE,
    q."createdBy",
    q."updatedBy",
    COALESCE(q."createdAt", NOW()),
    COALESCE(q."updatedAt", NOW())
FROM forms."rfpVendorQuestions" q
JOIN forms."fileAttachments" fa
    ON fa.id = q."clarificationDocumentAttachmentId"
CROSS JOIN forms."documentCategories" c
WHERE q."clarificationDocumentAttachmentId" IS NOT NULL
  AND c.code = 'other'
  AND COALESCE(q."createdBy", fa."createdBy") IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM forms."rfpVendorQuestionDocuments" d
      WHERE d."rfpVendorQuestionId" = q.id
        AND d."fileId" = q."clarificationDocumentAttachmentId"
  );

-- ---------------------------------------------------------------------------
-- Backfill: need-clarification legacy documentAttachmentId
-- ---------------------------------------------------------------------------
INSERT INTO forms."proposalClarificationDocuments" (
    "proposalClarificationId",
    "fileId",
    "categoryId",
    description,
    direction,
    "uploadedBy",
    "uploadedAt",
    "isActive",
    "createdBy",
    "updatedBy",
    "createdAt",
    "updatedAt"
)
SELECT
    pc.id,
    pc."documentAttachmentId",
    c.id,
    NULL,
    'evaluator_to_vendor'::forms.clarification_document_direction,
    COALESCE(pc."createdBy", pc."requestedBy", fa."createdBy"),
    COALESCE(fa."createdAt", pc."requestedAt", NOW()),
    TRUE,
    pc."createdBy",
    pc."updatedBy",
    COALESCE(pc."createdAt", NOW()),
    COALESCE(pc."updatedAt", NOW())
FROM forms."proposalClarifications" pc
JOIN forms."fileAttachments" fa
    ON fa.id = pc."documentAttachmentId"
CROSS JOIN forms."documentCategories" c
WHERE pc."documentAttachmentId" IS NOT NULL
  AND c.code = 'other'
  AND COALESCE(pc."createdBy", pc."requestedBy", fa."createdBy") IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM forms."proposalClarificationDocuments" d
      WHERE d."proposalClarificationId" = pc.id
        AND d."fileId" = pc."documentAttachmentId"
  );

-- ---------------------------------------------------------------------------
-- Backfill: interim proposalDocuments rows that still have clarification FK
-- (from earlier V137 that wrote through proposalDocuments)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'forms'
          AND table_name = 'proposalDocuments'
          AND column_name = 'proposalClarificationId'
    ) THEN
        INSERT INTO forms."proposalClarificationDocuments" (
            "proposalClarificationId",
            "fileId",
            "categoryId",
            description,
            direction,
            "uploadedBy",
            "uploadedAt",
            "isActive",
            "createdBy",
            "updatedBy",
            "createdAt",
            "updatedAt"
        )
        SELECT
            pd."proposalClarificationId",
            pd."fileId",
            COALESCE(pd."categoryId", c.id),
            pd.description,
            COALESCE(
                pd.direction,
                'evaluator_to_vendor'::forms.clarification_document_direction
            ),
            pd."uploadedBy",
            COALESCE(pd."uploadedAt", NOW()),
            COALESCE(pd."isActive", TRUE),
            pd."createdBy",
            pd."updatedBy",
            COALESCE(pd."createdAt", NOW()),
            COALESCE(pd."updatedAt", NOW())
        FROM forms."proposalDocuments" pd
        CROSS JOIN forms."documentCategories" c
        WHERE pd."proposalClarificationId" IS NOT NULL
          AND c.code = 'other'
          AND NOT EXISTS (
              SELECT 1
              FROM forms."proposalClarificationDocuments" d
              WHERE d."proposalClarificationId" = pd."proposalClarificationId"
                AND d."fileId" = pd."fileId"
          );
    END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- Backfill: orphaned clarification fileAttachments (resubmit wipe survivors)
-- ---------------------------------------------------------------------------
INSERT INTO forms."proposalClarificationDocuments" (
    "proposalClarificationId",
    "fileId",
    "categoryId",
    description,
    direction,
    "uploadedBy",
    "uploadedAt",
    "isActive",
    "createdBy",
    "updatedBy",
    "createdAt",
    "updatedAt"
)
SELECT
    pc.id,
    fa.id,
    c.id,
    NULL,
    CASE
        WHEN pc."respondedAt" IS NOT NULL
             AND fa."createdAt" > (pc."requestedAt" + (pc."respondedAt" - pc."requestedAt") / 2)
            THEN 'vendor_to_evaluator'::forms.clarification_document_direction
        ELSE 'evaluator_to_vendor'::forms.clarification_document_direction
    END,
    COALESCE(fa."createdBy", pc."createdBy", pc."requestedBy"),
    COALESCE(fa."createdAt", pc."requestedAt", NOW()),
    COALESCE(fa."isActive", TRUE),
    fa."createdBy",
    fa."updatedBy",
    COALESCE(fa."createdAt", NOW()),
    COALESCE(fa."updatedAt", NOW())
FROM forms."fileAttachments" fa
JOIN forms."proposalClarifications" pc
    ON pc.id = fa."sourceId"
CROSS JOIN forms."documentCategories" c
WHERE fa."sourceType" = 'rfp_clarification'
  AND fa.kind = 'clarification_document'
  AND c.code = 'other'
  AND COALESCE(fa."createdBy", pc."createdBy", pc."requestedBy") IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM forms."proposalClarificationDocuments" d
      WHERE d."proposalClarificationId" = pc.id
        AND d."fileId" = fa.id
  );

-- ---------------------------------------------------------------------------
-- Revert interim proposalDocuments clarification columns (if prior V137 applied)
-- ---------------------------------------------------------------------------
ALTER TABLE forms."proposalDocuments"
    DROP CONSTRAINT IF EXISTS "fk_proposal_documents_clarification";

ALTER TABLE forms."proposalDocuments"
    DROP CONSTRAINT IF EXISTS "fk_proposal_documents_category";

DROP INDEX IF EXISTS forms.idx_proposal_documents_clarification;
DROP INDEX IF EXISTS forms.idx_proposal_documents_category;

-- Delete interim clarification rows that lived on proposalDocuments before drop
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'forms'
          AND table_name = 'proposalDocuments'
          AND column_name = 'proposalClarificationId'
    ) THEN
        DELETE FROM forms."proposalDocuments"
        WHERE "proposalClarificationId" IS NOT NULL;
    END IF;
END
$$;

ALTER TABLE forms."proposalDocuments"
    DROP COLUMN IF EXISTS "proposalClarificationId";

ALTER TABLE forms."proposalDocuments"
    DROP COLUMN IF EXISTS direction;

ALTER TABLE forms."proposalDocuments"
    DROP COLUMN IF EXISTS description;

ALTER TABLE forms."proposalDocuments"
    DROP COLUMN IF EXISTS "categoryId";

-- ---------------------------------------------------------------------------
-- Drop legacy proposalClarifications.documentAttachmentId
-- ---------------------------------------------------------------------------
ALTER TABLE forms."proposalClarifications"
    DROP CONSTRAINT IF EXISTS "fk_proposal_clarifications_document";

DROP INDEX IF EXISTS forms.idx_proposal_clarifications_document;

ALTER TABLE forms."proposalClarifications"
    DROP COLUMN IF EXISTS "documentAttachmentId";

--------------------------------------------------------------------------------
-- ORIGINAL: V138__rfp_pending_list_fix.sql  (Flyway V138)
--------------------------------------------------------------------------------

-- ============================================================================
-- Fix: RFP Delegate Approver - Role Only
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_rfp_pendingrequest(
    VARCHAR,
    UUID,
    INT,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INT,
    INT
);


CREATE OR REPLACE FUNCTION reports.get_rfp_pendingrequest(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value NUMERIC DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports.pendingrfpview
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports.pendingrfpview s
WHERE
(
    EXISTS
    (
        SELECT 1
        FROM "userAccess"."userMappings" um
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        INNER JOIN "userAccess".roles r
            ON r.id = um."roleId"
        WHERE lower(up.email) = lower(p_email)
          AND lower(r.name) = 'admin'
          AND um."isActive" = TRUE
    )

    OR

    s."rfpSubmissionId" IN
    (
        -----------------------------------------------------------------------
        -- RFP Direct Approver
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND lower(up.email) = lower(p_email)

        UNION

        -----------------------------------------------------------------------
        -- RFP Delegate Approver - Direct
        -- Owner = sa.userId; delegate acts via delegateUserMapping.
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = sa."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND sa."userId" IS NOT NULL
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )

        UNION

        -----------------------------------------------------------------------
        -- RFP Reporting Manager
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" req
            ON req.id = sa."createdBy"
        LEFT JOIN "userAccess"."userProfiles" pm
            ON pm.id = req."primaryManagerId"
        LEFT JOIN "userAccess"."userProfiles" sm
            ON sm.id = req."secondaryManagerId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND sa."isReportingManager" = TRUE
          AND (
                lower(pm.email) = lower(p_email)
             OR lower(sm.email) = lower(p_email)
              )

        UNION

        -----------------------------------------------------------------------
        -- RFP Delegate Approver - Reporting Manager
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userProfiles" req
            ON req.id = sa."createdBy"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" IN (req."primaryManagerId", req."secondaryManagerId")
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND sa."isReportingManager" = TRUE
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )

        UNION

        -----------------------------------------------------------------------
        -- RFP Role Only (everyone / majority)
        -- Hide if this user already approved in subset.
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND sa."isReportingManager" = FALSE
          AND sa."departmentId" IS NULL
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."rfpSubmissionId" = sa."rfpSubmissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" = 'approved'
          )

        UNION

        -----------------------------------------------------------------------
        -- RFP Department + Role Approval (everyone / majority)
        -- Hide if this user already approved in subset.
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."rfpSubmissionId" = sa."rfpSubmissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" = 'approved'
          )

        UNION

        -----------------------------------------------------------------------
        -- RFP Delegate Approver - Role Only
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = um."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND sa."isReportingManager" = FALSE
          AND sa."departmentId" IS NULL
          AND sa."roleId" IS NOT NULL
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )
           AND NOT EXISTS
          (
              SELECT 1
              FROM "userAccess"."userMappings" owner_um
              INNER JOIN "userAccess".roles owner_r
                  ON owner_r.id = owner_um."roleId"
              WHERE owner_um."userId" = dum."userId"
                AND owner_um."isActive" = TRUE
                AND lower(owner_r.name) = 'admin'
          )
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."rfpSubmissionId" = sa."rfpSubmissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = um."userId"
                AND sas."approvalStatus" = 'approved'
          )

        UNION

        -----------------------------------------------------------------------
        -- RFP Delegate Approver - Department + Role
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = um."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND sa."roleId" IS NOT NULL
          AND sa."departmentId" IS NOT NULL
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."rfpSubmissionId" = sa."rfpSubmissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = um."userId"
                AND sas."approvalStatus" = 'approved'
          )
    )
)

AND
(
    (
        p_form_template_id IS NOT NULL
        AND s."formTemplateId" = p_form_template_id
        AND
        (
            p_form_template_version IS NULL
            OR s."formTemplateVersion" = p_form_template_version
        )
    )
    OR p_form_template_id IS NULL
)

AND
(
    p_contract_start_date IS NULL
    OR
    (
        p_contract_end_date IS NULL
        AND s."rfpStartDate" = p_contract_start_date
    )
    OR
    (
        p_contract_end_date IS NOT NULL
        AND s."rfpStartDate" >= p_contract_start_date
        AND s."rfpEndDate" <= p_contract_end_date
    )
)

AND
(
    p_budget_currency IS NULL
    OR lower(trim(s."budgetCurrency")) = lower(trim(p_budget_currency))
)

AND
(
    p_budget_value IS NULL
    OR s."budgetValue" = p_budget_value
)

AND
(
    p_department_name IS NULL
    OR trim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || trim(p_department_name) || '%'
    OR lower(trim(s."departmentCode")) = lower(trim(p_department_name))
)

ORDER BY
    s."rfpSubmittedAt" DESC,
    s."rfpSubmissionId"

LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;

-- DROP FUNCTION forms.get_rfp_submission_activity_history(uuid);

CREATE OR REPLACE FUNCTION forms.get_rfp_submission_activity_history(p_submission_id uuid)
 RETURNS TABLE(submissionid uuid, status character varying, "userName" character varying, "userEmail" character varying, activity_on timestamp with time zone, "Department" character varying, "Role" character varying, "SortOrder" integer)
 LANGUAGE sql
 STABLE
AS $function$

    -- rfp Submission History
  SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        1 AS "SortOrder"
    FROM forms.get_rfp_submission_audit_history(p_submission_id)
    WHERE status NOT IN (
        'awarded',
        'rejected',
        'cancelled',
        'vendor initiated',
        'vendor proposals submitted',
        'under evaluation',
        'published',
        'no proposals received',
        'referback',
        'reinitiated'
    )

    UNION ALL

    -- rfp Approval History (publish workflow)
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        2 AS "SortOrder"
    FROM workflow.get_rfp_submission_approval_history(p_submission_id)
    WHERE status IS NOT NULL
      AND "isProposalEvaluation" IS FALSE

    UNION ALL

    -- Submission History
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        3 AS "SortOrder"
    FROM forms.get_rfp_submission_audit_history(p_submission_id)
    WHERE status NOT IN (
        'initiated',
        'awarded',
        'rejected',
        'cancelled',
        'under evaluation'
    )

    UNION ALL

    -- submission Approval History (proposal evaluation)
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        4 AS "SortOrder"
    FROM workflow.get_rfp_submission_approval_history(p_submission_id)
    WHERE status IS NOT NULL
      AND "isProposalEvaluation" IS TRUE

    UNION ALL

    -- Submission Completed / Executed
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        5 AS "SortOrder"
    FROM forms.get_rfp_submission_audit_history(p_submission_id)
    WHERE status IN (
        'awarded',
        'rejected',
        'cancelled'
    )

    ORDER BY
        activity_on ASC,
        "SortOrder" ASC;

$function$
;

--------------------------------------------------------------------------------
-- ORIGINAL: V139__rfp_manual_invite_reminder_templates.sql  (Flyway V139)
--------------------------------------------------------------------------------

-- ==========================================================
-- RFP manual vendor-invite reminder templates
-- (rfp_manual_invite_reminder, rfp_manual_invite_deadline_passed)
-- ==========================================================

INSERT INTO notifications."notificationTemplateTypes"
(
    name,
    code,
    description,
    "notificationParams",
    "isActive"
)
VALUES
(
    'RFP Manual Invite Reminder',
    'rfp_manual_invite_reminder',
    'Sent to the requestor when an RFP is published after the submission start date and vendor invitations are still pending, while the submission deadline is still open.',
    '"{{user_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{submission_start_date}}", "{{submission_deadline}}", "{{published_date}}", "{{action_link}}"',
    TRUE
),
(
    'RFP Manual Invite Deadline Passed',
    'rfp_manual_invite_deadline_passed',
    'Sent to the requestor when an RFP is published after the submission start date, vendor invitations are still pending, and the submission deadline has already passed. Requestor should extend the deadline and invite vendors.',
    '"{{user_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{submission_start_date}}", "{{submission_deadline}}", "{{published_date}}", "{{action_link}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{user_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{submission_start_date}}", "{{submission_deadline}}", "{{published_date}}", "{{action_link}}"'
WHERE code IN ('rfp_manual_invite_reminder', 'rfp_manual_invite_deadline_passed');

INSERT INTO notifications."notificationTemplates"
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
        'rfp_manual_invite_reminder',
        'RFP Manual Invite Reminder Default Template',
        'Action required: Send vendor invitations - {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your RFP workflow is complete and the RFP is published, but vendor invitations were not sent automatically because the submission start date has already passed.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">RFP: {{rfp_name}}</span></div><div><span style="font-size: 14px;">RFP Number: {{rfp_number}}</span></div><div><span style="font-size: 14px;">Published Date: {{published_date}}</span></div><div><span style="font-size: 14px;">Submission Start Date: {{submission_start_date}}</span></div><div><span style="font-size: 14px;">Submission Deadline: {{submission_deadline}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please open the RFP from My Request and click Vendor Invitation to notify vendors. You can continue with the current deadline or extend it if needed.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'rfp_manual_invite_deadline_passed',
        'RFP Manual Invite Deadline Passed Default Template',
        'Action required: Extend deadline and invite vendors - {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your RFP workflow is complete and the RFP is published, but vendor invitations are still pending and the submission deadline has already passed.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">RFP: {{rfp_name}}</span></div><div><span style="font-size: 14px;">RFP Number: {{rfp_number}}</span></div><div><span style="font-size: 14px;">Published Date: {{published_date}}</span></div><div><span style="font-size: 14px;">Submission Start Date: {{submission_start_date}}</span></div><div><span style="font-size: 14px;">Submission Deadline: {{submission_deadline}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please open the RFP from My Request, extend the submission deadline, and send vendor invitations so vendors can submit proposals.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    )
) AS s(code, name, subject, message)
INNER JOIN notifications."notificationTemplateTypes" t
    ON t.code = s.code
WHERE NOT EXISTS (
    SELECT 1
    FROM notifications."notificationTemplates" nt
    WHERE nt."templateTypeId" = t.id
      AND nt."isDefault" = TRUE
);

--------------------------------------------------------------------------------
-- ORIGINAL: V140__vendor_evaluation_window_closed_template.sql  (Flyway V140)
--------------------------------------------------------------------------------

-- ==========================================================
-- Vendor notice when requestor starts evaluation early
-- (vendor_evaluation_window_closed)
-- ==========================================================

INSERT INTO notifications."notificationTemplateTypes"
(
    name,
    code,
    description,
    "notificationParams",
    "isActive"
)
VALUES
(
    'Vendor Evaluation Window Closed',
    'vendor_evaluation_window_closed',
    'Sent to vendors whose invitation is still invited or viewed when the RFP requestor manually starts proposal evaluation before those vendors submit. Informs them the submission window is closed and to contact the RFP requestor.',
    '"{{recipient_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{requestor_name}}", "{{action_link}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

UPDATE notifications."notificationTemplateTypes"
SET
    description = 'Sent to vendors whose invitation is still invited or viewed when the RFP requestor manually starts proposal evaluation before those vendors submit. Informs them the submission window is closed and to contact the RFP requestor.',
    "notificationParams" = '"{{recipient_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{requestor_name}}", "{{action_link}}"'
WHERE code = 'vendor_evaluation_window_closed';

INSERT INTO notifications."notificationTemplates"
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
        'vendor_evaluation_window_closed',
        'Vendor Evaluation Window Closed Default Template',
        'Proposal submission closed for {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{recipient_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Proposal evaluation has started for RFP {{rfp_name}} ({{rfp_number}}).</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">The submission window is now closed. You can no longer submit a proposal or take further action on this invitation.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">If you have questions, please contact the RFP requestor ({{requestor_name}}).</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    )
) AS s(code, name, subject, message)
INNER JOIN notifications."notificationTemplateTypes" t
    ON t.code = s.code
WHERE NOT EXISTS (
    SELECT 1
    FROM notifications."notificationTemplates" nt
    WHERE nt."templateTypeId" = t.id
      AND nt."isDefault" = TRUE
);

--------------------------------------------------------------------------------
-- ORIGINAL: V141__rfp_pending_status_fix.sql  (Flyway V141)
--------------------------------------------------------------------------------

-- ============================================================================
-- RFP pending list: rfpSubmissionId only
-- ============================================================================

CREATE OR REPLACE VIEW reports.pendingrfpview AS
SELECT
    s."rfpSubmissionId",
    s."rfpNumber",
    s."formTemplateId",
    s."formTemplateTitle",
    s."formTemplateCode",
    s."formTemplateVersion",
    s."formTypeId",
    s."formTypeName",
    s."formTypeCode",
    s."rfpStatus",
    s."departmentId",
    s."departmentName",
    s."departmentCode",
    s."rfpSubmittedBy",
    s."rfpSubmittedByEmail",
    s."rfpSubmittedAt",
    s."rfpStartDate",
    s."rfpEndDate",
    s."budgetCurrency",
    s."budgetValue",
    s."fieldCount",
    s."formTemplateFieldCount",
    s."formFields",
    s."roleName",
    s."invitedVendorCount",
    sa."approvalStatus",
    sa."roleId",
    'rfp'::varchar AS "recordType"
FROM reports.myrfprequestssummaryview s
INNER JOIN workflow."submissionApprovals" sa
    ON sa."rfpSubmissionId" = s."rfpSubmissionId"
WHERE sa."rfpSubmissionId" IS NOT NULL
  AND sa."approvalStatus" = 'pending'
  AND s."rfpStatus" in ('pending approval','under evaluation');

--drop function
DROP FUNCTION IF EXISTS reports.get_rfp_pendingrequest(
    VARCHAR,
    UUID,
    INT,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INT,
    INT
);


CREATE OR REPLACE FUNCTION reports.get_rfp_pendingrequest(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value NUMERIC DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports.pendingrfpview
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports.pendingrfpview s
WHERE
(
    EXISTS
    (
        SELECT 1
        FROM "userAccess"."userMappings" um
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        INNER JOIN "userAccess".roles r
            ON r.id = um."roleId"
        WHERE lower(up.email) = lower(p_email)
          AND lower(r.name) = 'admin'
          AND um."isActive" = TRUE
    )

    OR

    s."rfpSubmissionId" IN
    (
        -----------------------------------------------------------------------
        -- RFP Direct Approver
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND lower(up.email) = lower(p_email)

        UNION

        -----------------------------------------------------------------------
        -- RFP Delegate Approver - Direct
        -- Owner = sa.userId; delegate acts via delegateUserMapping.
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = sa."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND sa."userId" IS NOT NULL
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )

        UNION

        -----------------------------------------------------------------------
        -- RFP Reporting Manager
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" req
            ON req.id = sa."createdBy"
        LEFT JOIN "userAccess"."userProfiles" pm
            ON pm.id = req."primaryManagerId"
        LEFT JOIN "userAccess"."userProfiles" sm
            ON sm.id = req."secondaryManagerId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND sa."isReportingManager" = TRUE
          AND (
                lower(pm.email) = lower(p_email)
             OR lower(sm.email) = lower(p_email)
              )

        UNION

        -----------------------------------------------------------------------
        -- RFP Delegate Approver - Reporting Manager
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userProfiles" req
            ON req.id = sa."createdBy"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" IN (req."primaryManagerId", req."secondaryManagerId")
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND sa."isReportingManager" = TRUE
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )

        UNION

        -----------------------------------------------------------------------
        -- RFP Role Only (everyone / majority)
        -- Hide if this user already approved in subset.
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND sa."isReportingManager" = FALSE
          AND sa."departmentId" IS NULL
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."rfpSubmissionId" = sa."rfpSubmissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" = 'approved'
          )

        UNION

        -----------------------------------------------------------------------
        -- RFP Department + Role Approval (everyone / majority)
        -- Hide if this user already approved in subset.
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."rfpSubmissionId" = sa."rfpSubmissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" = 'approved'
          )

        UNION

        -----------------------------------------------------------------------
        -- RFP Delegate Approver - Role Only
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = um."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND sa."isReportingManager" = FALSE
          AND sa."departmentId" IS NULL
          AND sa."roleId" IS NOT NULL
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )    
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."rfpSubmissionId" = sa."rfpSubmissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = um."userId"
                AND sas."approvalStatus" = 'approved'
          )

        UNION

        -----------------------------------------------------------------------
        -- RFP Delegate Approver - Department + Role
        -----------------------------------------------------------------------
        SELECT sa."rfpSubmissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = um."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."rfpSubmissionId" IS NOT NULL
          AND sa."roleId" IS NOT NULL
          AND sa."departmentId" IS NOT NULL
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."rfpSubmissionId" = sa."rfpSubmissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = um."userId"
                AND sas."approvalStatus" = 'approved'
          )
    )
)

AND
(
    (
        p_form_template_id IS NOT NULL
        AND s."formTemplateId" = p_form_template_id
        AND
        (
            p_form_template_version IS NULL
            OR s."formTemplateVersion" = p_form_template_version
        )
    )
    OR p_form_template_id IS NULL
)

AND
(
    p_contract_start_date IS NULL
    OR
    (
        p_contract_end_date IS NULL
        AND s."rfpStartDate" = p_contract_start_date
    )
    OR
    (
        p_contract_end_date IS NOT NULL
        AND s."rfpStartDate" >= p_contract_start_date
        AND s."rfpEndDate" <= p_contract_end_date
    )
)

AND
(
    p_budget_currency IS NULL
    OR lower(trim(s."budgetCurrency")) = lower(trim(p_budget_currency))
)

AND
(
    p_budget_value IS NULL
    OR s."budgetValue" = p_budget_value
)

AND
(
    p_department_name IS NULL
    OR trim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || trim(p_department_name) || '%'
    OR lower(trim(s."departmentCode")) = lower(trim(p_department_name))
)

ORDER BY
    s."rfpSubmittedAt" DESC,
    s."rfpSubmissionId"

LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V142__Remove_unused_notification_template.sql  (Flyway V142)
--------------------------------------------------------------------------------

-- Remove unused notification template types
-- proposal_submitted  -> replaced by proposal_submission_closed
-- rfp_submitted       -> replaced by rfp_pending

DELETE FROM notifications."notificationTemplates" nt
USING notifications."notificationTemplateTypes" ntt
WHERE nt."templateTypeId" = ntt.id
  AND ntt.code IN (
    'proposal_submitted',
    'rfp_submitted'
  );

DELETE FROM notifications."notificationTemplateTypes"
WHERE code IN (
    'proposal_submitted',
    'rfp_submitted'
);

--update code for feature and module 

UPDATE "userAccess".modules
SET "featureId" = (
    SELECT id
    FROM "userAccess".features
    WHERE code = 'settings'
)
WHERE code = 'vendor_feedbacks';

UPDATE "userAccess".modules m
SET "order" = 7
WHERE m.code = 'vendor_feedbacks';

-- Mark Admin, Delegate User, Reporting Manager, and Vendor as system roles.
-- System roles are managed by the application and should not be displayed to users.

update "userAccess".roles
set "isSystemRole" = true 
where code in ('admin','delegate_user','reporting_manager','vendor');

--------------------------------------------------------------------------------
-- ORIGINAL: V143__rfp_invitation_evaluation_start_source.sql  (Flyway V143)
--------------------------------------------------------------------------------

-- Track whether vendor invite / proposal evaluation was started by requestor (manual)
-- or by cron/schedule (system). NULL = not started yet.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = 'forms'
          AND t.typname = 'rfp_start_source'
    ) THEN
        CREATE TYPE forms.rfp_start_source AS ENUM ('manual', 'system');
    END IF;
END $$;

ALTER TABLE forms."rfpSubmissions"
    ADD COLUMN IF NOT EXISTS "vendorInvitationSent" forms.rfp_start_source,
    ADD COLUMN IF NOT EXISTS "proposalEvaluationStarted" forms.rfp_start_source;

COMMENT ON COLUMN forms."rfpSubmissions"."vendorInvitationSent"
    IS 'Who opened vendor invitations: manual (requestor API) or system (cron/schedule). NULL until started.';

COMMENT ON COLUMN forms."rfpSubmissions"."proposalEvaluationStarted"
    IS 'Who started proposal evaluation: manual (requestor API) or system (cron). NULL until started.';

ALTER TABLE forms."rfpSubmissionsHistory"
    ADD COLUMN IF NOT EXISTS "vendorInvitationSent" forms.rfp_start_source,
    ADD COLUMN IF NOT EXISTS "proposalEvaluationStarted" forms.rfp_start_source;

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
        "rfpStatus", "evaluationComments", "cancellationComments",
        "isEvaluationCriteriaEnabled",
        "rfpTemplateId", "proposalTemplateId", "evaluationTemplateId",
        "isActive", "isWorkflowApprovalMapped",
        "vendorInvitationSent", "proposalEvaluationStarted",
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
        NEW."rfpStatus", NEW."evaluationComments", NEW."cancellationComments",
        NEW."isEvaluationCriteriaEnabled",
        NEW."rfpTemplateId", NEW."proposalTemplateId", NEW."evaluationTemplateId",
        NEW."isActive", NEW."isWorkflowApprovalMapped",
        NEW."vendorInvitationSent", NEW."proposalEvaluationStarted",
        NEW."createdBy", NEW."updatedBy", NEW."createdAt", NEW."updatedAt",
        v_name, v_email
    );

    RETURN NEW;
END;
$function$;

--------------------------------------------------------------------------------
-- ORIGINAL: V144__clarification_question_category.sql  (Flyway V144)
--------------------------------------------------------------------------------

-- ============================================================================
-- Question-level category for clarifications (vendor questions + evaluator)
-- Documents keep categoryId; new files inherit the question category.
-- Backfill from first document, else documentCategories.code = 'other'.
-- ============================================================================

ALTER TABLE forms."rfpVendorQuestions"
    ADD COLUMN IF NOT EXISTS "categoryId" UUID;

ALTER TABLE forms."proposalClarifications"
    ADD COLUMN IF NOT EXISTS "categoryId" UUID;

UPDATE forms."rfpVendorQuestions" q
SET "categoryId" = COALESCE(
    (
        SELECT d."categoryId"
        FROM forms."rfpVendorQuestionDocuments" d
        WHERE d."rfpVendorQuestionId" = q.id
          AND d."isActive" = TRUE
        ORDER BY d."uploadedAt" ASC, d.id ASC
        LIMIT 1
    ),
    (SELECT c.id FROM forms."documentCategories" c WHERE c.code = 'other')
)
WHERE q."categoryId" IS NULL;

UPDATE forms."proposalClarifications" pc
SET "categoryId" = COALESCE(
    (
        SELECT d."categoryId"
        FROM forms."proposalClarificationDocuments" d
        WHERE d."proposalClarificationId" = pc.id
          AND d."isActive" = TRUE
        ORDER BY d."uploadedAt" ASC, d.id ASC
        LIMIT 1
    ),
    (SELECT c.id FROM forms."documentCategories" c WHERE c.code = 'other')
)
WHERE pc."categoryId" IS NULL;

ALTER TABLE forms."rfpVendorQuestions"
    ALTER COLUMN "categoryId" SET NOT NULL;

ALTER TABLE forms."proposalClarifications"
    ALTER COLUMN "categoryId" SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_vendor_questions_category'
    ) THEN
        ALTER TABLE forms."rfpVendorQuestions"
            ADD CONSTRAINT "fk_rfp_vendor_questions_category"
            FOREIGN KEY ("categoryId")
            REFERENCES forms."documentCategories"(id)
            ON DELETE RESTRICT
            ON UPDATE CASCADE;
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_proposal_clarifications_category'
    ) THEN
        ALTER TABLE forms."proposalClarifications"
            ADD CONSTRAINT "fk_proposal_clarifications_category"
            FOREIGN KEY ("categoryId")
            REFERENCES forms."documentCategories"(id)
            ON DELETE RESTRICT
            ON UPDATE CASCADE;
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_questions_category
    ON forms."rfpVendorQuestions" ("categoryId");

CREATE INDEX IF NOT EXISTS idx_proposal_clarifications_category
    ON forms."proposalClarifications" ("categoryId");

--------------------------------------------------------------------------------
-- ORIGINAL: V145__user_profiles_must_change_password.sql  (Flyway V145)
--------------------------------------------------------------------------------

-- ============================================================================
-- Vendor first-password change gate.
-- Default FALSE so existing vendors are not prompted; new vendor profiles
-- set this TRUE in application code.
-- ============================================================================

BEGIN;

ALTER TABLE "userAccess"."userProfiles"
    ADD COLUMN IF NOT EXISTS "mustChangePassword" BOOLEAN NOT NULL DEFAULT FALSE;

COMMIT;
