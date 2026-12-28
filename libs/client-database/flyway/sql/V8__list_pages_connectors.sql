-- V8__list_pages_connectors.sql-- Theme: List fixes, connectors module-- Original Flyway range: V43 through V49 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V43__list_page_scripts_update.sql  (Flyway V43)
--------------------------------------------------------------------------------

-- ==========================================================
-- Migration: Update Pending Approval Summary Function
-- Version : Vxxx__update_get_pending_approval_submissions_by_email.sql
-- ==========================================================

BEGIN;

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

CREATE OR REPLACE FUNCTION reports.get_pending_approval_submissions_by_email(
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
RETURNS SETOF reports."myRequestsSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports."myRequestsSubmissionSummaryView" s
WHERE s."submissionId" IN
(
    --------------------------------------------------------------------
    -- Direct Approver
    --------------------------------------------------------------------
    SELECT sa."submissionId"
    FROM workflow."submissionApprovals" sa
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sa."userId"
    WHERE sa."approvalStatus" = 'pending'
      AND LOWER(up.email) = LOWER(p_email)

    UNION

    --------------------------------------------------------------------
    -- Delegate Approver
    --------------------------------------------------------------------
    SELECT sa."submissionId"
    FROM workflow."submissionApprovals" sa
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sa."delegateUserId"
    WHERE sa."approvalStatus" = 'pending'
      AND LOWER(up.email) = LOWER(p_email)

    UNION

    --------------------------------------------------------------------
    -- Reporting Manager
    --------------------------------------------------------------------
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
            LOWER(pm.email) = LOWER(p_email)
         OR LOWER(sm.email) = LOWER(p_email)
      )

    UNION

    --------------------------------------------------------------------
    -- Role Only Approval
    --------------------------------------------------------------------
    SELECT sa."submissionId"
    FROM workflow."submissionApprovals" sa
    INNER JOIN "userAccess"."userMappings" um
        ON um."roleId" = sa."roleId"
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = um."userId"
    WHERE sa."approvalStatus" = 'pending'
      AND sa."isReportingManager" = FALSE
      AND sa."departmentId" IS NULL
      AND LOWER(up.email) = LOWER(p_email)

    UNION

    --------------------------------------------------------------------
    -- Department + Role Approval
    --------------------------------------------------------------------
    SELECT sa."submissionId"
    FROM workflow."submissionApprovals" sa
    INNER JOIN "userAccess"."userMappings" um
        ON um."roleId" = sa."roleId"
       AND um."departmentId" = sa."departmentId"
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = um."userId"
    WHERE sa."approvalStatus" = 'pending'
      AND LOWER(up.email) = LOWER(p_email)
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
      OR LOWER(TRIM(s."budgetCurrency")) = LOWER(TRIM(p_budget_currency))
)

AND (
      p_budget_value IS NULL
      OR s."budgetValue" = p_budget_value
)

AND (
      p_organisation_name IS NULL
      OR TRIM(p_organisation_name) = ''
      OR s."vendorName" ILIKE '%' || TRIM(p_organisation_name) || '%'
)

AND (
      p_department_name IS NULL
      OR TRIM(p_department_name) = ''
      OR s."departmentName" ILIKE '%' || TRIM(p_department_name) || '%'
      OR LOWER(TRIM(s."departmentCode")) = LOWER(TRIM(p_department_name))
)

ORDER BY
    s."formSubmittedAt" DESC,
    s."submissionId"

LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);

$$;

COMMIT;


-- ==========================================================
-- Migration: Convert Organisation, State and City Codes to Lowercase
-- Version : Vxxx__update_master_codes_to_lowercase.sql
-- ==========================================================

BEGIN;

-- Update organisation codes
UPDATE master.organisations
SET "organisationCode" = LOWER("organisationCode")
WHERE "organisationCode" IN (
    'SST001',
    'ORG001',
    'ACME',
    'SST'
);

-- Update city code
UPDATE master.cities
SET code = LOWER(code)
WHERE code = 'CHE';

-- Update state code
UPDATE master.states
SET code = LOWER(code)
WHERE code = 'TN';

COMMIT;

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

DROP VIEW IF EXISTS reports."pendingSubmissionSummaryView";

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
    sh."roleId",
    sh."userEmail" as "userEmail"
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
    sh."roleId",
    sh."userEmail" as "userEmail"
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
    WHERE lower(s."userEmail") = lower(p_email)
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
    WHERE lower(v."userEmail") = lower(p_email)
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


-- ==========================================================
-- Migration: Update Submission Approval Audit History Function
-- Description:
--   - Improve eSign/Witness eSign status calculation
--   - Preserve Auto Approver / Delegated User role logic
-- ==========================================================

BEGIN;

DROP FUNCTION IF EXISTS workflow.get_submission_approval_audit_history(UUID);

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
AS
$$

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
    ----------------------------------------------------------------------
    -- Approval History
    ----------------------------------------------------------------------
    SELECT
        a."sourceId",
        a."sourceType",

        CASE
            -- Witness eSign Completed
            WHEN a."witnessEmail" IS NOT NULL
                 AND a."witnessSignCompletedAt" IS NOT NULL
            THEN 'witness esign-completed'

            -- Witness eSign Initiated
            WHEN a."witnessEmail" IS NOT NULL
                 AND a."witnessSignInitiatedAt" IS NOT NULL
            THEN 'witness esign-initiated'

            -- eSign Completed
            WHEN a."esignCompletedAt" IS NOT NULL
            THEN 'esign-completed'

            -- eSign Initiated
            WHEN a."esignInitiatedAt" IS NOT NULL
            THEN 'esign-initiated'

            ELSE a."approvalStatus"
        END AS status,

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
                 AND a."approvalStatus" IN ('approved', 'reject', 'referback')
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

    ----------------------------------------------------------------------
    -- Approval Subset History
    ----------------------------------------------------------------------
    SELECT
        a."sourceId",
        a."sourceType",

        CASE
            -- Witness eSign Completed
            WHEN a."witnessEmail" IS NOT NULL
                 AND a."witnessSignCompletedAt" IS NOT NULL
            THEN 'witness esign-completed'

            -- Witness eSign Initiated
            WHEN a."witnessEmail" IS NOT NULL
                 AND a."witnessSignInitiatedAt" IS NOT NULL
            THEN 'witness esign-initiated'

            -- eSign Completed
            WHEN a."esignCompletedAt" IS NOT NULL
            THEN 'esign-completed'

            -- eSign Initiated
            WHEN a."esignInitiatedAt" IS NOT NULL
            THEN 'esign-initiated'

            ELSE a."approvalStatus"
        END AS status,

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

ORDER BY
    x."updatedAt",
    x."sourceId";

$$;

COMMIT;


-- ==========================================================
-- Update submission approval history trigger
-- Use delegateUserId when userId is NULL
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
    -- Resolve actor in priority:
    -- 1. Actual approver
    -- 2. Delegated approver
    -- 3. Updated By
    -- 4. Created By
    v_actor := COALESCE(
        NEW."userId",
        NEW."delegateUserId",
        NEW."updatedBy",
        NEW."createdBy"
    );

    SELECT s."userName",
           s."userEmail"
      INTO v_name,
           v_email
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

--------------------------------------------------------------------------------
-- ORIGINAL: V44__admin_role_list_script_update.sql  (Flyway V44)
--------------------------------------------------------------------------------

-- ==========================================================
-- Update: reports.get_my_request_submissions_summary_by_email
-- Description:
--   * Admin users can view all submissions.
--   * Non-admin users can only view their own submissions.
-- ==========================================================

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
AS
$$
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
    s."submissionId";
$$;

-- ============================================================================
-- Migration: Create reports.pendingSubmissionSummaryView
-- Purpose  : View for pending approval submissions
-- ============================================================================

-- Drop the existing view if it exists
DROP VIEW IF EXISTS reports."pendingSubmissionSummaryView";

-- Create the view
CREATE OR REPLACE VIEW reports."pendingSubmissionSummaryView" AS
SELECT
    s."submissionId",
    s."formTemplateId",
    s."formTemplateTitle",
    s."formTemplateCode",
    s."formTemplateVersion",
    s."formTypeId",
    s."formTypeName",
    s."formTypeCode",
    s."submissionStatus",
    s."vendorId",
    s."vendorName",
    s."vendorCode",
    s."departmentId",
    s."departmentName",
    s."departmentCode",
    s."formSubmittedBy",
    s."formSubmittedByEmail",
    s."formSubmittedAt",
    s."contractStartDate",
    s."contractEndDate",
    s."budgetCurrency",
    s."budgetValue",
    s."fieldCount",
    s."formTemplateFieldCount",
    s."formFields",
    s."roleName",
    sh."approvalStatus",
    sh."roleId"
FROM reports."myRequestsSubmissionSummaryView" s
INNER JOIN workflow."submissionApprovals" sh
    ON sh."submissionId" = s."submissionId"
WHERE sh."approvalStatus" = 'pending';



-- ============================================================================
-- Migration: Update reports.get_pending_approval_submissions_by_email
-- Purpose  : Return pendingSubmissionSummaryView and allow Admin users to
--            view all pending approvals.
-- ============================================================================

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

CREATE OR REPLACE FUNCTION reports.get_pending_approval_submissions_by_email(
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
RETURNS SETOF reports."pendingSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports."pendingSubmissionSummaryView" s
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

    s."submissionId" IN
    (
        -----------------------------------------------------------------------
        -- Direct Approver
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND lower(up.email) = lower(p_email)

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND lower(up.email) = lower(p_email)

        UNION

        -----------------------------------------------------------------------
        -- Reporting Manager
        -----------------------------------------------------------------------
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

        -----------------------------------------------------------------------
        -- Role Only
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = FALSE
          AND sa."departmentId" IS NULL
          AND lower(up.email) = lower(p_email)

        UNION

        -----------------------------------------------------------------------
        -- Department + Role
        -----------------------------------------------------------------------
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
        AND s."contractStartDate" = p_contract_start_date
    )
    OR
    (
        p_contract_end_date IS NOT NULL
        AND s."contractStartDate" >= p_contract_start_date
        AND s."contractEndDate" <= p_contract_end_date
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
    p_organisation_name IS NULL
    OR trim(p_organisation_name) = ''
    OR s."vendorName" ILIKE '%' || trim(p_organisation_name) || '%'
)

AND
(
    p_department_name IS NULL
    OR trim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || trim(p_department_name) || '%'
    OR lower(trim(s."departmentCode")) = lower(trim(p_department_name))
)

ORDER BY
    s."formSubmittedAt" DESC,
    s."submissionId"

LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;

-- ============================================================================
-- Migration: Update reports.get_team_request_submissions_summary_by_email
-- Purpose  : Allow Admin users to view all team request submissions.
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
WHERE
(
    EXISTS (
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

    s."departmentId" IN (
        SELECT um."departmentId"
        FROM "userAccess"."userMappings" um
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE lower(up.email) = lower(p_email)
          AND um."isActive" = TRUE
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
-- Migration: Recreate reports.esignInitiatedSubmissionSummaryView
-- Purpose  : Show all eSign initiated submissions with approver email.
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

DROP VIEW IF EXISTS reports."esignInitiatedSubmissionSummaryView";

CREATE OR REPLACE VIEW reports."esignInitiatedSubmissionSummaryView" AS
SELECT
    s."submissionId",
    s."formTemplateId",
    s."formTemplateTitle",
    s."formTemplateCode",
    s."formTemplateVersion",
    s."formTypeId",
    s."formTypeName",
    s."formTypeCode",
    s."submissionStatus",
    s."vendorId",
    s."vendorName",
    s."vendorCode",
    s."departmentId",
    s."departmentName",
    s."departmentCode",
    s."formSubmittedBy",
    s."formSubmittedByEmail",
    s."formSubmittedAt",
    s."contractStartDate",
    s."contractEndDate",
    s."budgetCurrency",
    s."budgetValue",
    s."fieldCount",
    s."formTemplateFieldCount",
    s."formFields",
    s."roleName",
    sh."approvalStatus",
    sh."roleId",
    up.email AS "userEmail"
FROM reports."myRequestsSubmissionSummaryView" s
INNER JOIN workflow."submissionApprovals" sh
    ON s."submissionId" = sh."submissionId"
INNER JOIN "userAccess"."userProfiles" up
    ON up.id = sh."userId"
WHERE sh."approvalStatus" = 'esign-initiated';



-- ============================================================================
-- Migration: Update reports.get_esign_initiated_submissions_summary_by_email
-- Purpose  : Admin users can view all eSign initiated submissions.
-- ============================================================================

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
WHERE
(
    EXISTS (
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

    lower(v."userEmail") = lower(p_email)
)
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
-- Migration: Add counterValue to master.organisations
--            Add formSubmissionsCode to forms.formSubmissions
-- ============================================================================

-- Add counterValue column to organisations
ALTER TABLE master.organisations
ADD COLUMN IF NOT EXISTS "counterValue" INTEGER NOT NULL DEFAULT 0;

-- Add formSubmissionsCode column to formSubmissions
ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "formSubmissionsCode" VARCHAR(25);


-- ============================================================================
-- Migration: Seed E-Sign Notification Template Types
-- ============================================================================

INSERT INTO notifications."notificationTemplateTypes"
(
    name,
    code,
    description
)
VALUES
(
    'E-sign Invite',
    'esign_invite',
    'Sent when a signer is invited to sign via DocuSeal.'
),
(
    'E-sign Declined',
    'esign_declined',
    'Sent when a signer declines an e-sign request.'
),
(
    'E-sign Expired',
    'esign_expired',
    'Sent when an e-sign link expires.'
)
ON CONFLICT (code) DO NOTHING;

--------------------------------------------------------------------------------
-- ORIGINAL: V45__form_history_bug_fix.sql  (Flyway V45)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: Update forms.get_submission_audit_history
-- Description:
--   - Maps draft/submitted -> pending as 'initiated'
--   - Maps referback -> pending as 'reinitiated'
--   - Excludes submitted and pending statuses from the result
-- ============================================================================

DROP FUNCTION IF EXISTS forms.get_submission_audit_history(UUID);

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
AS
$$
SELECT x."sourceId",x.status,
case when x.status in ('completed','fullfilled') then '' else x."userName" end as "userName",
case when x.status in ('completed','fullfilled') then '' else x."userEmail" end as "userEmail",
x."updatedAt",x."Department",x."Role",x."Vendor"
FROM
(
    SELECT
        a."sourceId",

        CASE
            WHEN LAG(a.status) OVER
                 (
                     PARTITION BY a."sourceId"
                     ORDER BY a."updatedAt"
                 ) IN ('draft', 'submitted')
             AND a.status = 'pending'
            THEN 'initiated'

            WHEN LAG(a.status) OVER
                 (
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
        ''::VARCHAR AS "Role",
        o."organisationName" AS "Vendor"

    FROM forms."formSubmissionsHistory" a

    INNER JOIN "userAccess".departments d
        ON d.id = a."departmentId"

    INNER JOIN master.organisations o
        ON o.id = a."vendorId"

    WHERE a."sourceId" = p_source_id
) x
WHERE x.status NOT IN ('submitted', 'pending','referback','esign-initiated')
ORDER BY x."updatedAt";
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V46__form_history_reject_issue_fix.sql  (Flyway V46)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: Update forms.get_submission_audit_history
-- Description:
--   - Maps draft/submitted -> pending as 'initiated'
--   - Maps referback -> pending as 'reinitiated'
--   - Excludes submitted and pending statuses from the result
-- ============================================================================

DROP FUNCTION IF EXISTS forms.get_submission_audit_history(UUID);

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
AS
$$
SELECT x."sourceId",x.status,
case when x.status in ('completed','fullfilled') then '' else x."userName" end as "userName",
case when x.status in ('completed','fullfilled') then '' else x."userEmail" end as "userEmail",
x."updatedAt",x."Department",x."Role",x."Vendor"
FROM
(
    SELECT
        a."sourceId",

        CASE
            WHEN LAG(a.status) OVER
                 (
                     PARTITION BY a."sourceId"
                     ORDER BY a."updatedAt"
                 ) IN ('draft', 'submitted')
             AND a.status = 'pending'
            THEN 'initiated'

            WHEN LAG(a.status) OVER
                 (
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
        ''::VARCHAR AS "Role",
        o."organisationName" AS "Vendor"

    FROM forms."formSubmissionsHistory" a

    INNER JOIN "userAccess".departments d
        ON d.id = a."departmentId"

    INNER JOIN master.organisations o
        ON o.id = a."vendorId"

    WHERE a."sourceId" = p_source_id
) x
WHERE x.status NOT IN ('submitted', 'pending','referback','esign-initiated','rejected')
ORDER BY x."updatedAt";
$$;


-- ============================================================================
-- Migration: Update forms.get_submission_activity_history
-- Purpose  : Returns combined submission and approval activity history.
-- ============================================================================

DROP FUNCTION IF EXISTS forms.get_submission_activity_history(UUID);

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
    "Vendor" VARCHAR,
    "SortOrder" INT
)
LANGUAGE sql
STABLE
AS
$$

    -- Submission History
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        "Vendor",
        1 AS "SortOrder"
    FROM forms.get_submission_audit_history(p_submission_id)
    WHERE status NOT IN ('completed', 'fullfilled')

    UNION ALL

    -- Approval History
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        "Vendor",
        2 AS "SortOrder"
    FROM workflow.get_submission_approval_audit_history(p_submission_id)
    WHERE status IS NOT NULL

    UNION ALL

    -- Submission Completed/Fulfilled
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        "Vendor",
        3 AS "SortOrder"
    FROM forms.get_submission_audit_history(p_submission_id)
    WHERE status IN ('completed', 'fullfilled')

    ORDER BY
        "SortOrder",
        activity_on,
        "userName";

$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V47__unique_constraint_remove_subset.sql  (Flyway V47)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: Drop unique constraint from workflow.submissionApprovalsSubset
-- Purpose  : Allow multiple records for the same Submission and Workflow Level.
-- ============================================================================

ALTER TABLE workflow."submissionApprovalsSubset"
DROP CONSTRAINT IF EXISTS uq_submission_approval_subset;


-- ============================================================================
-- Migration: Update forms.get_submission_audit_history
-- Purpose  : Returns submission audit history with initiated/reinitiated
--            status mapping and hides user details for completed/fulfilled.
-- ============================================================================

DROP FUNCTION IF EXISTS forms.get_submission_audit_history(UUID);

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
AS
$$

SELECT
    x."sourceId",
    x.status,
    CASE
        WHEN x.status IN ('completed', 'fullfilled') THEN ''
        ELSE x."userName"
    END AS "userName",
    CASE
        WHEN x.status IN ('completed', 'fullfilled') THEN ''
        ELSE x."userEmail"
    END AS "userEmail",
    x."updatedAt",
    x."Department",
    x."Role",
    x."Vendor"
FROM
(
    SELECT
        a."sourceId",

        CASE
            WHEN LAG(a.status) OVER
            (
                PARTITION BY a."sourceId"
                ORDER BY a."updatedAt"
            ) IN ('draft', 'submitted')
            AND a.status = 'pending'
            THEN 'initiated'

            WHEN LAG(a.status) OVER
            (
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
        ''::VARCHAR AS "Role",
        o."organisationName" AS "Vendor"

    FROM forms."formSubmissionsHistory" a

    INNER JOIN "userAccess".departments d
        ON d.id = a."departmentId"

    INNER JOIN master.organisations o
        ON o.id = a."vendorId"

    WHERE a."sourceId" = p_source_id
) x
WHERE x.status NOT IN
(
    'submitted',
    'pending',
    'referback',
    'esign-initiated',
    'rejected'
)
ORDER BY
    x."updatedAt";

$$;


-- ============================================================================
-- Migration: Update forms.get_submission_activity_history
-- Purpose  : Returns combined submission and approval activity history.
-- ============================================================================

DROP FUNCTION IF EXISTS forms.get_submission_activity_history(UUID);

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
    "Vendor" VARCHAR,
    "SortOrder" INTEGER
)
LANGUAGE sql
STABLE
AS
$$

    -- Submission History
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        "Vendor",
        1 AS "SortOrder"
    FROM forms.get_submission_audit_history(p_submission_id)
    WHERE status NOT IN ('completed', 'fullfilled')

    UNION ALL

    -- Approval History
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        "Vendor",
        2 AS "SortOrder"
    FROM workflow.get_submission_approval_audit_history(p_submission_id)
    WHERE status IS NOT NULL

    UNION ALL

    -- Submission Completed/Fulfilled
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        "Vendor",
        3 AS "SortOrder"
    FROM forms.get_submission_audit_history(p_submission_id)
    WHERE status IN ('completed', 'fullfilled')

    ORDER BY
        activity_on ASC,
        "SortOrder" ASC;

$$;


-- ============================================================================
-- Migration: Update submissionApprovals approvalStatus check constraint
-- Purpose  : Replace 'reject' with 'rejected' in approvalStatus constraint.
-- ============================================================================

ALTER TABLE workflow."submissionApprovals"
DROP CONSTRAINT IF EXISTS "submissionApprovals_approvalStatus_check";

ALTER TABLE workflow."submissionApprovals"
ADD CONSTRAINT "submissionApprovals_approvalStatus_check"
CHECK (
    "approvalStatus" IN (
        'pending',
        'upcoming',
        'approved',
        'rejected',
        'referback',
        'esign-initiated'
    )
);


-- Drop existing constraint
ALTER TABLE workflow."submissionApprovalsSubset"
DROP CONSTRAINT IF EXISTS chk_submissionapproval_subset_status;

-- Recreate constraint
ALTER TABLE workflow."submissionApprovalsSubset"
ADD CONSTRAINT chk_submissionapproval_subset_status
CHECK (
    "approvalStatus" IN (
        'pending',
        'upcoming',
        'approved',
        'rejected',
        'referback',
        'esign-initiated'
    )
);

--------------------------------------------------------------------------------
-- ORIGINAL: V48__connectors_module.sql  (Flyway V48)
--------------------------------------------------------------------------------

-- ==========================================================
-- Connectors module — permissions only (UI is frontend mock)
-- ==========================================================

INSERT INTO "userAccess".modules
(
    "featureId",
    name,
    code,
    description,
    "order",
    "logoUrl",
    "pageUrl"
)
SELECT
    f.id,
    'Connectors',
    'connectors',
    'Configure notification channels and enterprise integrations (SAP, Oracle Fusion, Intra).',
    5,
    'LinkIcon',
    '/connectors'
FROM "userAccess".features f
WHERE f.code = 'settings'
  AND NOT EXISTS (
      SELECT 1 FROM "userAccess".modules m WHERE m.code = 'connectors'
  );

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
        ('View Connectors Page', 'view_connectors_page', 'View connector settings', 1),
        ('Add Connector Page', 'add_connectors_page', 'Create connectors', 2),
        ('Detailed Connector Page', 'detailed_connectors_page', 'Edit connector details', 3)
) AS v(name, code, description, ord)
WHERE m.code = 'connectors'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess".components c
      WHERE c.code = v.code
  );

--------------------------------------------------------------------------------
-- ORIGINAL: V49__list_page_fix_update.sql  (Flyway V49)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: Rename status value fullfilled -> executed
-- Purpose  : Fix typo in form submission status, notification template type,
--            check constraint, and related history functions.
-- ============================================================================

-- ============================================================================
-- Step 1: Drop status check constraint and disable history trigger
-- ============================================================================

ALTER TABLE forms."formSubmissions"
DROP CONSTRAINT IF EXISTS chk_formsubmissions_status;

ALTER TABLE forms."formSubmissions"
DISABLE TRIGGER trg_form_submissions_history;


-- ============================================================================
-- Step 2: Update existing data
-- ============================================================================

UPDATE forms."formSubmissions"
SET "status" = 'executed'
WHERE "status" = 'fullfilled';

UPDATE forms."formSubmissionsHistory"
SET "status" = 'executed'
WHERE "status" = 'fullfilled';

UPDATE notifications."notificationTemplateTypes"
SET
    name = 'Executed',
    code = 'executed',
    description = 'Sent when a process or workflow is executed'
WHERE code = 'fullfilled';


-- ============================================================================
-- Step 3: Recreate status check constraint with corrected value
-- ============================================================================

ALTER TABLE forms."formSubmissions"
ADD CONSTRAINT chk_formsubmissions_status
CHECK (
    "status" IN (
        'draft',
        'submitted',
        'pending',
        'approved',
        'rejected',
        'referback',
        'esign-initiated',
        'completed',
        'executed'
    )
);

ALTER TABLE forms."formSubmissions"
ENABLE TRIGGER trg_form_submissions_history;

-- ============================================================================
-- Step 4: Update approval audit history function to include approval comments.
-- ============================================================================

BEGIN;

DROP FUNCTION IF EXISTS workflow.get_submission_approval_audit_history(UUID);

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
    "Vendor" VARCHAR,
    comments TEXT
)
LANGUAGE sql
STABLE
AS
$$

SELECT
    x."sourceId",
    x."sourceType",
    x.status,
    x."userName",
    x."userEmail",
    x."updatedAt",
    x."Department",
    x."Role",
    x."Vendor",
    x.comments
FROM
(
    ----------------------------------------------------------------------
    -- Approval History
    ----------------------------------------------------------------------
    SELECT
        a."sourceId",
        a."sourceType",

        CASE
            -- Witness eSign Completed
            WHEN a."witnessEmail" IS NOT NULL
                 AND a."witnessSignCompletedAt" IS NOT NULL
            THEN 'witness esign-completed'

            -- Witness eSign Initiated
            WHEN a."witnessEmail" IS NOT NULL
                 AND a."witnessSignInitiatedAt" IS NOT NULL
            THEN 'witness esign-initiated'

            -- eSign Completed
            WHEN a."esignCompletedAt" IS NOT NULL
            THEN 'esign-completed'

            -- eSign Initiated
            WHEN a."esignInitiatedAt" IS NOT NULL
            THEN 'esign-initiated'

            ELSE a."approvalStatus"
        END AS status,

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
                 AND a."approvalStatus" IN ('approved', 'reject', 'referback')
                 AND COALESCE(BTRIM(a."userName"), '') <> ''
                 AND COALESCE(BTRIM(a."userEmail"), '') <> ''
            THEN 'Delegated User'

            ELSE r.name
        END AS "Role",

        o."organisationName" AS "Vendor",
        a.comments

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

    ----------------------------------------------------------------------
    -- Approval Subset History
    ----------------------------------------------------------------------
    SELECT
        a."sourceId",
        a."sourceType",

        CASE
            -- Witness eSign Completed
            WHEN a."witnessEmail" IS NOT NULL
                 AND a."witnessSignCompletedAt" IS NOT NULL
            THEN 'witness esign-completed'

            -- Witness eSign Initiated
            WHEN a."witnessEmail" IS NOT NULL
                 AND a."witnessSignInitiatedAt" IS NOT NULL
            THEN 'witness esign-initiated'

            -- eSign Completed
            WHEN a."esignCompletedAt" IS NOT NULL
            THEN 'esign-completed'

            -- eSign Initiated
            WHEN a."esignInitiatedAt" IS NOT NULL
            THEN 'esign-initiated'

            ELSE a."approvalStatus"
        END AS status,

        a."userName",
        a."userEmail",
        a."actionAt" AS "updatedAt",

        d.name AS "Department",

        r.name AS "Role",

        o."organisationName" AS "Vendor",
        a.comments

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

ORDER BY
    x."updatedAt",
    x."sourceId";

$$;

COMMIT;

-- ============================================================================
-- Step 5: Update forms.get_submission_audit_history
-- ============================================================================

DROP FUNCTION IF EXISTS forms.get_submission_audit_history(UUID);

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
AS
$$

SELECT
    x."sourceId",
    x.status,
    CASE
        WHEN x.status IN ('completed', 'executed') THEN ''
        ELSE x."userName"
    END AS "userName",
    CASE
        WHEN x.status IN ('completed', 'executed') THEN ''
        ELSE x."userEmail"
    END AS "userEmail",
    x."updatedAt",
    x."Department",
    x."Role",
    x."Vendor"
FROM
(
    SELECT
        a."sourceId",

        CASE
            WHEN LAG(a.status) OVER
            (
                PARTITION BY a."sourceId"
                ORDER BY a."updatedAt"
            ) IN ('draft', 'submitted')
            AND a.status = 'pending'
            THEN 'initiated'

            WHEN LAG(a.status) OVER
            (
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
        ''::VARCHAR AS "Role",
        o."organisationName" AS "Vendor"

    FROM forms."formSubmissionsHistory" a

    INNER JOIN "userAccess".departments d
        ON d.id = a."departmentId"

    INNER JOIN master.organisations o
        ON o.id = a."vendorId"

    WHERE a."sourceId" = p_source_id
) x
WHERE x.status NOT IN
(
    'submitted',
    'pending',
    'referback',
    'esign-initiated',
    'rejected'
)
ORDER BY
    x."updatedAt";

$$;


-- ============================================================================
-- Step 6: Update forms.get_submission_activity_history
-- ============================================================================

DROP FUNCTION IF EXISTS forms.get_submission_activity_history(UUID);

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
    "Vendor" VARCHAR,
    "SortOrder" INTEGER
)
LANGUAGE sql
STABLE
AS
$$

    -- Submission History
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        "Vendor",
        1 AS "SortOrder"
    FROM forms.get_submission_audit_history(p_submission_id)
    WHERE status NOT IN ('completed', 'executed')

    UNION ALL

    -- Approval History
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        "Vendor",
        2 AS "SortOrder"
    FROM workflow.get_submission_approval_audit_history(p_submission_id)
    WHERE status IS NOT NULL

    UNION ALL

    -- Submission Completed/Executed
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        "Vendor",
        3 AS "SortOrder"
    FROM forms.get_submission_audit_history(p_submission_id)
    WHERE status IN ('completed', 'executed')

    ORDER BY
        activity_on ASC,
        "SortOrder" ASC;

$$;

-- ============================================================================
-- Migration: Update reports.get_pending_approval_submissions_by_email
-- Purpose  : Prevent group approval requests from appearing in Pending
--            Approvals after the current user has already approved them.
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_pending_approval_submissions_by_email(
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

CREATE OR REPLACE FUNCTION reports.get_pending_approval_submissions_by_email(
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
RETURNS SETOF reports."pendingSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports."pendingSubmissionSummaryView" s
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

    s."submissionId" IN
    (
        -----------------------------------------------------------------------
        -- Direct Approver
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND lower(up.email) = lower(p_email)

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND lower(up.email) = lower(p_email)

        UNION

        -----------------------------------------------------------------------
        -- Reporting Manager
        -----------------------------------------------------------------------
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

        -----------------------------------------------------------------------
        -- Role Only
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = FALSE
          AND sa."departmentId" IS NULL
          AND lower(up.email) = lower(p_email)

        UNION
        
        --------------------------------------------------------------------
        -- Department + Role Approval
        --------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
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
        AND s."contractStartDate" = p_contract_start_date
    )
    OR
    (
        p_contract_end_date IS NOT NULL
        AND s."contractStartDate" >= p_contract_start_date
        AND s."contractEndDate" <= p_contract_end_date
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
    p_organisation_name IS NULL
    OR trim(p_organisation_name) = ''
    OR s."vendorName" ILIKE '%' || trim(p_organisation_name) || '%'
)

AND
(
    p_department_name IS NULL
    OR trim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || trim(p_department_name) || '%'
    OR lower(trim(s."departmentCode")) = lower(trim(p_department_name))
)

ORDER BY
    s."formSubmittedAt" DESC,
    s."submissionId"

LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;

-- ============================================================================
-- userAccess.userProfiles: delegate assignment columns
-- ============================================================================
ALTER TABLE "userAccess"."userProfiles"
ADD COLUMN IF NOT EXISTS "delegateUserId" UUID,
ADD COLUMN IF NOT EXISTS "delegateUserType" VARCHAR(20),
ADD COLUMN IF NOT EXISTS "delegateFrom" TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS "delegateTo" TIMESTAMPTZ;

ALTER TABLE "userAccess"."userProfiles"
DROP CONSTRAINT IF EXISTS chk_user_profiles_delegate_user_type;

ALTER TABLE "userAccess"."userProfiles"
ADD CONSTRAINT chk_user_profiles_delegate_user_type
CHECK (
    "delegateUserType" IS NULL
    OR "delegateUserType" IN ('until', 'always')
);

ALTER TABLE "userAccess"."userProfiles"
ADD CONSTRAINT fk_user_profiles_delegate_user
FOREIGN KEY ("delegateUserId")
REFERENCES "userAccess"."userProfiles"(id)
ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_user_profiles_delegate_user
ON "userAccess"."userProfiles" ("delegateUserId");


-- ============================================================================
-- forms.formSubmissionResponses: lookupOptionRef
-- ============================================================================

ALTER TABLE forms."formSubmissionResponses"
ADD COLUMN IF NOT EXISTS "lookupOptionRef" UUID;

CREATE INDEX IF NOT EXISTS idx_form_submission_responses_lookup_option
ON forms."formSubmissionResponses" ("lookupOptionRef");

ALTER TABLE forms."formSubmissionResponsesHistory"
ADD COLUMN IF NOT EXISTS "lookupOptionRef" UUID;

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
        "submissionId", "fieldId", "optionValueRef", "lookupOptionRef",
        "valueText", "valueNum", "valueBool", "valueDate", "valueTs",
        "dateFrom", "dateTo", "dialCode", "phoneNumber", "currencyCode",
        "valueAttachmentId",
        "createdAt", "updatedAt", "createdBy", "updatedBy",
        "userName", "userEmail"
    )
    VALUES
    (
        NEW.id, TG_OP, NOW(),
        NEW."submissionId", NEW."fieldId", NEW."optionValueRef", NEW."lookupOptionRef",
        NEW."valueText", NEW."valueNum", NEW."valueBool", NEW."valueDate", NEW."valueTs",
        NEW."dateFrom", NEW."dateTo", NEW."dialCode", NEW."phoneNumber", NEW."currencyCode",
        NEW."valueAttachmentId",
        NEW."createdAt", NEW."updatedAt", NEW."createdBy", NEW."updatedBy",
        v_name, v_email
    );

    RETURN NEW;
END;
$$;

-- ============================================================================
-- userAccess.roles: Delegate User
-- ============================================================================

INSERT INTO "userAccess".roles
(
    name,
    code,
    description
)
SELECT
    'Delegate User',
    'delegate_user',
    'Users acting as delegates on behalf of another user.'
WHERE NOT EXISTS (
    SELECT 1
    FROM "userAccess".roles
    WHERE code = 'delegate_user'
);
