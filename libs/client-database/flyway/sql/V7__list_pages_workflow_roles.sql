-- V7__list_pages_workflow_roles.sql-- Theme: Approved/pending/team lists, role-based levels-- Original Flyway range: V36 through V42 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V36__approved_request.sql  (Flyway V36)
--------------------------------------------------------------------------------

CREATE OR REPLACE VIEW reports."approvedRequestsSubmissionSummaryView" AS
SELECT
    s.*,
    COALESCE(sa."approvalStatus", sah."approvalStatus") AS "approvalStatus",
    COALESCE(sa."roleId", sah."roleId") AS "roleId"
FROM reports."myRequestsSubmissionSummaryView" s
LEFT JOIN LATERAL (
    SELECT
        h."approvalStatus",
        h."roleId"
    FROM workflow."submissionApprovalsHistory" h
    WHERE h."submissionId" = s."submissionId"
      AND h."isFinalApprover" IS TRUE
      AND h."actionAt" IS NOT NULL
    ORDER BY h."actionAt" DESC, h.id DESC
    LIMIT 1
) sah ON TRUE
LEFT JOIN LATERAL (
    SELECT
        a."approvalStatus",
        a."roleId"
    FROM workflow."submissionApprovals" a
    WHERE a."submissionId" = s."submissionId"
      AND a."isActive" = TRUE
    ORDER BY a."isFinalApprover" DESC, a."actionAt" DESC NULLS LAST
    LIMIT 1
) sa ON TRUE;

CREATE OR REPLACE FUNCTION reports.get_approved_request_submissions_summary_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."approvedRequestsSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
    SELECT s.*
    FROM reports."approvedRequestsSubmissionSummaryView" s
    INNER JOIN forms."formTemplates" ft
        ON ft.id = s."formTemplateId"
    WHERE lower(s."formSubmittedByEmail") = lower(p_email)
      AND s."submissionStatus" = 'approved'
      AND EXISTS (
          SELECT 1
          FROM workflow."submissionApprovalsHistory" sah
          WHERE sah."submissionId" = s."submissionId"
            AND sah."approvalStatus" = 'approved'
            AND sah."isFinalApprover" IS TRUE
            AND sah."actionAt" IS NOT NULL
      )
      AND (
            (
                p_form_template_id IS NOT NULL
                AND s."formTemplateId" = p_form_template_id
                AND (
                    p_form_template_version IS NULL
                    OR s."formTemplateVersion" = p_form_template_version
                )
            )
            OR
            (
                p_form_template_id IS NULL
                AND ft.status = 'published'
            )
          )
      AND (
            p_contract_start_date IS NULL
            OR (
                p_contract_end_date IS NULL
                AND s."contractStartDate" = p_contract_start_date
            )
            OR (
                p_contract_end_date IS NOT NULL
                AND s."contractStartDate" >= p_contract_start_date
                AND s."contractEndDate" <= p_contract_end_date
            )
          )
      AND (
            p_budget_currency IS NULL
            OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
          )
      AND (
            p_budget_value IS NULL
            OR s."budgetValue" = p_budget_value
          )
      AND (
            p_organisation_name IS NULL
            OR btrim(p_organisation_name) = ''
            OR s."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
          )
      AND (
            p_department_name IS NULL
            OR btrim(p_department_name) = ''
            OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
            OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
          )
    ORDER BY s."formSubmittedAt" DESC, s."submissionId"
    LIMIT p_page_size
    OFFSET ((p_page_number - 1) * p_page_size);
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V37__pending_approval.sql  (Flyway V37)
--------------------------------------------------------------------------------

-- ============================================================================
-- Function : reports.get_pending_approval_submissions_by_email
-- Description : Returns pending approval submissions for a user with optional
--               filters and pagination.
-- ============================================================================

CREATE OR REPLACE FUNCTION reports.get_pending_approval_submissions_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."myRequestsSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports."myRequestsSubmissionSummaryView" s
WHERE s."submissionId" IN
(
    -- Direct approver
    SELECT sa."submissionId"
    FROM workflow."submissionApprovals" sa
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sa."userId"
    WHERE sa."approvalStatus" = 'pending'
      AND lower(up.email) = lower(p_email)

    UNION

    -- Delegate approver
    SELECT sa."submissionId"
    FROM workflow."submissionApprovals" sa
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sa."delegateUserId"
    WHERE sa."approvalStatus" = 'pending'
      AND lower(up.email) = lower(p_email)

    UNION

    -- Reporting manager
    SELECT sa."submissionId"
    FROM workflow."submissionApprovals" sa
    INNER JOIN "userAccess"."userProfiles" req
        ON req.id = sa."createdBy"
    LEFT JOIN "userAccess"."userProfiles" pm
        ON pm.id = req."primaryManagerId"
    LEFT JOIN "userAccess"."userProfiles" sm
        ON sm.id = req."secondaryManagerId"
    WHERE sa."approvalStatus" = 'pending'
      AND sa."isReportingManager" = TRUE
      AND (
            lower(pm.email) = lower(p_email)
         OR lower(sm.email) = lower(p_email)
      )

    UNION

    -- Department / Role approver
    SELECT sa."submissionId"
    FROM workflow."submissionApprovals" sa
    INNER JOIN "userAccess"."userMappings" um
        ON um."roleId" = sa."roleId"
       AND um."departmentId" = sa."departmentId"
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = um."userId"
    WHERE sa."approvalStatus" = 'pending'
      AND lower(up.email) = lower(p_email)
)
AND (
      (
        p_form_template_id IS NOT NULL
        AND s."formTemplateId" = p_form_template_id
        AND (
              p_form_template_version IS NULL
              OR s."formTemplateVersion" = p_form_template_version
        )
      )
      OR p_form_template_id IS NULL
)
AND (
      p_contract_start_date IS NULL
      OR (
            p_contract_end_date IS NULL
            AND s."contractStartDate" = p_contract_start_date
      )
      OR (
            p_contract_end_date IS NOT NULL
            AND s."contractStartDate" >= p_contract_start_date
            AND s."contractEndDate" <= p_contract_end_date
      )
)
AND (
      p_budget_currency IS NULL
      OR lower(trim(s."budgetCurrency")) = lower(trim(p_budget_currency))
)
AND (
      p_budget_value IS NULL
      OR s."budgetValue" = p_budget_value
)
AND (
      p_organisation_name IS NULL
      OR trim(p_organisation_name) = ''
      OR s."vendorName" ILIKE '%' || trim(p_organisation_name) || '%'
)
AND (
      p_department_name IS NULL
      OR trim(p_department_name) = ''
      OR s."departmentName" ILIKE '%' || trim(p_department_name) || '%'
      OR lower(trim(s."departmentCode")) = lower(trim(p_department_name))
)
ORDER BY s."formSubmittedAt" DESC,
         s."submissionId"
LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V38__esign_initiated.sql  (Flyway V38)
--------------------------------------------------------------------------------

CREATE OR REPLACE VIEW reports."esignInitiatedSubmissionSummaryView" AS
SELECT
    s.*,
    h.id AS "approvalHistoryId",
    h."sourceType" AS "approvalSourceType",
    h."sourceId" AS "approvalSourceId",
    h."approvalStatus",
    h."roleId",
    h."userId" AS "approvalUserId",
    h."userName" AS "approvalUserName",
    h."userEmail" AS "approvalUserEmail",
    h."esignEnabled"
FROM reports."myRequestsSubmissionSummaryView" s
INNER JOIN LATERAL (
    SELECT
        ah.id,
        ah."sourceType",
        ah."sourceId",
        ah."approvalStatus",
        ah."roleId",
        ah."userId",
        ah."userName",
        ah."userEmail",
        ah."esignEnabled",
        ah."historyAt"
    FROM workflow."submissionApprovalsHistory" ah
    WHERE ah."submissionId" = s."submissionId"
      AND ah."esignEnabled" IS TRUE
    ORDER BY ah."historyAt" DESC, ah.id DESC
    LIMIT 1
) h ON TRUE;

DROP INDEX IF EXISTS workflow.idx_submission_approvals_history_esign_initiated;

CREATE INDEX IF NOT EXISTS idx_submission_approvals_history_esign_enabled
ON workflow."submissionApprovalsHistory" ("submissionId", "historyAt" DESC)
WHERE "esignEnabled" IS TRUE;

CREATE OR REPLACE FUNCTION reports.get_esign_initiated_submissions_summary_by_email(
    p_email VARCHAR,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."esignInitiatedSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
    SELECT v.*
    FROM reports."esignInitiatedSubmissionSummaryView" v
    INNER JOIN forms."formTemplates" ft
        ON ft.id = v."formTemplateId"
    WHERE lower(v."formSubmittedByEmail") = lower(p_email)
      AND ft.status = 'published'
      AND (
            p_contract_start_date IS NULL
            OR (
                p_contract_end_date IS NULL
                AND v."contractStartDate" = p_contract_start_date
            )
            OR (
                p_contract_end_date IS NOT NULL
                AND v."contractStartDate" >= p_contract_start_date
                AND v."contractEndDate" <= p_contract_end_date
            )
          )
      AND (
            p_budget_currency IS NULL
            OR lower(btrim(v."budgetCurrency")) = lower(btrim(p_budget_currency))
          )
      AND (
            p_budget_value IS NULL
            OR v."budgetValue" = p_budget_value
          )
      AND (
            p_organisation_name IS NULL
            OR btrim(p_organisation_name) = ''
            OR v."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
          )
      AND (
            p_department_name IS NULL
            OR btrim(p_department_name) = ''
            OR v."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
            OR lower(btrim(v."departmentCode")) = lower(btrim(p_department_name))
          )
    ORDER BY v."formSubmittedAt" DESC, v."submissionId"
    LIMIT p_page_size
    OFFSET ((p_page_number - 1) * p_page_size);
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V39__team_request.sql  (Flyway V39)
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION reports.get_team_requests_by_email(p_email VARCHAR)
RETURNS SETOF reports."myRequestsView"
LANGUAGE sql
STABLE
AS $$
    SELECT v.*
    FROM reports."myRequestsView" v
    WHERE v."departmentId" IN (
        SELECT um."departmentId"
        FROM "userAccess"."userMappings" um
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE lower(up.email) = lower(p_email)
          AND um."isActive" = TRUE
          AND um."effectiveFrom" <= CURRENT_DATE
          AND (
                um."effectiveTo" IS NULL
                OR um."effectiveTo" >= CURRENT_DATE
              )
    );
$$;

CREATE OR REPLACE FUNCTION reports.get_team_request_submissions_summary_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."myRequestsSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
    SELECT s.*
    FROM reports."myRequestsSubmissionSummaryView" s
    INNER JOIN forms."formTemplates" ft
        ON ft.id = s."formTemplateId"
    WHERE s."departmentId" IN (
            SELECT um."departmentId"
            FROM "userAccess"."userMappings" um
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = um."userId"
            WHERE lower(up.email) = lower(p_email)
              AND um."isActive" = TRUE
              AND um."effectiveFrom" <= CURRENT_DATE
              AND (
                    um."effectiveTo" IS NULL
                    OR um."effectiveTo" >= CURRENT_DATE
                  )
        )
      AND (
            (
                p_form_template_id IS NOT NULL
                AND s."formTemplateId" = p_form_template_id
                AND (
                    p_form_template_version IS NULL
                    OR s."formTemplateVersion" = p_form_template_version
                )
            )
            OR
            (
                p_form_template_id IS NULL
                AND ft.status = 'published'
            )
          )
      AND (
            p_contract_start_date IS NULL
            OR (
                p_contract_end_date IS NULL
                AND s."contractStartDate" = p_contract_start_date
            )
            OR (
                p_contract_end_date IS NOT NULL
                AND s."contractStartDate" >= p_contract_start_date
                AND s."contractEndDate" <= p_contract_end_date
            )
          )
      AND (
            p_budget_currency IS NULL
            OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
          )
      AND (
            p_budget_value IS NULL
            OR s."budgetValue" = p_budget_value
          )
      AND (
            p_organisation_name IS NULL
            OR btrim(p_organisation_name) = ''
            OR s."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
          )
      AND (
            p_department_name IS NULL
            OR btrim(p_department_name) = ''
            OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
            OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
          )
    ORDER BY s."formSubmittedAt" DESC, s."submissionId"
    LIMIT p_page_size
    OFFSET ((p_page_number - 1) * p_page_size);
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V40__schema_update.sql  (Flyway V40)
--------------------------------------------------------------------------------

-- Allow generated MSA PDFs (kind = msa_generated) on form submission attachments.
ALTER TABLE forms."fileAttachments"
    DROP CONSTRAINT IF EXISTS chk_file_attachments_kind;

ALTER TABLE forms."fileAttachments"
    ADD CONSTRAINT chk_file_attachments_kind
        CHECK (kind IN (
            'msa',
            'msa_generated',
            'signed',
            'avatar',
            'field',
            'document'
        ));
-- Map final uploads onto owner rows (attachment id FKs).
-- Option A: form field files store primary attachment id on formSubmissionResponses.

-- formSubmissions: MSA / generated MSA / signed → fileAttachments
ALTER TABLE forms."formSubmissions"
    ADD COLUMN IF NOT EXISTS "msaAttachmentId" UUID,
    ADD COLUMN IF NOT EXISTS "msaGeneratedAttachmentId" UUID,
    ADD COLUMN IF NOT EXISTS "signedAttachmentId" UUID;

ALTER TABLE forms."formSubmissions"
    DROP CONSTRAINT IF EXISTS fk_form_submissions_msa_attachment;
ALTER TABLE forms."formSubmissions"
    ADD CONSTRAINT fk_form_submissions_msa_attachment
        FOREIGN KEY ("msaAttachmentId")
        REFERENCES forms."fileAttachments"(id)
        ON DELETE SET NULL;

ALTER TABLE forms."formSubmissions"
    DROP CONSTRAINT IF EXISTS fk_form_submissions_msa_generated_attachment;
ALTER TABLE forms."formSubmissions"
    ADD CONSTRAINT fk_form_submissions_msa_generated_attachment
        FOREIGN KEY ("msaGeneratedAttachmentId")
        REFERENCES forms."fileAttachments"(id)
        ON DELETE SET NULL;

ALTER TABLE forms."formSubmissions"
    DROP CONSTRAINT IF EXISTS fk_form_submissions_signed_attachment;
ALTER TABLE forms."formSubmissions"
    ADD CONSTRAINT fk_form_submissions_signed_attachment
        FOREIGN KEY ("signedAttachmentId")
        REFERENCES forms."fileAttachments"(id)
        ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_form_submissions_msa_attachment
    ON forms."formSubmissions" ("msaAttachmentId");
CREATE INDEX IF NOT EXISTS idx_form_submissions_msa_generated_attachment
    ON forms."formSubmissions" ("msaGeneratedAttachmentId");
CREATE INDEX IF NOT EXISTS idx_form_submissions_signed_attachment
    ON forms."formSubmissions" ("signedAttachmentId");

-- Drop denormalized S3 key/url columns (fresh DBs / wipe OK).
ALTER TABLE forms."formSubmissions"
    DROP COLUMN IF EXISTS "msadocumentUrl";
ALTER TABLE forms."formSubmissions"
    DROP COLUMN IF EXISTS "signedDocumentUrl";

-- userProfiles: avatar → fileAttachments
ALTER TABLE "userAccess"."userProfiles"
    ADD COLUMN IF NOT EXISTS "avatarAttachmentId" UUID;

ALTER TABLE "userAccess"."userProfiles"
    DROP CONSTRAINT IF EXISTS fk_user_profiles_avatar_attachment;
ALTER TABLE "userAccess"."userProfiles"
    ADD CONSTRAINT fk_user_profiles_avatar_attachment
        FOREIGN KEY ("avatarAttachmentId")
        REFERENCES forms."fileAttachments"(id)
        ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_user_profiles_avatar_attachment
    ON "userAccess"."userProfiles" ("avatarAttachmentId");

-- Option A: responses point at primary field attachment
ALTER TABLE forms."formSubmissionResponses"
    ADD COLUMN IF NOT EXISTS "valueAttachmentId" UUID;

ALTER TABLE forms."formSubmissionResponses"
    DROP CONSTRAINT IF EXISTS fk_form_submission_responses_value_attachment;
ALTER TABLE forms."formSubmissionResponses"
    ADD CONSTRAINT fk_form_submission_responses_value_attachment
        FOREIGN KEY ("valueAttachmentId")
        REFERENCES forms."fileAttachments"(id)
        ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_form_submission_responses_value_attachment
    ON forms."formSubmissionResponses" ("valueAttachmentId");
-- V41 dropped msadocumentUrl / signedDocumentUrl from formSubmissions, but the
-- history trigger still read NEW."msadocumentUrl" / NEW."signedDocumentUrl".

ALTER TABLE forms."formSubmissionsHistory"
    ADD COLUMN IF NOT EXISTS "msaAttachmentId" UUID,
    ADD COLUMN IF NOT EXISTS "msaGeneratedAttachmentId" UUID,
    ADD COLUMN IF NOT EXISTS "signedAttachmentId" UUID;

ALTER TABLE forms."formSubmissionResponsesHistory"
    ADD COLUMN IF NOT EXISTS "valueAttachmentId" UUID;

CREATE OR REPLACE FUNCTION forms.fn_form_submissions_history()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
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

    INSERT INTO forms."formSubmissionsHistory"
    (
        "sourceId", "actionType", "historyAt",
        "formTemplateId", "vendorId", status, "isActive", "departmentId",
        "msaDocumentGenerated", "msadocumentUrl", "signedDocumentUrl",
        "msaAttachmentId", "msaGeneratedAttachmentId", "signedAttachmentId",
        "counterPartySignRequired", "counterpartySignType",
        "primaryCounterPartyName", "primaryCounterPartyEmail",
        "secondaryCounterPartyName", "secondaryCounterPartyEmail",
        "counterpartySignInitiatedAt", "counterpartySignCompletedAt",
        "counterpartySignStatus", "envelopeId",
        "createdAt", "updatedAt", "createdBy", "updatedBy",
        "userName", "userEmail"
    )
    VALUES
    (
        NEW.id, TG_OP, NOW(),
        NEW."formTemplateId", NEW."vendorId", NEW.status, NEW."isActive", NEW."departmentId",
        NEW."msaDocumentGenerated", NULL, NULL,
        NEW."msaAttachmentId", NEW."msaGeneratedAttachmentId", NEW."signedAttachmentId",
        NEW."counterPartySignRequired", NEW."counterpartySignType",
        NEW."primaryCounterPartyName", NEW."primaryCounterPartyEmail",
        NEW."secondaryCounterPartyName", NEW."secondaryCounterPartyEmail",
        NEW."counterpartySignInitiatedAt", NEW."counterpartySignCompletedAt",
        NEW."counterpartySignStatus", NEW."envelopeId",
        NEW."createdAt", NEW."updatedAt", NEW."createdBy", NEW."updatedBy",
        v_name, v_email
    );

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION forms.fn_form_submission_responses_history()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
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

    INSERT INTO forms."formSubmissionResponsesHistory"
    (
        "sourceId", "actionType", "historyAt",
        "submissionId", "fieldId", "optionValueRef",
        "valueText", "valueNum", "valueBool", "valueDate", "valueTs",
        "dateFrom", "dateTo", "dialCode", "phoneNumber", "currencyCode",
        "valueAttachmentId",
        "createdAt", "updatedAt", "createdBy", "updatedBy",
        "userName", "userEmail"
    )
    VALUES
    (
        NEW.id, TG_OP, NOW(),
        NEW."submissionId", NEW."fieldId", NEW."optionValueRef",
        NEW."valueText", NEW."valueNum", NEW."valueBool", NEW."valueDate", NEW."valueTs",
        NEW."dateFrom", NEW."dateTo", NEW."dialCode", NEW."phoneNumber", NEW."currencyCode",
        NEW."valueAttachmentId",
        NEW."createdAt", NEW."updatedAt", NEW."createdBy", NEW."updatedBy",
        v_name, v_email
    );

    RETURN NEW;
END;
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V41__list_pages_query_fix.sql  (Flyway V41)
--------------------------------------------------------------------------------

-- ============================================================================
-- Drop Reports Functions and Views
-- Description:
--   Removes report functions and dependent reporting views.
-- ============================================================================

-- ============================================================================
-- Functions
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_my_request_submissions_summary_by_email(
    VARCHAR,
    UUID,
    INTEGER,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR
);

DROP FUNCTION IF EXISTS reports.get_pending_approval_submissions_by_email(
    VARCHAR,
    UUID,
    INTEGER,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INTEGER,
    INTEGER
);

DROP FUNCTION IF EXISTS reports.get_team_request_submissions_summary_by_email(
    VARCHAR,
    UUID,
    INTEGER,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INTEGER,
    INTEGER
);

DROP FUNCTION IF EXISTS reports.get_approved_request_submissions_summary_by_email(
    VARCHAR,
    UUID,
    INTEGER,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INTEGER,
    INTEGER
);

DROP FUNCTION IF EXISTS reports.get_esign_initiated_submissions_summary_by_email(
    VARCHAR,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INTEGER,
    INTEGER
);

DROP FUNCTION IF EXISTS reports.get_my_requests_by_email(VARCHAR);

DROP FUNCTION IF EXISTS reports.get_team_requests_by_email(VARCHAR);

-- ============================================================================
-- Views
-- ============================================================================

DROP VIEW IF EXISTS reports."approvedRequestsSubmissionSummaryView";

DROP VIEW IF EXISTS reports."esignInitiatedSubmissionSummaryView";

DROP VIEW IF EXISTS reports."myRequestsSubmissionSummaryView";

DROP VIEW IF EXISTS reports."myRequestsView";

-- ============================================================================
-- View: reports.myRequestsView
-- Description:
--   Returns request submission details along with form metadata,
--   field values, vendor, department, and latest workflow role.
-- ============================================================================
DROP VIEW IF EXISTS reports."myRequestsView";

CREATE VIEW reports."myRequestsView"
AS SELECT fs.id AS "submissionId",
    ft.id AS "formTemplateId",
    ft.title AS "formTemplateTitle",
    ft."formCode" AS "formTemplateCode",
    ft.version AS "formTemplateVersion",
    fty.id AS "formTypeId",
    fty.name AS "formTypeName",
    fty.code AS "formTypeCode",
    fs.status AS "submissionStatus",
    fs."vendorId",
    org."organisationName" AS "vendorName",
    org."organisationCode" AS "vendorCode",
    org.id AS "organisationId",
    org."organisationName",
    org."organisationCode",
    COALESCE(d.id, fs."departmentId", submitter_dept."departmentId") AS "departmentId",
    d.name AS "departmentName",
    d.code AS "departmentCode",
    fs."createdBy",
    TRIM(BOTH FROM concat(COALESCE(up."firstName", ''::character varying), ' ', COALESCE(up."lastName", ''::character varying))) AS "formSubmittedBy",
    up.email AS "formSubmittedByEmail",
    fs."createdAt" AS "formSubmittedAt",
    fs."updatedAt" AS "formUpdatedAt",
    fs."contractStartDate",
    fs."contractEndDate",
    fs."budgetCurrency",
    fs."budgetValue",
    ff.id AS "fieldId",
    COALESCE(NULLIF(ff.label, ''::text), NULLIF(ff."fieldKey", ''::text), ff.id::text) AS "fieldName",
    ff."fieldKey",
    ff.type AS "fieldType",
    ff."sortOrder" AS "fieldSortOrder",
        CASE
            WHEN ff.type = 'currency'::text AND fsr."valueNum" IS NOT NULL THEN concat(COALESCE(fsr."currencyCode", ff."currencyCode"::character varying, 'USD'::character varying), ' ', fsr."valueNum"::text)
            WHEN ff.type = 'phone'::text THEN NULLIF(TRIM(BOTH FROM concat(COALESCE(fsr."dialCode", ''::character varying), ' ', COALESCE(fsr."phoneNumber", ''::character varying))), ''::text)
            WHEN ff.type = 'daterange'::text THEN NULLIF(concat(COALESCE(fsr."dateFrom"::text, ''::text),
            CASE
                WHEN fsr."dateFrom" IS NOT NULL AND fsr."dateTo" IS NOT NULL THEN ' to '::text
                ELSE ''::text
            END, COALESCE(fsr."dateTo"::text, ''::text)), ''::text)
            WHEN ff.type = ANY (ARRAY['checkbox'::text, 'terms'::text, 'toggle'::text]) THEN
            CASE
                WHEN fsr."valueBool" IS TRUE THEN 'true'::text
                WHEN fsr."valueBool" IS FALSE THEN 'false'::text
                ELSE NULL::text
            END
            WHEN ff.type = ANY (ARRAY['number'::text, 'percentage'::text, 'formula'::text, 'total'::text]) THEN fsr."valueNum"::text
            WHEN ff.type = 'date'::text THEN fsr."valueDate"::text
            WHEN ff.type = ANY (ARRAY['timestamp'::text, 'datetime'::text]) THEN fsr."valueTs"::text
            WHEN ff.type = ANY (ARRAY['select'::text, 'radio'::text, 'dropdown'::text]) THEN COALESCE(opt."optionValue", fsr."valueText"::character varying)::text
            ELSE COALESCE(fsr."valueText", fsr."valueNum"::text,
            CASE
                WHEN fsr."valueBool" IS NOT NULL THEN fsr."valueBool"::text
                ELSE NULL::text
            END)
        END AS "fieldValue",
        r."roleName"
   FROM forms."formSubmissions" fs
     JOIN forms."formTemplates" ft ON ft.id = fs."formTemplateId"
     JOIN forms."formTypes" fty ON fty.id = ft."formTypeId"
     JOIN "userAccess"."userProfiles" up ON up.id = fs."createdBy"
     LEFT JOIN master.organisations org ON org.id = fs."vendorId"
     LEFT JOIN LATERAL ( SELECT um."departmentId"
           FROM "userAccess"."userMappings" um
          WHERE um."userId" = fs."createdBy" AND um."isActive" = true AND um."effectiveFrom" <= CURRENT_DATE AND (um."effectiveTo" IS NULL OR um."effectiveTo" >= CURRENT_DATE)
          ORDER BY um."effectiveFrom" DESC
         LIMIT 1) submitter_dept ON true
     LEFT JOIN "userAccess".departments d ON d.id = COALESCE(fs."departmentId", submitter_dept."departmentId")
     LEFT JOIN forms."formSubmissionResponses" fsr ON fsr."submissionId" = fs.id
     LEFT JOIN forms."formFields" ff ON ff.id = fsr."fieldId"
     LEFT JOIN forms."formFieldInputOptions" opt ON opt.id = fsr."optionValueRef"
     left join 
     (select a."submissionId",a."roleName" from 
(select sa.id,sa."submissionId",sa."approvalStatus",sa."roleId",sa."updatedAt",r.name as "roleName",
rank() over(partition by sa."submissionId" order by sa.id desc,sa."updatedAt" desc) rank_order
from workflow."submissionApprovals" sa 
join "userAccess".roles r on r.id=sa."roleId" 
where sa."approvalStatus" not in ('upcoming')) a where a.rank_order=1) r on r."submissionId"=fs.id
  WHERE up.email IS NOT NULL AND (ff.id IS NULL OR ff.type IS NULL OR (ff.type <> ALL (ARRAY['heading'::text, 'paragraph'::text, 'divider'::text, 'button'::text, 'banner'::text, 'spacer'::text])));


-- ============================================================================
-- View: reports.myRequestsSubmissionSummaryView
-- Description:
--   Summary view for My Requests including submission details,
--   contract details, budget details, and aggregated form fields.
-- ============================================================================

DROP VIEW IF EXISTS reports."myRequestsSubmissionSummaryView";

CREATE VIEW reports."myRequestsSubmissionSummaryView" AS
SELECT
    v."submissionId",
    v."formTemplateId",
    v."formTemplateTitle",
    v."formTemplateCode",
    v."formTemplateVersion",
    v."formTypeId",
    v."formTypeName",
    v."formTypeCode",
    v."submissionStatus",
    v."vendorId",
    v."vendorName",
    v."vendorCode",
    v."departmentId",
    v."departmentName",
    v."departmentCode",
    MAX(v."formSubmittedBy") AS "formSubmittedBy",
    MAX(v."formSubmittedByEmail") AS "formSubmittedByEmail",
    MAX(v."formSubmittedAt") AS "formSubmittedAt",
    MAX(fs."contractStartDate") AS "contractStartDate",
    MAX(fs."contractEndDate") AS "contractEndDate",
    MAX(fs."budgetCurrency") AS "budgetCurrency",
    MAX(fs."budgetValue") AS "budgetValue",
    COUNT(v."fieldId") AS "fieldCount",
    (
        SELECT COUNT(*)::INT
        FROM forms."formFields" ff
        WHERE ff."formTemplateId" = v."formTemplateId"
    ) AS "formTemplateFieldCount",
    COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'fieldName', v."fieldName",
                'fieldValue', v."fieldValue"
            )
            ORDER BY v."fieldSortOrder" NULLS LAST, v."fieldName"
        ) FILTER (WHERE v."fieldId" IS NOT NULL),
        '[]'::jsonb
    ) AS "formFields",
    v."roleName"
FROM reports."myRequestsView" v
INNER JOIN forms."formSubmissions" fs
    ON fs.id = v."submissionId"
GROUP BY
    v."submissionId",
    v."formTemplateId",
    v."formTemplateTitle",
    v."formTemplateCode",
    v."formTemplateVersion",
    v."formTypeId",
    v."formTypeName",
    v."formTypeCode",
    v."submissionStatus",
    v."vendorId",
    v."vendorName",
    v."vendorCode",
    v."departmentId",
    v."departmentName",
    v."departmentCode",
	v."roleName"; 


-- ============================================================================
-- View: reports.approvedRequestsSubmissionSummaryView
-- Description:
--   Summary view for approved requests with latest approval status
--   and role information.
-- ============================================================================

DROP VIEW IF EXISTS reports."approvedRequestsSubmissionSummaryView";

CREATE VIEW reports."approvedRequestsSubmissionSummaryView" AS
SELECT
    s.*,
    sh."approvalStatus",
    sh."roleId"
FROM reports."myRequestsSubmissionSummaryView" s
inner join workflow."submissionApprovalsHistory" sh on s."submissionId"=sh."submissionId"
where sh."approvalStatus"='approved';


-- ============================================================================
-- View: reports.esignInitiatedSubmissionSummaryView
-- Description:
--   Returns submissions with the latest eSign-enabled approval history.
-- ============================================================================

DROP VIEW IF EXISTS reports."esignInitiatedSubmissionSummaryView";

CREATE VIEW reports."esignInitiatedSubmissionSummaryView" AS
SELECT
    s.*,
    sh."approvalStatus",
    sh."roleId"
FROM reports."myRequestsSubmissionSummaryView" s
inner join workflow."submissionApprovalsHistory" sh on s."submissionId"=sh."submissionId"
where sh."approvalStatus"='esign-initiated';

-- ============================================================================
-- Index
-- ============================================================================

DROP INDEX IF EXISTS workflow.idx_submission_approvals_history_esign_initiated;

CREATE INDEX IF NOT EXISTS idx_submission_approvals_history_esign_enabled
ON workflow."submissionApprovalsHistory"
(
    "submissionId",
    "historyAt" DESC
)
WHERE "esignEnabled" IS TRUE;


-- ============================================================================
-- Function: reports.get_my_request_submissions_summary_by_email
-- Description:
--   Returns request submissions created by the specified user with
--   optional filters for form template, contract, budget, vendor
--   and department.
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_my_request_submissions_summary_by_email(
    VARCHAR,
    UUID,
    INTEGER,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR
);

CREATE OR REPLACE FUNCTION reports.get_my_request_submissions_summary_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL
)
RETURNS SETOF reports."myRequestsSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
    SELECT s.*
    FROM reports."myRequestsSubmissionSummaryView" s
    INNER JOIN forms."formTemplates" ft
        ON ft.id = s."formTemplateId"
    WHERE lower(s."formSubmittedByEmail") = lower(p_email)
      AND (
            (
                p_form_template_id IS NOT NULL
                AND s."formTemplateId" = p_form_template_id
                AND (
                    p_form_template_version IS NULL
                    OR s."formTemplateVersion" = p_form_template_version
                )
            )
            OR
            (
                p_form_template_id IS NULL
                AND ft.status = 'published'
            )
          )
      AND (
            p_contract_start_date IS NULL
            OR (
                p_contract_end_date IS NULL
                AND s."contractStartDate" = p_contract_start_date
            )
            OR (
                p_contract_end_date IS NOT NULL
                AND s."contractStartDate" >= p_contract_start_date
                AND s."contractEndDate" <= p_contract_end_date
            )
          )
      AND (
            p_budget_currency IS NULL
            OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
          )
      AND (
            p_budget_value IS NULL
            OR s."budgetValue" = p_budget_value
          )
      AND (
            p_organisation_name IS NULL
            OR btrim(p_organisation_name) = ''
            OR s."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
          )
      AND (
            p_department_name IS NULL
            OR btrim(p_department_name) = ''
            OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
            OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
          )
    ORDER BY
        s."formSubmittedAt" DESC,
        s."submissionId";
$$;


-- ============================================================================
-- Function: reports.get_approved_request_submissions_summary_by_email
-- Description:
--   Returns approved request submissions for the specified user with
--   optional filters and pagination.
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_approved_request_submissions_summary_by_email(
    VARCHAR,
    UUID,
    INTEGER,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INTEGER,
    INTEGER
);

CREATE OR REPLACE FUNCTION reports.get_approved_request_submissions_summary_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."approvedRequestsSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
    SELECT s.*
    FROM reports."approvedRequestsSubmissionSummaryView" s
    INNER JOIN forms."formTemplates" ft
        ON ft.id = s."formTemplateId"
    WHERE lower(s."formSubmittedByEmail") = lower(p_email)
      AND (
            (
                p_form_template_id IS NOT NULL
                AND s."formTemplateId" = p_form_template_id
                AND (
                    p_form_template_version IS NULL
                    OR s."formTemplateVersion" = p_form_template_version
                )
            )
            OR (
                p_form_template_id IS NULL
                AND ft.status = 'published'
            )
      )
      AND (
            p_contract_start_date IS NULL
            OR (
                p_contract_end_date IS NULL
                AND s."contractStartDate" = p_contract_start_date
            )
            OR (
                p_contract_end_date IS NOT NULL
                AND s."contractStartDate" >= p_contract_start_date
                AND s."contractEndDate" <= p_contract_end_date
            )
      )
      AND (
            p_budget_currency IS NULL
            OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
      )
      AND (
            p_budget_value IS NULL
            OR s."budgetValue" = p_budget_value
      )
      AND (
            p_organisation_name IS NULL
            OR btrim(p_organisation_name) = ''
            OR s."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
      )
      AND (
            p_department_name IS NULL
            OR btrim(p_department_name) = ''
            OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
            OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
      )
    ORDER BY
        s."formSubmittedAt" DESC,
        s."submissionId"
    LIMIT p_page_size
    OFFSET ((p_page_number - 1) * p_page_size);
$$;


-- ============================================================================
-- Function: reports.get_esign_initiated_submissions_summary_by_email
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_esign_initiated_submissions_summary_by_email(
    VARCHAR,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INTEGER,
    INTEGER
);

CREATE OR REPLACE FUNCTION reports.get_esign_initiated_submissions_summary_by_email(
    p_email VARCHAR,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."esignInitiatedSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
    SELECT v.*
    FROM reports."esignInitiatedSubmissionSummaryView" v
    INNER JOIN forms."formTemplates" ft
        ON ft.id = v."formTemplateId"
    WHERE lower(v."formSubmittedByEmail") = lower(p_email)
      AND ft.status = 'published'
      AND (
            p_contract_start_date IS NULL
            OR (
                p_contract_end_date IS NULL
                AND v."contractStartDate" = p_contract_start_date
            )
            OR (
                p_contract_end_date IS NOT NULL
                AND v."contractStartDate" >= p_contract_start_date
                AND v."contractEndDate" <= p_contract_end_date
            )
      )
      AND (
            p_budget_currency IS NULL
            OR lower(btrim(v."budgetCurrency")) = lower(btrim(p_budget_currency))
      )
      AND (
            p_budget_value IS NULL
            OR v."budgetValue" = p_budget_value
      )
      AND (
            p_organisation_name IS NULL
            OR btrim(p_organisation_name) = ''
            OR v."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
      )
      AND (
            p_department_name IS NULL
            OR btrim(p_department_name) = ''
            OR v."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
            OR lower(btrim(v."departmentCode")) = lower(btrim(p_department_name))
      )
    ORDER BY
        v."formSubmittedAt" DESC,
        v."submissionId"
    LIMIT p_page_size
    OFFSET ((p_page_number - 1) * p_page_size);
$$;

-- ============================================================================
-- Function : reports.get_pending_approval_submissions_by_email
-- Description : Returns pending approval submissions for a user with optional
--               filters and pagination.
-- ============================================================================

CREATE OR REPLACE FUNCTION reports.get_pending_approval_submissions_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."myRequestsSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports."myRequestsSubmissionSummaryView" s
WHERE s."submissionId" IN
(
    -- Direct approver
    SELECT sa."submissionId"
    FROM workflow."submissionApprovals" sa
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sa."userId"
    WHERE sa."approvalStatus" = 'pending'
      AND lower(up.email) = lower(p_email)

    UNION

    -- Delegate approver
    SELECT sa."submissionId"
    FROM workflow."submissionApprovals" sa
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sa."delegateUserId"
    WHERE sa."approvalStatus" = 'pending'
      AND lower(up.email) = lower(p_email)

    UNION

    -- Reporting manager
    SELECT sa."submissionId"
    FROM workflow."submissionApprovals" sa
    INNER JOIN "userAccess"."userProfiles" req
        ON req.id = sa."createdBy"
    LEFT JOIN "userAccess"."userProfiles" pm
        ON pm.id = req."primaryManagerId"
    LEFT JOIN "userAccess"."userProfiles" sm
        ON sm.id = req."secondaryManagerId"
    WHERE sa."approvalStatus" = 'pending'
      AND sa."isReportingManager" = TRUE
      AND (
            lower(pm.email) = lower(p_email)
         OR lower(sm.email) = lower(p_email)
      )

	UNION

	-- Role Only
    SELECT sa."submissionId"
    FROM workflow."submissionApprovals" sa
    INNER JOIN "userAccess"."userMappings" um
        ON um."roleId" = sa."roleId"
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = um."userId"
    WHERE sa."approvalStatus" = 'pending' and sa."isReportingManager" = False
      AND lower(up.email) = lower(p_email)
	
    UNION

    -- Department / Role approver
    SELECT sa."submissionId"
    FROM workflow."submissionApprovals" sa
    INNER JOIN "userAccess"."userMappings" um
        ON um."roleId" = sa."roleId"
       AND um."departmentId" = sa."departmentId"
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = um."userId"
    WHERE sa."approvalStatus" = 'pending'
      AND lower(up.email) = lower(p_email)
)
AND (
      (
        p_form_template_id IS NOT NULL
        AND s."formTemplateId" = p_form_template_id
        AND (
              p_form_template_version IS NULL
              OR s."formTemplateVersion" = p_form_template_version
        )
      )
      OR p_form_template_id IS NULL
)
AND (
      p_contract_start_date IS NULL
      OR (
            p_contract_end_date IS NULL
            AND s."contractStartDate" = p_contract_start_date
      )
      OR (
            p_contract_end_date IS NOT NULL
            AND s."contractStartDate" >= p_contract_start_date
            AND s."contractEndDate" <= p_contract_end_date
      )
)
AND (
      p_budget_currency IS NULL
      OR lower(trim(s."budgetCurrency")) = lower(trim(p_budget_currency))
)
AND (
      p_budget_value IS NULL
      OR s."budgetValue" = p_budget_value
)
AND (
      p_organisation_name IS NULL
      OR trim(p_organisation_name) = ''
      OR s."vendorName" ILIKE '%' || trim(p_organisation_name) || '%'
)
AND (
      p_department_name IS NULL
      OR trim(p_department_name) = ''
      OR s."departmentName" ILIKE '%' || trim(p_department_name) || '%'
      OR lower(trim(s."departmentCode")) = lower(trim(p_department_name))
)
ORDER BY s."formSubmittedAt" DESC,
         s."submissionId"
LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;


-- ============================================================================
-- Team Request Report Functions
-- ============================================================================

-- ============================================================================
-- Function: reports.get_team_requests_by_email
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_team_requests_by_email(
    VARCHAR
);

CREATE OR REPLACE FUNCTION reports.get_team_requests_by_email(
    p_email VARCHAR
)
RETURNS SETOF reports."myRequestsView"
LANGUAGE sql
STABLE
AS $$
    SELECT v.*
    FROM reports."myRequestsView" v
    WHERE v."departmentId" IN (
        SELECT um."departmentId"
        FROM "userAccess"."userMappings" um
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE lower(up.email) = lower(p_email)
          AND um."isActive" = TRUE
    );
$$;

-- ============================================================================
-- Function: reports.get_team_request_submissions_summary_by_email
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_team_request_submissions_summary_by_email(
    VARCHAR,
    UUID,
    INTEGER,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INTEGER,
    INTEGER
);

CREATE OR REPLACE FUNCTION reports.get_team_request_submissions_summary_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."myRequestsSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
    SELECT s.*
    FROM reports."myRequestsSubmissionSummaryView" s
    INNER JOIN forms."formTemplates" ft
        ON ft.id = s."formTemplateId"
    WHERE s."departmentId" IN (
            SELECT um."departmentId"
            FROM "userAccess"."userMappings" um
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = um."userId"
            WHERE lower(up.email) = lower(p_email)
              AND um."isActive" = TRUE
        )
      AND (
            (
                p_form_template_id IS NOT NULL
                AND s."formTemplateId" = p_form_template_id
                AND (
                    p_form_template_version IS NULL
                    OR s."formTemplateVersion" = p_form_template_version
                )
            )
            OR (
                p_form_template_id IS NULL
                AND ft.status = 'published'
            )
        )
      AND (
            p_contract_start_date IS NULL
            OR (
                p_contract_end_date IS NULL
                AND s."contractStartDate" = p_contract_start_date
            )
            OR (
                p_contract_end_date IS NOT NULL
                AND s."contractStartDate" >= p_contract_start_date
                AND s."contractEndDate" <= p_contract_end_date
            )
        )
      AND (
            p_budget_currency IS NULL
            OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
        )
      AND (
            p_budget_value IS NULL
            OR s."budgetValue" = p_budget_value
        )
      AND (
            p_organisation_name IS NULL
            OR btrim(p_organisation_name) = ''
            OR s."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
        )
      AND (
            p_department_name IS NULL
            OR btrim(p_department_name) = ''
            OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
            OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
        )
    ORDER BY
        s."formSubmittedAt" DESC,
        s."submissionId"
    LIMIT p_page_size
    OFFSET ((p_page_number - 1) * p_page_size);
$$;


-- ==========================================================
-- Update approvalStatus check constraint
-- Added: esign-initiated
-- ==========================================================

ALTER TABLE workflow."submissionApprovals"
DROP CONSTRAINT IF EXISTS "submissionApprovals_approvalStatus_check";

ALTER TABLE workflow."submissionApprovals"
ADD CONSTRAINT "submissionApprovals_approvalStatus_check"
CHECK (
    "approvalStatus" IN (
        'pending',
        'upcoming',
        'approved',
        'reject',
        'referback',
        'esign-initiated'
    )
);


-- ============================================================================
-- Update Function: forms.get_submission_audit_history
-- Description:
--   - Map Draft -> Pending as 'initiated'
--   - Map Referback -> Pending as 'reinitiated'
--   - Exclude 'submitted' status from audit history
-- ============================================================================

CREATE OR REPLACE FUNCTION forms.get_submission_audit_history(p_source_id uuid)
 RETURNS TABLE("sourceId" uuid, status character varying, "userName" character varying, "userEmail" character varying, "updatedAt" timestamp with time zone, "Department" character varying, "Role" character varying, "Vendor" character varying)
 LANGUAGE sql
 STABLE
AS $function$

SELECT
    a."sourceId",
    CASE
        WHEN LAG(a.status) OVER (
                PARTITION BY a."sourceId"
                ORDER BY a."updatedAt"
             ) in ('draft','submitted')
         AND a.status = 'pending'
        THEN 'initiated'

        WHEN LAG(a.status) OVER (
                PARTITION BY a."sourceId"
                ORDER BY a."updatedAt"
             ) = 'referback'
         AND a.status = 'pending'
        THEN 'reinitiated'

        ELSE a.status
    END AS status,
    a."userName",
    a."userEmail",
    a."updatedAt",
    d.name AS "Department",
    e.name AS "Role",
    o."organisationName" AS "Vendor"
FROM forms."formSubmissionsHistory" a
LEFT JOIN "userAccess"."userMappings" c
    ON c."departmentId" = a."departmentId"
   AND c."userId" = a."createdBy"
LEFT JOIN "userAccess".departments d
    ON d.id = c."departmentId"
LEFT JOIN "userAccess".roles e
    ON e.id = c."roleId"
LEFT JOIN master.organisations o
    ON o.id = a."vendorId"
WHERE a."sourceId" = p_source_id
  AND a.status <> 'submitted'
ORDER BY a."updatedAt";

$function$;

--------------------------------------------------------------------------------
-- ORIGINAL: V42__workflow_level_role_based.sql  (Flyway V42)
--------------------------------------------------------------------------------

-- Allow role-only workflow levels (no requester dept / RM scope on the level).
ALTER TABLE workflow."workflowLevels"
  DROP CONSTRAINT IF EXISTS "workflowLevels_approverType_check";

ALTER TABLE workflow."workflowLevels"
  ADD CONSTRAINT "workflowLevels_approverType_check"
  CHECK (
    "approverType" IN (
      'role_based',
      'department_based',
      'reporting_manager'
    )
  );
