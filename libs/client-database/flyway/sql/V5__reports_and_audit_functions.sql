-- V5__reports_and_audit_functions.sql-- Theme: List views, history/audit functions-- Original Flyway range: V25 through V29 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V25__myrequestt_views.sql  (Flyway V25)
--------------------------------------------------------------------------------

-- ==========================================================
-- My / Team Requests shared view
-- One row per submission field value with submission metadata.
-- Includes vendor (master.organisations) and department (userAccess.departments.id).
--
-- My Request:
--   SELECT * FROM reports.get_my_requests(:email, :formTemplateId);
-- Team Request:
--   SELECT * FROM reports.get_team_requests(:departmentId, :formTemplateId);
--   SELECT * FROM reports.get_team_requests_for_user(:email, :formTemplateId);
--
-- V23 columns on each submission row; one row per field. Aggregated submission
-- summary (fieldCount, formFields JSON) is in V25 reports."myRequestsSubmissionView".
-- ==========================================================
CREATE SCHEMA IF NOT EXISTS reports;

CREATE INDEX IF NOT EXISTS idx_form_submissions_created_by
ON forms."formSubmissions"("createdBy", "isActive", "updatedAt" DESC);

CREATE OR REPLACE VIEW reports."myRequestsView" AS
SELECT
    fs.id AS "submissionId",
    ft.id AS "formTemplateId",
    ft.title AS "formTemplateTitle",
    ft."formCode" AS "formTemplateCode",
    ft.version AS "formTemplateVersion",
    fty.id AS "formTypeId",
    fty.name AS "formTypeName",
    fty.code AS "formTypeCode",
    fs.status AS "submissionStatus",
    fs."vendorId" AS "vendorId",
    org."organisationName" AS "vendorName",
    org."organisationCode" AS "vendorCode",
    org.id AS "organisationId",
    org."organisationName" AS "organisationName",
    org."organisationCode" AS "organisationCode",
    COALESCE(d.id, fs."departmentId", submitter_dept."departmentId") AS "departmentId",
    d.name AS "departmentName",
    d.code AS "departmentCode",
    fs."createdBy" AS "createdBy",
    TRIM(
        CONCAT(
            COALESCE(up."firstName", ''),
            ' ',
            COALESCE(up."lastName", '')
        )
    ) AS "formSubmittedBy",
    up.email AS "formSubmittedByEmail",
    fs."createdAt" AS "formSubmittedAt",
    fs."updatedAt" AS "formUpdatedAt",
    fs."contractStartDate" AS "contractStartDate",
    fs."contractEndDate" AS "contractEndDate",
    fs."budgetCurrency" AS "budgetCurrency",
    fs."budgetValue" AS "budgetValue",
    ff.id AS "fieldId",
    COALESCE(NULLIF(ff.label, ''), NULLIF(ff."fieldKey", ''), ff.id::TEXT) AS "fieldName",
    ff."fieldKey" AS "fieldKey",
    ff.type AS "fieldType",
    ff."sortOrder" AS "fieldSortOrder",
    CASE
        WHEN ff.type = 'currency' AND fsr."valueNum" IS NOT NULL THEN
            CONCAT(
                COALESCE(fsr."currencyCode", ff."currencyCode", 'USD'),
                ' ',
                fsr."valueNum"::TEXT
            )
        WHEN ff.type = 'phone' THEN
            NULLIF(
                TRIM(
                    CONCAT(
                        COALESCE(fsr."dialCode", ''),
                        ' ',
                        COALESCE(fsr."phoneNumber", '')
                    )
                ),
                ''
            )
        WHEN ff.type = 'daterange' THEN
            NULLIF(
                CONCAT(
                    COALESCE(fsr."dateFrom"::TEXT, ''),
                    CASE
                        WHEN fsr."dateFrom" IS NOT NULL
                         AND fsr."dateTo" IS NOT NULL
                        THEN ' to '
                        ELSE ''
                    END,
                    COALESCE(fsr."dateTo"::TEXT, '')
                ),
                ''
            )
        WHEN ff.type IN ('checkbox', 'terms', 'toggle') THEN
            CASE
                WHEN fsr."valueBool" IS TRUE THEN 'true'
                WHEN fsr."valueBool" IS FALSE THEN 'false'
                ELSE NULL
            END
        WHEN ff.type IN ('number', 'percentage', 'formula', 'total') THEN
            fsr."valueNum"::TEXT
        WHEN ff.type = 'date' THEN
            fsr."valueDate"::TEXT
        WHEN ff.type IN ('timestamp', 'datetime') THEN
            fsr."valueTs"::TEXT
        WHEN ff.type IN ('select', 'radio', 'dropdown') THEN
            COALESCE(opt."optionValue", fsr."valueText")
        ELSE
            COALESCE(
                fsr."valueText",
                fsr."valueNum"::TEXT,
                CASE
                    WHEN fsr."valueBool" IS NOT NULL THEN fsr."valueBool"::TEXT
                    ELSE NULL
                END
            )
    END AS "fieldValue"
FROM forms."formSubmissions" fs
INNER JOIN forms."formTemplates" ft
    ON ft.id = fs."formTemplateId"
INNER JOIN forms."formTypes" fty
    ON fty.id = ft."formTypeId"
INNER JOIN "userAccess"."userProfiles" up
    ON up.id = fs."createdBy"
LEFT JOIN master.organisations org
    ON org.id = fs."vendorId"
LEFT JOIN LATERAL (
    SELECT um."departmentId"
    FROM "userAccess"."userMappings" um
    WHERE um."userId" = fs."createdBy"
      AND um."isActive" = TRUE
      AND um."effectiveFrom" <= CURRENT_DATE
      AND (
            um."effectiveTo" IS NULL
            OR um."effectiveTo" >= CURRENT_DATE
          )
    ORDER BY um."effectiveFrom" DESC
    LIMIT 1
) submitter_dept ON TRUE
LEFT JOIN "userAccess".departments d
    ON d.id = COALESCE(fs."departmentId", submitter_dept."departmentId")
LEFT JOIN forms."formSubmissionResponses" fsr
    ON fsr."submissionId" = fs.id
LEFT JOIN forms."formFields" ff
    ON ff.id = fsr."fieldId"
   AND ff."isActive" = TRUE
LEFT JOIN forms."formFieldInputOptions" opt
    ON opt.id = fsr."optionValueRef"
WHERE fs."isActive" = TRUE
  AND up.email IS NOT NULL
  AND (
        ff.id IS NULL
        OR ff.type IS NULL
        OR ff.type NOT IN (
            'heading',
            'paragraph',
            'divider',
            'button',
            'banner',
            'spacer'
        )
      );

CREATE OR REPLACE FUNCTION reports.get_my_requests_by_email(p_email VARCHAR)
RETURNS SETOF reports."myRequestsView"
LANGUAGE sql
STABLE
AS $$
    SELECT *
    FROM reports."myRequestsView"
    WHERE lower("formSubmittedByEmail") = lower(p_email);
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V26__myrequest_function.sql  (Flyway V26)
--------------------------------------------------------------------------------

-- ==========================================================
-- My request submissions summary (one row per submission)
--
-- Requires:
--   V23 — contractStartDate, contractEndDate, budgetCurrency, budgetValue
--   V24 — reports."myRequestsView"
--
-- Usage:
--   SELECT * FROM reports.get_my_request_submissions_summary_by_email('user@example.com');
--   SELECT * FROM reports.get_my_request_submissions_summary_by_email(
--       p_email := 'user@example.com',
--       p_department_name := 'General'
--   );
-- ==========================================================

DROP FUNCTION IF EXISTS reports.get_my_request_submissions_summary_by_email(
    VARCHAR, UUID, INT, DATE, DATE, VARCHAR, NUMERIC, VARCHAR, VARCHAR
);
DROP FUNCTION IF EXISTS reports.get_my_request_submissions_summary_by_email(
    VARCHAR, UUID, INT, DATE, DATE, VARCHAR, NUMERIC, VARCHAR
);
DROP FUNCTION IF EXISTS reports.get_my_request_submissions_summary_by_email(VARCHAR, UUID, INT);
DROP FUNCTION IF EXISTS reports.get_my_request_submissions_summary_by_email(VARCHAR);

DROP VIEW IF EXISTS reports."myRequestsSubmissionSummaryView" CASCADE;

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
          AND ff."isActive" = TRUE
          AND (
                ff.type IS NULL
                OR ff.type NOT IN (
                    'heading',
                    'paragraph',
                    'divider',
                    'button',
                    'banner',
                    'spacer'
                )
              )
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
    ) AS "formFields"
FROM reports."myRequestsView" v
INNER JOIN forms."formSubmissions" fs
    ON fs.id = v."submissionId"
   AND fs."isActive" = TRUE
WHERE v."fieldId" IS NOT NULL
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
    v."departmentCode";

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
    ORDER BY s."formSubmittedAt" DESC, s."submissionId";
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V27__form_approvals_history_trigger_scripts.sql  (Flyway V27)
--------------------------------------------------------------------------------

-- ==========================================================
-- V23: Audit History Tables + Triggers
-- ==========================================================

-- ==========================================================
-- Helper: resolve user display name + email
-- ==========================================================

CREATE OR REPLACE FUNCTION forms.resolve_user_audit_snapshot(p_user_id UUID)
RETURNS TABLE ("userName" VARCHAR(200), "userEmail" VARCHAR(100))
LANGUAGE sql
STABLE
AS $$
    SELECT
        LEFT(TRIM(CONCAT_WS(' ', up."firstName", up."lastName")), 200)::VARCHAR(200) AS "userName",
        LEFT(up.email, 100)::VARCHAR(100) AS "userEmail"
    FROM "userAccess"."userProfiles" up
    WHERE up.id = p_user_id;
$$;

-- ==========================================================
-- 1. forms.formSubmissionsHistory
-- ==========================================================

CREATE TABLE IF NOT EXISTS forms."formSubmissionsHistory"
(
    id SERIAL PRIMARY KEY,
    "sourceId" UUID NOT NULL,
    "actionType" VARCHAR(10) NOT NULL
        CHECK ("actionType" IN ('INSERT', 'UPDATE')),
    "historyAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "formTemplateId" UUID NOT NULL,
    "vendorId" UUID NOT NULL,
    status VARCHAR(20) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "departmentId" UUID,
    "msaDocumentGenerated" BOOLEAN NOT NULL DEFAULT FALSE,
    "msadocumentUrl" TEXT,
    "signedDocumentUrl" TEXT,
    "counterPartySignRequired" BOOLEAN NOT NULL DEFAULT FALSE,
    "counterpartySignType" VARCHAR(20),
    "primaryCounterPartyName" VARCHAR(100),
    "primaryCounterPartyEmail" VARCHAR(100),
    "secondaryCounterPartyName" VARCHAR(100),
    "secondaryCounterPartyEmail" VARCHAR(100),
    "counterpartySignInitiatedAt" TIMESTAMPTZ,
    "counterpartySignCompletedAt" TIMESTAMPTZ,
    "counterpartySignStatus" VARCHAR(20),
    "envelopeId" TEXT,

    "createdAt" TIMESTAMPTZ,
    "updatedAt" TIMESTAMPTZ,
    "createdBy" UUID,
    "updatedBy" UUID,
    "userName" VARCHAR(200),
    "userEmail" VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS idx_form_submissions_history_source
ON forms."formSubmissionsHistory" ("sourceId");

CREATE INDEX IF NOT EXISTS idx_form_submissions_history_at
ON forms."formSubmissionsHistory" ("historyAt");

CREATE INDEX IF NOT EXISTS idx_form_submissions_history_submission_at
ON forms."formSubmissionsHistory" ("sourceId", "historyAt");

-- ==========================================================
-- 2. forms.formSubmissionResponsesHistory
-- ==========================================================

CREATE TABLE IF NOT EXISTS forms."formSubmissionResponsesHistory"
(
    id SERIAL PRIMARY KEY,
    "sourceId" UUID NOT NULL,
    "actionType" VARCHAR(10) NOT NULL
        CHECK ("actionType" IN ('INSERT', 'UPDATE')),
    "historyAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "submissionId" UUID NOT NULL,
    "fieldId" UUID NOT NULL,
    "optionValueRef" UUID,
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

    "createdAt" TIMESTAMPTZ,
    "updatedAt" TIMESTAMPTZ,
    "createdBy" UUID,
    "updatedBy" UUID,
    "userName" VARCHAR(200),
    "userEmail" VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS idx_form_submission_responses_history_source
ON forms."formSubmissionResponsesHistory" ("sourceId");

CREATE INDEX IF NOT EXISTS idx_form_submission_responses_history_submission
ON forms."formSubmissionResponsesHistory" ("submissionId", "historyAt");

CREATE INDEX IF NOT EXISTS idx_form_submission_responses_history_at
ON forms."formSubmissionResponsesHistory" ("historyAt");

-- ==========================================================
-- 3. workflow.submissionApprovalsHistory
--    (submissionApprovals + submissionApprovalsSubset)
-- ==========================================================

CREATE TABLE IF NOT EXISTS workflow."submissionApprovalsHistory"
(
    id SERIAL PRIMARY KEY,
    "sourceType" VARCHAR(20) NOT NULL
        CHECK ("sourceType" IN ('approval', 'subset')),
    "sourceId" UUID NOT NULL,
    "actionType" VARCHAR(10) NOT NULL
        CHECK ("actionType" IN ('INSERT', 'UPDATE')),
    "historyAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "submissionId" UUID NOT NULL,
    "workflowLevelId" UUID NOT NULL,
    "departmentId" UUID,
    "roleId" UUID,
    "userId" UUID,
    "userName" VARCHAR(200),
    "userEmail" VARCHAR(100),

    "approvalStatus" VARCHAR(20),
    "actionAt" TIMESTAMPTZ,
    comments TEXT,
    "slaExceedsAt" TIMESTAMPTZ,
    "isAutoApproved" BOOLEAN NOT NULL DEFAULT FALSE,

    "esignInitiatedAt" TIMESTAMPTZ,
    "esignCompletedAt" TIMESTAMPTZ,
    "witnessName" VARCHAR(100),
    "witnessEmail" VARCHAR(100),
    "witnessSignInitiatedAt" TIMESTAMPTZ,
    "witnessSignCompletedAt" TIMESTAMPTZ,
    "envelopeId" TEXT,
    "envelopeStatus" VARCHAR(20),
    "envelopsummary" JSON,
    "esignDocumentUrl" TEXT,

    "slaEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
    "slaDuration" INTEGER,
    "slaUnit" VARCHAR(10),
    "slaAutoApproveEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
    "slaEsclateToManager" BOOLEAN NOT NULL DEFAULT FALSE,
    "slaEsclateNotificationSent" INTEGER NOT NULL DEFAULT 0,

    "approveQuestionairePopup" BOOLEAN NOT NULL DEFAULT FALSE,
    "approveQuestionnaireFormTemplateId" UUID,
    "approvalNotificationToRequester" BOOLEAN NOT NULL DEFAULT TRUE,
    "approvalNotificationToNextApprover" BOOLEAN NOT NULL DEFAULT TRUE,

    "esignEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
    "witnessEsignEnabled" BOOLEAN NOT NULL DEFAULT FALSE,

    "rejectCommentsRequired" BOOLEAN NOT NULL DEFAULT FALSE,
    "rejectQuestionnairePopup" BOOLEAN NOT NULL DEFAULT FALSE,
    "rejectQuestionnaireFormTemplateId" UUID,

    "referbackCommentsRequired" BOOLEAN NOT NULL DEFAULT FALSE,
    "referbackReinitiateFlow" VARCHAR(20),

    -- approvals-only columns (NULL for subset rows)
    "groupApprovalResolution" VARCHAR(20),
    "isFinalApprover" BOOLEAN,
    "approveCommentsRequired" BOOLEAN,

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ,
    "updatedAt" TIMESTAMPTZ,
    "createdBy" UUID,
    "updatedBy" UUID
);

CREATE INDEX IF NOT EXISTS idx_submission_approvals_history_source
ON workflow."submissionApprovalsHistory" ("sourceType", "sourceId");

CREATE INDEX IF NOT EXISTS idx_submission_approvals_history_submission
ON workflow."submissionApprovalsHistory" ("submissionId", "historyAt");

CREATE INDEX IF NOT EXISTS idx_submission_approvals_history_at
ON workflow."submissionApprovalsHistory" ("historyAt");

-- ==========================================================
-- 4. workflow.submissionQuestionnairesHistory
--    (submissionQuestionnaires + submissionSubsetQuestionnaires)
-- ==========================================================

CREATE TABLE IF NOT EXISTS workflow."submissionQuestionnairesHistory"
(
    id SERIAL PRIMARY KEY,
    "sourceType" VARCHAR(30) NOT NULL
        CHECK ("sourceType" IN ('questionnaire', 'subset_questionnaire')),
    "sourceId" UUID NOT NULL,
    "actionType" VARCHAR(10) NOT NULL
        CHECK ("actionType" IN ('INSERT', 'UPDATE')),
    "historyAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "submissionApprovalId" UUID,
    "submissionApprovalSubsetId" UUID,

    "formTemplateId" UUID NOT NULL,
    "fieldId" UUID NOT NULL,
    "optionValueRef" UUID,
    "valueText" TEXT,
    "valueNum" DOUBLE PRECISION,
    "valueBool" BOOLEAN,
    "valueDate" DATE,
    "valueTs" TIMESTAMPTZ,
    "dateFrom" DATE,
    "dateTo" DATE,
    "dialCode" VARCHAR(5),
    "phoneNumber" VARCHAR(20),
    "currencyCode" VARCHAR(3),

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ,
    "updatedAt" TIMESTAMPTZ,
    "createdBy" UUID,
    "updatedBy" UUID,
    "userName" VARCHAR(200),
    "userEmail" VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS idx_submission_questionnaires_history_source
ON workflow."submissionQuestionnairesHistory" ("sourceType", "sourceId");

CREATE INDEX IF NOT EXISTS idx_submission_questionnaires_history_approval
ON workflow."submissionQuestionnairesHistory" ("submissionApprovalId");

CREATE INDEX IF NOT EXISTS idx_submission_questionnaires_history_subset
ON workflow."submissionQuestionnairesHistory" ("submissionApprovalSubsetId");

CREATE INDEX IF NOT EXISTS idx_submission_questionnaires_history_at
ON workflow."submissionQuestionnairesHistory" ("historyAt");

-- ==========================================================
-- Trigger: formSubmissions
-- ==========================================================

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
        NEW."msaDocumentGenerated", NEW."msadocumentUrl", NEW."signedDocumentUrl",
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

DROP TRIGGER IF EXISTS trg_form_submissions_history ON forms."formSubmissions";

CREATE TRIGGER trg_form_submissions_history
    AFTER INSERT OR UPDATE ON forms."formSubmissions"
    FOR EACH ROW
    EXECUTE FUNCTION forms.fn_form_submissions_history();

-- ==========================================================
-- Trigger: formSubmissionResponses
-- ==========================================================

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
        "createdAt", "updatedAt", "createdBy", "updatedBy",
        "userName", "userEmail"
    )
    VALUES
    (
        NEW.id, TG_OP, NOW(),
        NEW."submissionId", NEW."fieldId", NEW."optionValueRef",
        NEW."valueText", NEW."valueNum", NEW."valueBool", NEW."valueDate", NEW."valueTs",
        NEW."dateFrom", NEW."dateTo", NEW."dialCode", NEW."phoneNumber", NEW."currencyCode",
        NEW."createdAt", NEW."updatedAt", NEW."createdBy", NEW."updatedBy",
        v_name, v_email
    );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_form_submission_responses_history ON forms."formSubmissionResponses";

CREATE TRIGGER trg_form_submission_responses_history
    AFTER INSERT OR UPDATE ON forms."formSubmissionResponses"
    FOR EACH ROW
    EXECUTE FUNCTION forms.fn_form_submission_responses_history();

-- ==========================================================
-- Trigger: submissionApprovals -> submissionApprovalsHistory
-- ==========================================================

CREATE OR REPLACE FUNCTION workflow.fn_submission_approvals_history()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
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
        "userId", "userName", "userEmail",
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
        NEW."userId", v_name, v_email,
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
$$;

DROP TRIGGER IF EXISTS trg_submission_approvals_history ON workflow."submissionApprovals";

CREATE TRIGGER trg_submission_approvals_history
    AFTER UPDATE ON workflow."submissionApprovals"
    FOR EACH ROW
    EXECUTE FUNCTION workflow.fn_submission_approvals_history();

-- ==========================================================
-- Trigger: submissionApprovalsSubset -> submissionApprovalsHistory
-- ==========================================================

CREATE OR REPLACE FUNCTION workflow.fn_submission_approvals_subset_history()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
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
        "userId", "userName", "userEmail",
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
        'subset', NEW.id, TG_OP, NOW(),
        NEW."submissionId", NEW."workflowLevelId", NEW."departmentId", NEW."roleId",
        NEW."userId", v_name, v_email,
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
        NULL, NULL, NULL,
        NEW."isActive", NEW."createdAt", NEW."updatedAt", NEW."createdBy", NEW."updatedBy"
    );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_submission_approvals_subset_history ON workflow."submissionApprovalsSubset";

CREATE TRIGGER trg_submission_approvals_subset_history
    AFTER INSERT OR UPDATE ON workflow."submissionApprovalsSubset"
    FOR EACH ROW
    EXECUTE FUNCTION workflow.fn_submission_approvals_subset_history();

-- ==========================================================
-- Trigger: submissionQuestionnaires
-- ==========================================================

CREATE OR REPLACE FUNCTION workflow.fn_submission_questionnaires_history()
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

    INSERT INTO workflow."submissionQuestionnairesHistory"
    (
        "sourceType", "sourceId", "actionType", "historyAt",
        "submissionApprovalId", "submissionApprovalSubsetId",
        "formTemplateId", "fieldId", "optionValueRef",
        "valueText", "valueNum", "valueBool", "valueDate", "valueTs",
        "dateFrom", "dateTo", "dialCode", "phoneNumber", "currencyCode",
        "isActive", "createdAt", "updatedAt", "createdBy", "updatedBy",
        "userName", "userEmail"
    )
    VALUES
    (
        'questionnaire', NEW.id, TG_OP, NOW(),
        NEW."submissionApprovalId", NULL,
        NEW."formTemplateId", NEW."fieldId", NEW."optionValueRef",
        NEW."valueText", NEW."valueNum", NEW."valueBool", NEW."valueDate", NEW."valueTs",
        NEW."dateFrom", NEW."dateTo", NEW."dialCode", NEW."phoneNumber", NEW."currencyCode",
        NEW."isActive", NEW."createdAt", NEW."updatedAt", NEW."createdBy", NEW."updatedBy",
        v_name, v_email
    );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_submission_questionnaires_history ON workflow."submissionQuestionnaires";

CREATE TRIGGER trg_submission_questionnaires_history
    AFTER INSERT OR UPDATE ON workflow."submissionQuestionnaires"
    FOR EACH ROW
    EXECUTE FUNCTION workflow.fn_submission_questionnaires_history();

-- ==========================================================
-- Trigger: submissionSubsetQuestionnaires
-- ==========================================================

CREATE OR REPLACE FUNCTION workflow.fn_submission_subset_questionnaires_history()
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

    INSERT INTO workflow."submissionQuestionnairesHistory"
    (
        "sourceType", "sourceId", "actionType", "historyAt",
        "submissionApprovalId", "submissionApprovalSubsetId",
        "formTemplateId", "fieldId", "optionValueRef",
        "valueText", "valueNum", "valueBool", "valueDate", "valueTs",
        "dateFrom", "dateTo", "dialCode", "phoneNumber", "currencyCode",
        "isActive", "createdAt", "updatedAt", "createdBy", "updatedBy",
        "userName", "userEmail"
    )
    VALUES
    (
        'subset_questionnaire', NEW.id, TG_OP, NOW(),
        NULL, NEW."submissionApprovalSubsetId",
        NEW."formTemplateId", NEW."fieldId", NEW."optionValueRef",
        NEW."valueText", NEW."valueNum", NEW."valueBool", NEW."valueDate", NEW."valueTs",
        NEW."dateFrom", NEW."dateTo", NEW."dialCode", NEW."phoneNumber", NEW."currencyCode",
        NEW."isActive", NEW."createdAt", NEW."updatedAt", NEW."createdBy", NEW."updatedBy",
        v_name, v_email
    );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_submission_subset_questionnaires_history
ON workflow."submissionSubsetQuestionnaires";

CREATE TRIGGER trg_submission_subset_questionnaires_history
    AFTER INSERT OR UPDATE ON workflow."submissionSubsetQuestionnaires"
    FOR EACH ROW
    EXECUTE FUNCTION workflow.fn_submission_subset_questionnaires_history();

--------------------------------------------------------------------------------
-- ORIGINAL: V28__form_submission_approval_list.sql  (Flyway V28)
--------------------------------------------------------------------------------

-- Create or replace audit history function
CREATE OR REPLACE FUNCTION forms.get_submission_audit_history(
    p_source_id UUID
)
RETURNS TABLE
(
    "sourceId" UUID,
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
AS $$
    SELECT
        a."sourceId",
        CASE
            WHEN LAG(a.status) OVER (
                    PARTITION BY a."sourceId"
                    ORDER BY a."updatedAt"
                 ) = 'draft'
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
    ORDER BY a."updatedAt";
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V29__submission_approval_audit_function.sql  (Flyway V29)
--------------------------------------------------------------------------------

-- ==========================================================
-- Approval audit history by form submission id
-- (mirrors forms.get_submission_audit_history from V28)
--
-- Usage:
--   SELECT * FROM workflow.get_submission_approval_audit_history(
--       'YOUR_FORM_SUBMISSION_ID'::UUID
--   );
-- ==========================================================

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
AS $$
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
    FROM (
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
$$;


-- ============================================================================
-- Function: forms.get_submission_activity_history
-- Description: Returns consolidated submission and approval audit history
-- ============================================================================

CREATE OR REPLACE FUNCTION forms.get_submission_activity_history(
    p_submission_id UUID
)
RETURNS TABLE
(
    submissionid UUID,
    status VARCHAR,
    "userName" VARCHAR,
    "userEmail" VARCHAR,
    activity_on TIMESTAMPTZ,
    "Department" VARCHAR,
    "Role" VARCHAR,
    "Vendor" VARCHAR
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        "Vendor"
    FROM forms.get_submission_audit_history(p_submission_id)

    UNION ALL

    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        "Vendor"
    FROM workflow.get_submission_approval_audit_history(p_submission_id)
    WHERE status IS NOT NULL

    ORDER BY activity_on;
$$;
