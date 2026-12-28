-- V18__rfp_list_history_workflow.sql-- Theme: RFP list/status/history, workflow history-- Original Flyway range: V114 through V120 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V114__rfp_listpage_remove_proposal_flow.sql  (Flyway V114)
--------------------------------------------------------------------------------

-- ============================================================================
-- Remove proposalSubmissionId flow from RFP pending/approved list
-- Keep RFP list visibility based on workflow.submissionApprovals.rfpSubmissionId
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

DROP FUNCTION IF EXISTS reports.get_rfp_approvedrequest(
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

DROP VIEW IF EXISTS reports.pendingrfpsubmission;
DROP VIEW IF EXISTS reports.pendingrfpview;
DROP VIEW IF EXISTS reports.approvedrfpsubmission;
DROP VIEW IF EXISTS reports.approvedrfpview;

-- ============================================================================
-- Drop proposalSubmissionId path from workflow.submissionApprovals only
-- ============================================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_submission_approvals_proposal_submission'
          AND conrelid = 'workflow."submissionApprovals"'::regclass
    ) THEN
        ALTER TABLE workflow."submissionApprovals"
            DROP CONSTRAINT "fk_submission_approvals_proposal_submission";
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'uk_workflow_level_proposalsubmission'
          AND conrelid = 'workflow."submissionApprovals"'::regclass
    ) THEN
        ALTER TABLE workflow."submissionApprovals"
            DROP CONSTRAINT "uk_workflow_level_proposalsubmission";
    END IF;
END
$$;

DROP INDEX IF EXISTS workflow.idx_submission_approvals_proposal_submission;

ALTER TABLE workflow."submissionApprovals"
    DROP COLUMN IF EXISTS "proposalSubmissionId";

-- ============================================================================
-- RFP pending list: rfpSubmissionId only
-- ============================================================================

CREATE VIEW reports.pendingrfpview AS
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
  AND sa."approvalStatus" = 'pending';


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

-- ============================================================================
-- RFP approved list: rfpSubmissionId only
-- ============================================================================

CREATE VIEW reports.approvedrfpview AS
SELECT DISTINCT ON (s."rfpSubmissionId")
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
    sh."approvalStatus",
    sh."roleId",
    'rfp'::varchar AS "recordType"
FROM reports.myrfprequestssummaryview s
INNER JOIN workflow."submissionApprovalsHistory" sh
    ON sh."approvalStatus" = 'approved'
   AND sh."sourceType" = 'approval'
   AND sh."rfpSubmissionId" = s."rfpSubmissionId"
ORDER BY
    s."rfpSubmissionId",
    sh."historyAt" DESC,
    sh.id DESC;


CREATE OR REPLACE FUNCTION reports.get_rfp_approvedrequest(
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
RETURNS SETOF reports.approvedrfpview
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports.approvedrfpview s
INNER JOIN forms."formTemplates" ft
    ON ft.id = s."formTemplateId"
WHERE
s."rfpSubmissionId" IN
(
    -----------------------------------------------------------------------
    -- RFP Direct Approver (history)
    -----------------------------------------------------------------------
    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- RFP Delegate Approver (history)
    -----------------------------------------------------------------------
    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- RFP Reporting Manager (history)
    -----------------------------------------------------------------------
    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."isReportingManager" = TRUE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- RFP Delegate Approver - Reporting Manager (history)
    -----------------------------------------------------------------------
    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."isReportingManager" = TRUE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- RFP Role Only — anyone (history) / everyone|majority (subset)
    -----------------------------------------------------------------------
    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."rfpSubmissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."userId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NULL
      AND sas."isActive" = TRUE
      AND sas."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."rfpSubmissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."delegateUserId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NOT NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NULL
      AND sas."isActive" = TRUE
      AND sas."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- RFP Department + Role — anyone (history) / everyone|majority (subset)
    -----------------------------------------------------------------------
    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NOT NULL
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NOT NULL
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."rfpSubmissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."userId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NOT NULL
      AND sas."isActive" = TRUE
      AND sas."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."rfpSubmissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."delegateUserId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NOT NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NOT NULL
      AND sas."isActive" = TRUE
      AND sas."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)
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
    OR
    (
        p_form_template_id IS NULL
        AND ft.status = 'published'
    )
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
    OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
)

AND
(
    p_budget_value IS NULL
    OR s."budgetValue" = p_budget_value
)

AND
(
    p_department_name IS NULL
    OR btrim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
    OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
)

ORDER BY
    s."rfpSubmittedAt" DESC,
    s."rfpSubmissionId"

LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;

-- ============================================================================
-- ai.documents.submissionId
-- Mirrors forms.fileAttachments.sourceId for the linked fileAttachmentId.
-- (No FK to fileAttachments.sourceId — sourceId is not unique.)
-- ============================================================================

ALTER TABLE ai.documents
    ADD COLUMN IF NOT EXISTS "submissionId" UUID;

-- Backfill from the existing file attachment link
UPDATE ai.documents d
SET "submissionId" = fa."sourceId"
FROM forms."fileAttachments" fa
WHERE fa.id = d."fileAttachmentId"
  AND d."submissionId" IS NULL;

CREATE INDEX IF NOT EXISTS idx_ai_documents_submission_id
    ON ai.documents ("submissionId")
    WHERE "submissionId" IS NOT NULL;

--------------------------------------------------------------------------------
-- ORIGINAL: V115__remove_formtypes_evaluation.sql  (Flyway V115)
--------------------------------------------------------------------------------

BEGIN;

UPDATE forms."formTypes"
SET name = 'Proposals Evaluation'
WHERE code = 'proposals'
  AND name <> 'Proposals Evaluation';

DELETE FROM workflow."workflowLevelOptions"
WHERE "workflowLevelId" IN (
    SELECT id
    FROM workflow."workflowLevels"
    WHERE "workflowSetupId" IN (
        SELECT id
        FROM workflow."workflowSetups"
        WHERE "formTemplateId" IN (
            SELECT id
            FROM forms."formTemplates"
            WHERE "formTypeId" IN (
                SELECT id
                FROM forms."formTypes"
                WHERE code = 'evaluation'
            )
        )
    )
);

DELETE FROM workflow."workflowLevels"
WHERE "workflowSetupId" IN (
    SELECT id
    FROM workflow."workflowSetups"
    WHERE "formTemplateId" IN (
        SELECT id
        FROM forms."formTemplates"
        WHERE "formTypeId" IN (
            SELECT id
            FROM forms."formTypes"
            WHERE code = 'evaluation'
        )
    )
);

DELETE FROM workflow."workflowSetups"
WHERE "formTemplateId" IN (
    SELECT id
    FROM forms."formTemplates"
    WHERE "formTypeId" IN (
        SELECT id
        FROM forms."formTypes"
        WHERE code = 'evaluation'
    )
);

DELETE FROM forms."formTemplates"
WHERE "formTypeId" IN (
    SELECT id
    FROM forms."formTypes"
    WHERE code = 'evaluation'
);

DELETE FROM forms."formTypes"
WHERE code = 'evaluation';

COMMIT;


DO $$
BEGIN
    -- Set default only if it is not already 1024
    IF (
        SELECT column_default
        FROM information_schema.columns
        WHERE table_schema = 'ai'
          AND table_name = 'documents'
          AND column_name = 'embeddingDimensions'
    ) IS DISTINCT FROM '1024' THEN

        ALTER TABLE ai.documents
        ALTER COLUMN "embeddingDimensions" SET DEFAULT 1024;

    END IF;

    -- Change vector dimension only if it is not already vector(1024)
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'ai'
          AND table_name = 'documentChunks'
          AND column_name = 'embedding'
          AND udt_name = 'vector'
          AND character_maximum_length IS DISTINCT FROM 1024
    ) THEN

        ALTER TABLE ai."documentChunks"
        ALTER COLUMN "embedding" TYPE vector(1024);

    END IF;
END $$;


CREATE OR REPLACE FUNCTION forms.get_submission_activity_history(
    p_submission_id uuid
)
RETURNS TABLE(
    submissionid uuid,
    status character varying,
    "userName" character varying,
    "userEmail" character varying,
    activity_on timestamp with time zone,
    "Department" character varying,
    "Role" character varying,
    "Vendor" character varying,
    "SortOrder" integer
)
LANGUAGE sql
STABLE
AS $function$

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
    FROM workflow.get_submission_approval_history(p_submission_id)
    WHERE status IS NOT NULL

    UNION ALL

    -- Submission Completed/Executed
    SELECT
        submissionid,
        status,
        "userName",
        "userEmail",
        activity_on,
        "Department",
        "Role",
        "Vendor",
        "SortOrder"
    FROM (
        SELECT DISTINCT ON ("sourceId", status)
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
            "sourceId",
            status,
            "updatedAt" ASC
    ) completed_executed

    ORDER BY
        activity_on ASC,
        "SortOrder" ASC;

$function$;

--------------------------------------------------------------------------------
-- ORIGINAL: V116__add_pricing_criteria_toggle.sql  (Flyway V116)
--------------------------------------------------------------------------------

-- ==========================================================
-- Add Pricing Criteria Toggle to Proposal Submissions
-- ==========================================================

ALTER TABLE forms."proposalSubmissions"
ADD COLUMN IF NOT EXISTS "showPricingCriteria" BOOLEAN DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_proposal_submissions_pricing_criteria
ON forms."proposalSubmissions"("showPricingCriteria");

--------------------------------------------------------------------------------
-- ORIGINAL: V117__rfp_status_submitted.sql  (Flyway V117)
--------------------------------------------------------------------------------

-- Transient RFP status before pending approval (history initiated / reinitiated).

ALTER TYPE forms.rfp_status
ADD VALUE IF NOT EXISTS 'submitted'
AFTER 'draft';


CREATE OR REPLACE FUNCTION forms.get_rfp_submission_audit_history(
    p_source_id UUID
)
RETURNS TABLE(
    "sourceId" UUID,
    status VARCHAR,
    "userName" VARCHAR,
    "userEmail" VARCHAR,
    "updatedAt" TIMESTAMP WITHOUT TIME ZONE,
    "Department" VARCHAR,
    "Role" VARCHAR
)
LANGUAGE sql
AS $function$

WITH history AS
(
    SELECT
        a."sourceId",

        CASE
    WHEN (
        LAG(a."rfpStatus"::varchar) OVER
        (
            PARTITION BY a."sourceId"
            ORDER BY a."updatedAt"
        ) = 'refer back'
        OR LAG(a."rfpStatus"::varchar, 2) OVER
        (
            PARTITION BY a."sourceId"
            ORDER BY a."updatedAt"
        ) = 'refer back'
    )
     AND a."rfpStatus"::varchar = 'pending approval'
    THEN 'reinitiated'

    WHEN LAG(a."rfpStatus"::varchar) OVER
    (
        PARTITION BY a."sourceId"
        ORDER BY a."updatedAt"
    ) IN ('draft', 'submitted', 'open')
     AND a."rfpStatus"::varchar = 'pending approval'
    THEN 'initiated'

    ELSE a."rfpStatus"::varchar
END AS status,

        a."userName",
        a."userEmail",
        a."updatedAt",
        d.name AS "Department",
        ''::VARCHAR AS "Role"

    FROM forms."rfpSubmissionsHistory" a

    INNER JOIN "userAccess".departments d
        ON d.id = a."department"
    WHERE a."sourceId" = p_source_id
),

filtered AS
(
    SELECT h.*
    FROM history h
    WHERE h.status NOT IN
    (
        'submitted',
        'pending approval',
        'esign-initiated',
        'open'
    )
),

deduped AS
(
    SELECT
        h.*,

        LAG(h.status) OVER
        (
            PARTITION BY h."sourceId"
            ORDER BY h."updatedAt"
        ) AS prev_status,

        LAG(h."userEmail") OVER
        (
            PARTITION BY h."sourceId"
            ORDER BY h."updatedAt"
        ) AS prev_user_email

    FROM filtered h
)

SELECT
    d."sourceId",
    d.status,

    CASE
        WHEN d.status IN ('awarded', 'rejected', 'cancelled')
        THEN ''
        ELSE d."userName"
    END AS "userName",

    CASE
        WHEN d.status IN ('awarded', 'rejected', 'cancelled')
        THEN ''
        ELSE d."userEmail"
    END AS "userEmail",

    d."updatedAt",
    d."Department",
    d."Role"

FROM deduped d

WHERE NOT
(
    d.status = d.prev_status
    AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
)

AND d.status NOT IN ('refer back')

ORDER BY d."updatedAt";

$function$;

--------------------------------------------------------------------------------
-- ORIGINAL: V118__rfp_history_schema_update.sql  (Flyway V118)
--------------------------------------------------------------------------------



--------------------------------------------------------------------------------
-- ORIGINAL: V119__rfp_history_approval_changes.sql  (Flyway V119)
--------------------------------------------------------------------------------

ALTER TABLE workflow."submissionApprovalsHistory"
DROP COLUMN IF EXISTS "proposalSubmissionId";

ALTER TABLE workflow."submissionApprovalsHistory"
ADD COLUMN IF NOT EXISTS "isProposalEvaluation" BOOLEAN;


-- ============================================================================
-- Subset: store isProposalEvaluation on the vote row itself
-- ============================================================================

ALTER TABLE workflow."submissionApprovalsSubset"
    ADD COLUMN IF NOT EXISTS "isProposalEvaluation" BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_submission_approvals_subset_is_proposal_evaluation
    ON workflow."submissionApprovalsSubset" ("isProposalEvaluation")
    WHERE "isProposalEvaluation" = true;

CREATE OR REPLACE FUNCTION workflow.fn_submission_approvals_subset_history()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    v_actor UUID;
    v_name  VARCHAR(200);
    v_email VARCHAR(100);
BEGIN
    --------------------------------------------------------------------
    -- Resolve actor in priority:
    -- 1. Delegated approver
    -- 2. Actual approver
    -- 3. Updated By
    -- 4. Created By
    --------------------------------------------------------------------
    v_actor := COALESCE(
        NEW."delegateUserId",
        NEW."userId",
        NEW."updatedBy",
        NEW."createdBy"
    );

    SELECT
        s."userName",
        s."userEmail"
    INTO
        v_name,
        v_email
    FROM forms.resolve_user_audit_snapshot(v_actor) s;

    INSERT INTO workflow."submissionApprovalsHistory"
    (
        "sourceType",
        "sourceId",
        "actionType",
        "historyAt",
        "submissionId",
        "workflowLevelId",
        "departmentId",
        "roleId",
        "userId",
        "delegateUserId",
        "userName",
        "userEmail",
        "approvalStatus",
        "actionAt",
        comments,
        "slaExceedsAt",
        "isAutoApproved",
        "esignInitiatedAt",
        "esignCompletedAt",
        "witnessName",
        "witnessEmail",
        "witnessSignInitiatedAt",
        "witnessSignCompletedAt",
        "envelopeId",
        "envelopeStatus",
        "envelopsummary",
        "esignDocumentUrl",
        "slaEnabled",
        "slaDuration",
        "slaUnit",
        "slaAutoApproveEnabled",
        "slaEsclateToManager",
        "slaEsclateNotificationSent",
        "approveQuestionairePopup",
        "approveQuestionnaireFormTemplateId",
        "approvalNotificationToRequester",
        "approvalNotificationToNextApprover",
        "esignEnabled",
        "witnessEsignEnabled",
        "rejectCommentsRequired",
        "rejectQuestionnairePopup",
        "rejectQuestionnaireFormTemplateId",
        "referbackCommentsRequired",
        "referbackReinitiateFlow",
        "groupApprovalResolution",
        "isFinalApprover",
        "approveCommentsRequired",
        "isActive",
        "createdAt",
        "updatedAt",
        "createdBy",
        "updatedBy",
        "rfpSubmissionId",
        "isCompleteStep",
        "isProposalEvaluation"
    )
    VALUES
    (
        'subset',
        NEW.id,
        TG_OP,
        NOW(),
        NEW."submissionId",
        NEW."workflowLevelId",
        NEW."departmentId",
        NEW."roleId",
        NEW."userId",
        NEW."delegateUserId",
        v_name,
        v_email,
        NEW."approvalStatus",
        NEW."actionAt",
        NEW.comments,
        NEW."slaExceedsAt",
        NEW."isAutoApproved",
        NEW."esignInitiatedAt",
        NEW."esignCompletedAt",
        NEW."witnessName",
        NEW."witnessEmail",
        NEW."witnessSignInitiatedAt",
        NEW."witnessSignCompletedAt",
        NEW."envelopeId",
        NEW."envelopeStatus",
        NEW."envelopsummary",
        NEW."esignDocumentUrl",
        NEW."slaEnabled",
        NEW."slaDuration",
        NEW."slaUnit",
        NEW."slaAutoApproveEnabled",
        NEW."slaEsclateToManager",
        NEW."slaEsclateNotificationSent",
        NEW."approveQuestionairePopup",
        NEW."approveQuestionnaireFormTemplateId",
        NEW."approvalNotificationToRequester",
        NEW."approvalNotificationToNextApprover",
        NEW."esignEnabled",
        NEW."witnessEsignEnabled",
        NEW."rejectCommentsRequired",
        NEW."rejectQuestionnairePopup",
        NEW."rejectQuestionnaireFormTemplateId",
        NEW."referbackCommentsRequired",
        NEW."referbackReinitiateFlow",
        NULL,
        NULL,
        NULL,
        NEW."isActive",
        NEW."createdAt",
        NEW."updatedAt",
        NEW."createdBy",
        NEW."updatedBy",
        NEW."rfpSubmissionId",
        NEW."isCompleteStep",
        NEW."isProposalEvaluation"
    );

    RETURN NEW;
END;
$function$;


-- ============================================================================
-- Copy remaining submissionApprovals columns into history
-- Missed: levelOrder, delegateUserRootId, formTypeId, rfpSubmissionId,
--         isCompleteStep, isProposalEvaluation
-- ============================================================================

ALTER TABLE workflow."submissionApprovalsHistory"
    ADD COLUMN IF NOT EXISTS "levelOrder" INTEGER;

ALTER TABLE workflow."submissionApprovalsHistory"
    ADD COLUMN IF NOT EXISTS "delegateUserRootId" UUID;

ALTER TABLE workflow."submissionApprovalsHistory"
    ADD COLUMN IF NOT EXISTS "isProposalEvaluation" BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_submission_approvals_history_delegate_root_user
    ON workflow."submissionApprovalsHistory" ("delegateUserRootId");

CREATE OR REPLACE FUNCTION workflow.fn_submission_approvals_history()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_actor UUID;
    v_name  VARCHAR(200);
    v_email VARCHAR(100);
BEGIN
    --------------------------------------------------------------------
    -- Resolve actor in priority:
    -- 1. Delegated approver
    -- 2. Actual approver
    -- 3. Updated By
    -- 4. Created By
    --------------------------------------------------------------------
    v_actor := COALESCE(
        NEW."delegateUserId",
        NEW."userId",
        NEW."updatedBy",
        NEW."createdBy"
    );

    SELECT
        s."userName",
        s."userEmail"
    INTO
        v_name,
        v_email
    FROM forms.resolve_user_audit_snapshot(v_actor) s;

    INSERT INTO workflow."submissionApprovalsHistory"
    (
        "sourceType",
        "sourceId",
        "actionType",
        "historyAt",
        "submissionId",
        "workflowLevelId",
        "departmentId",
        "roleId",
        "userId",
        "delegateUserId",
        "delegateUserRootId",
        "isReportingManager",
        "userName",
        "userEmail",
        "approvalStatus",
        "actionAt",
        comments,
        "slaExceedsAt",
        "isAutoApproved",
        "esignInitiatedAt",
        "esignCompletedAt",
        "witnessName",
        "witnessEmail",
        "witnessSignInitiatedAt",
        "witnessSignCompletedAt",
        "envelopeId",
        "envelopeStatus",
        "envelopsummary",
        "esignDocumentUrl",
        "slaEnabled",
        "slaDuration",
        "slaUnit",
        "slaAutoApproveEnabled",
        "slaEsclateToManager",
        "slaEsclateNotificationSent",
        "approveQuestionairePopup",
        "approveQuestionnaireFormTemplateId",
        "approvalNotificationToRequester",
        "approvalNotificationToNextApprover",
        "esignEnabled",
        "witnessEsignEnabled",
        "rejectCommentsRequired",
        "rejectQuestionnairePopup",
        "rejectQuestionnaireFormTemplateId",
        "referbackCommentsRequired",
        "referbackReinitiateFlow",
        "groupApprovalResolution",
        "isFinalApprover",
        "approveCommentsRequired",
        "isActive",
        "createdAt",
        "updatedAt",
        "createdBy",
        "updatedBy",
        "levelOrder",
        "formTypeId",
        "rfpSubmissionId",
        "isCompleteStep",
        "isProposalEvaluation"
    )
    VALUES
    (
        'approval',
        NEW.id,
        TG_OP,
        NOW(),
        NEW."submissionId",
        NEW."workflowLevelId",
        NEW."departmentId",
        NEW."roleId",
        NEW."userId",
        NEW."delegateUserId",
        NEW."delegateUserRootId",
        NEW."isReportingManager",
        v_name,
        v_email,
        NEW."approvalStatus",
        NEW."actionAt",
        NEW.comments,
        NEW."slaExceedsAt",
        NEW."isAutoApproved",
        NEW."esignInitiatedAt",
        NEW."esignCompletedAt",
        NEW."witnessName",
        NEW."witnessEmail",
        NEW."witnessSignInitiatedAt",
        NEW."witnessSignCompletedAt",
        NEW."envelopeId",
        NEW."envelopeStatus",
        NEW."envelopsummary",
        NEW."esignDocumentUrl",
        NEW."slaEnabled",
        NEW."slaDuration",
        NEW."slaUnit",
        NEW."slaAutoApproveEnabled",
        NEW."slaEsclateToManager",
        NEW."slaEsclateNotificationSent",
        NEW."approveQuestionairePopup",
        NEW."approveQuestionnaireFormTemplateId",
        NEW."approvalNotificationToRequester",
        NEW."approvalNotificationToNextApprover",
        NEW."esignEnabled",
        NEW."witnessEsignEnabled",
        NEW."rejectCommentsRequired",
        NEW."rejectQuestionnairePopup",
        NEW."rejectQuestionnaireFormTemplateId",
        NEW."referbackCommentsRequired",
        NEW."referbackReinitiateFlow",
        NEW."groupApprovalResolution",
        NEW."isFinalApprover",
        NEW."approveCommentsRequired",
        NEW."isActive",
        NEW."createdAt",
        NEW."updatedAt",
        NEW."createdBy",
        NEW."updatedBy",
        NEW."levelOrder",
        NEW."formTypeId",
        NEW."rfpSubmissionId",
        NEW."isCompleteStep",
        NEW."isProposalEvaluation"
    );

    RETURN NEW;
END;
$function$;


-- Link a contract (formSubmissions) back to the source RFP

ALTER TABLE forms."formSubmissions"
    ADD COLUMN IF NOT EXISTS "rfpSubmissionId" UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_form_submissions_rfp_submission'
          AND conrelid = 'forms."formSubmissions"'::regclass
    ) THEN
        ALTER TABLE forms."formSubmissions"
            ADD CONSTRAINT "fk_form_submissions_rfp_submission"
            FOREIGN KEY ("rfpSubmissionId")
            REFERENCES forms."rfpSubmissions"(id)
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
        WHERE conname = 'uq_form_submissions_rfp_submission'
          AND conrelid = 'forms."formSubmissions"'::regclass
    ) THEN
        ALTER TABLE forms."formSubmissions"
            ADD CONSTRAINT uq_form_submissions_rfp_submission
            UNIQUE ("rfpSubmissionId");
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_form_submissions_rfp_submission
    ON forms."formSubmissions" ("rfpSubmissionId");



-- Lifecycle dates on proposal submissions + copy missed columns into history

ALTER TABLE forms."proposalSubmissions"
    ADD COLUMN IF NOT EXISTS "withdrawDate" DATE;

ALTER TABLE forms."proposalSubmissions"
    ADD COLUMN IF NOT EXISTS "submittedDate" DATE;

ALTER TABLE forms."proposalSubmissions"
    ADD COLUMN IF NOT EXISTS "declinedDate" DATE;

ALTER TABLE forms."proposalSubmissionsHistory"
    ADD COLUMN IF NOT EXISTS "withdrawReason" TEXT;

ALTER TABLE forms."proposalSubmissionsHistory"
    ADD COLUMN IF NOT EXISTS "withdrawDate" DATE;

ALTER TABLE forms."proposalSubmissionsHistory"
    ADD COLUMN IF NOT EXISTS "submittedDate" DATE;

ALTER TABLE forms."proposalSubmissionsHistory"
    ADD COLUMN IF NOT EXISTS "declinedDate" DATE;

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
        "withdrawReason", "withdrawDate", "submittedDate", "declinedDate",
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
        NEW."withdrawReason", NEW."withdrawDate", NEW."submittedDate", NEW."declinedDate",
        NEW."createdBy", NEW."updatedBy", NEW."createdAt", NEW."updatedAt",
        v_name, v_email
    );

    RETURN NEW;
END;
$function$;


-- RFP audit timeline: initiated from draft only; hide preaward approval

CREATE OR REPLACE FUNCTION forms.get_rfp_submission_audit_history(p_source_id uuid)
 RETURNS TABLE("sourceId" uuid, status character varying, "userName" character varying, "userEmail" character varying, "updatedAt" timestamp without time zone, "Department" character varying, "Role" character varying)
 LANGUAGE sql
AS $function$

WITH history AS
(
    SELECT
        a."sourceId",

        CASE
            WHEN LAG(a."rfpStatus"::varchar) OVER
            (
                PARTITION BY a."sourceId"
                ORDER BY a."updatedAt"
            ) IN ('draft','submitted')
             AND a."rfpStatus"::varchar = 'pending approval'
            THEN 'initiated'

            WHEN LAG(a."rfpStatus"::varchar) OVER
            (
                PARTITION BY a."sourceId"
                ORDER BY a."updatedAt"
            ) = 'refer back'
             AND a."rfpStatus"::varchar = 'pending approval'
            THEN 'reinitiated'
			
			WHEN a."rfpStatus" ='open' THEN 'vendor initiated'
			WHEN a."rfpStatus" ='closed' THEN 'vendor proposals submitted'
            ELSE a."rfpStatus"::varchar
        END AS status,

        a."userName",
        a."userEmail",
        a."updatedAt",
        d.name AS "Department",
        ''::VARCHAR AS "Role"

    FROM forms."rfpSubmissionsHistory" a

    INNER JOIN "userAccess".departments d
        ON d.id = a."department"
    WHERE a."sourceId" = p_source_id
),

filtered AS
(
    SELECT h.*
    FROM history h
    WHERE h.status NOT IN
    (
        'submitted',
        'pending approval',
        'esign-initiated',
        'preaward approval'
    )
),

deduped AS
(
    SELECT
        h.*,

        LAG(h.status) OVER
        (
            PARTITION BY h."sourceId"
            ORDER BY h."updatedAt"
        ) AS prev_status,

        LAG(h."userEmail") OVER
        (
            PARTITION BY h."sourceId"
            ORDER BY h."updatedAt"
        ) AS prev_user_email

    FROM filtered h
)

SELECT
    d."sourceId",
    d.status,

    CASE
        WHEN d.status IN ('awarded', 'rejected', 'cancelled')
        THEN ''
        ELSE d."userName"
    END AS "userName",

    CASE
        WHEN d.status IN ('awarded', 'rejected', 'cancelled')
        THEN ''
        ELSE d."userEmail"
    END AS "userEmail",

    d."updatedAt",
    d."Department",
    d."Role"

FROM deduped d

WHERE NOT
(
    d.status = d.prev_status
    AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
)

AND d.status NOT IN ('refer back')

ORDER BY d."updatedAt";

$function$;


ALTER TYPE forms.rfp_status
ADD VALUE IF NOT EXISTS 'submitted'
AFTER 'draft';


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
    'RFP Cancelled',
    'rfp_cancelled',
    'Sent when RFP cancelled by final evaluator.',
    '"{{user_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{reason}}", "{{action_link}}"',
    TRUE
),
(
    'RFP Cancelled To Vendor',
    'rfp_cancelled_to_vendor',
    'Sent to vendor when RFP cancelled by final evaluator.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{reason}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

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
        'rfp_cancelled',
        'RFP Cancelled Template',
        'RFP cancelled – {{rfp_number}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">RFP {{rfp_name}} ({{rfp_number}}) has been cancelled by the final evaluator.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Reason: {{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'rfp_cancelled_to_vendor',
        'RFP Cancelled To Vendor Template',
        'RFP cancelled – {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">We would like to inform you that RFP {{rfp_name}} ({{rfp_number}}) has been cancelled.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Reason: {{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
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


DELETE FROM notifications."notificationTemplates" nt
WHERE nt."templateTypeId" IN (
    SELECT id
    FROM notifications."notificationTemplateTypes"
    WHERE code = 'rfp_cancelled_to_vendor'
);

DELETE FROM notifications."notificationTemplateTypes"
WHERE code = 'rfp_cancelled_to_vendor';


ALTER TABLE workflow."submissionApprovalsHistory"
ADD COLUMN IF NOT EXISTS "isProposalEvaluation" BOOLEAN NOT NULL DEFAULT FALSE;

DROP FUNCTION IF EXISTS workflow.get_rfp_submission_approval_history(uuid);

CREATE OR REPLACE FUNCTION workflow.get_rfp_submission_approval_history(p_submission_id uuid)
 RETURNS TABLE(
    "sourceId" uuid,
    status character varying,
    "userName" character varying,
    "userEmail" character varying,
    "updatedAt" timestamp with time zone,
    "Department" character varying,
    "Role" character varying,
    "Vendor" character varying,
    comments text,
    "workflowLevelId" uuid,
    "isProposalEvaluation" boolean
)
 LANGUAGE sql
 STABLE
AS $function$

  WITH history AS
(
    SELECT
        "sourceId",
        "sourceType",
        status,
        "userName",
        "userEmail",
        "updatedAt",
        "Department",
        "Role",
        "Vendor",
        comments,
        "workflowLevelId",
		"isProposalEvaluation"
    FROM
    (
        SELECT DISTINCT
            x."sourceId",
            x."sourceType",
            x.status,
            case 
	        when x."delegateUserId" is not null then concat(x."userName",' onbehalf ',x."onbehalfName")
            when x."isCompleteStep" is true then concat(x."userName",' Acted As Admin')
            else x."userName" end "userName",
            case when x."delegateUserId" is not null then concat(x."userEmail",' onbehalf ',x."onbehalfEmail")
            else x."userEmail" end "userEmail",
            x."updatedAt",
            x."Department",
            case when x.status in ('witness esign-initiated','witness esign-completed') then 'Witness' 
			when x."delegateUserId" is not null then 'Delegated'
			else x."Role" end "Role",
            x."Vendor",
            x.comments,
            x."esignInitiatedAt",
            x."esignCompletedAt",
            x."witnessSignInitiatedAt",
            x."witnessSignCompletedAt",
            x."witnessName",
            x."witnessEmail",
            RANK() OVER
            (
                PARTITION BY
                    x."sourceId",
                    x."sourceType",
                    x.status,
                    x."updatedAt"
                ORDER BY
                    x."updatedAt" DESC,
                    x."workflowLevelId",
                    x."userEmail"
            ) AS "rankOrder",
            x."workflowLevelId",
			x."delegateUserId",
			x."onbehalfEmail",
			x."onbehalfName",
			x."isCompleteStep",
			x."isProposalEvaluation"
        FROM
        (
            ----------------------------------------------------------------------
            -- Approval (anyone) — non-eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'rejected' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'referback' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL	
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
					WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL	
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessName"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessName"
                    ELSE a."userName"
                END AS "userName",
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessEmail"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessEmail"
                    ELSE a."userEmail"
                END AS "userEmail",
                a."actionAt" AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                o."organisationName" AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName",
				a."isCompleteStep",
				a."isProposalEvaluation"
            FROM workflow."submissionApprovalsHistory" a
            INNER JOIN workflow."submissionApprovals" b
                ON a."sourceId" = b.id
               AND a."sourceType" = 'approval'
            LEFT JOIN forms."rfpSubmissions" rf
                ON rf.id = a."rfpSubmissionId"
            LEFT JOIN master.organisations o
                ON o.id IS NULL
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'approval'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."rfpSubmissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NULL
              AND a."actionAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Approval (anyone) — eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL	
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessName"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessName"
                    ELSE a."userName"
                END AS "userName",
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessEmail"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessEmail"
                    ELSE a."userEmail"
                END AS "userEmail",
                CASE
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN a."witnessSignCompletedAt"
					WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL	
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN a."esignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN a."witnessSignInitiatedAt"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN a."esignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN a."esignInitiatedAt"
                    ELSE a."actionAt"
                END AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                NULL::character varying AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName",
				a."isCompleteStep",
				a."isProposalEvaluation"
            FROM workflow."submissionApprovalsHistory" a
            INNER JOIN workflow."submissionApprovals" b
                ON a."sourceId" = b.id
               AND a."sourceType" = 'approval'
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'approval'
              AND a."approvalStatus" IN ('esign-initiated', 'approved')
              AND a."rfpSubmissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Subset — non-eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'rejected' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'referback' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL	
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessName"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessName"
                    ELSE a."userName"
                END AS "userName",
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessEmail"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessEmail"
                    ELSE a."userEmail"
                END AS "userEmail",
                a."actionAt" AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                NULL::character varying AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName",
				a."isCompleteStep",
				a."isProposalEvaluation"
            FROM workflow."submissionApprovalsHistory" a
            LEFT JOIN workflow."submissionApprovalsSubset" b
                ON a."sourceId" = b.id
               AND a."sourceType" = 'subset'
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'subset'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."rfpSubmissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NULL
              AND a."actionAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Subset — eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'rejected' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'referback' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL	
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessName"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessName"
                    ELSE a."userName"
                END AS "userName",
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessEmail"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessEmail"
                    ELSE a."userEmail"
                END AS "userEmail",
                CASE
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN a."witnessSignCompletedAt"
					WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL	
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN a."esignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN a."witnessSignInitiatedAt"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN a."esignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN a."esignInitiatedAt"
                    ELSE a."actionAt"
                END AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                NULL::character varying AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName",
				a."isCompleteStep",
				a."isProposalEvaluation"
            FROM workflow."submissionApprovalsHistory" a
            LEFT JOIN workflow."submissionApprovalsSubset" b
                ON a."sourceId" = b.id
               AND a."sourceType" = 'subset'
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'subset'
              AND a."approvalStatus" IN ('esign-initiated', 'approved')
              AND a."rfpSubmissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NOT NULL
        ) x
        ORDER BY
            x."updatedAt",
            x."sourceId"
    ) ranked
    WHERE ranked."rankOrder" = 1
),
deduped AS
(
    SELECT
        h."sourceId",
        h."sourceType",
        h.status,
        h."userName",
        h."userEmail",
        h."updatedAt",
        h."Department",
        h."Role",
        h."Vendor",
        h.comments,
        h."workflowLevelId",
        h."isProposalEvaluation",
        LAG(h.status) OVER wnd AS prev_status,
        LAG(h."userEmail") OVER wnd AS prev_user_email,
        LAG(h."workflowLevelId") OVER wnd AS prev_workflow_level,
        LAG(h."sourceType") OVER wnd AS prev_source_type
    FROM history h
    WINDOW wnd AS
    (
        ORDER BY
            h."updatedAt",
            h."workflowLevelId",
            h."sourceType",
            h."sourceId"
    )
)
SELECT
    d."sourceId",
    d.status,
    d."userName",
    d."userEmail",
    d."updatedAt",
    d."Department",
    d."Role",
    d."Vendor",
    d.comments,
    d."workflowLevelId",
    d."isProposalEvaluation"
FROM deduped d
WHERE NOT
(
    d.status = d.prev_status
    AND d."sourceType" = d.prev_source_type
    AND d."workflowLevelId" IS NOT DISTINCT FROM d.prev_workflow_level
    AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
)
ORDER BY
    d."updatedAt",
    d."sourceId";
$function$
;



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
        'under evaluation'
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
        'vendor initiated',
        'vendor proposals submitted'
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

$function$;

--------------------------------------------------------------------------------
-- ORIGINAL: V120__workflow_history_fix.sql  (Flyway V120)
--------------------------------------------------------------------------------

-- DROP FUNCTION workflow.get_submission_approval_history(uuid);

CREATE OR REPLACE FUNCTION workflow.get_submission_approval_history(p_submission_id uuid)
 RETURNS TABLE("sourceId" uuid, status character varying, "userName" character varying, "userEmail" character varying, "updatedAt" timestamp with time zone, "Department" character varying, "Role" character varying, "Vendor" character varying, comments text)
 LANGUAGE sql
 STABLE
AS $function$

  WITH history AS
(
    SELECT
        "sourceId",
        "sourceType",
        status,
        "userName",
        "userEmail",
        "updatedAt",
        "Department",
        "Role",
        "Vendor",
        comments,
        "workflowLevelId"
    FROM
    (
        SELECT DISTINCT
            x."sourceId",
            x."sourceType",
            x.status,
            case 
	        when x."delegateUserId" is not null then concat(x."userName",' onbehalf ',x."onbehalfName")
            when x."isCompleteStep" is true then concat(x."userName",' Acted As Admin')
            else x."userName" end "userName",
            case when x."delegateUserId" is not null then concat(x."userEmail",' onbehalf ',x."onbehalfEmail")
            else x."userEmail" end "userEmail",
            x."updatedAt",
            x."Department",
            case when x.status in ('witness esign-initiated','witness esign-completed') then 'Witness' 
			when x."delegateUserId" is not null then 'Delegated'
			else x."Role" end "Role",
            x."Vendor",
            x.comments,
            x."esignInitiatedAt",
            x."esignCompletedAt",
            x."witnessSignInitiatedAt",
            x."witnessSignCompletedAt",
            x."witnessName",
            x."witnessEmail",
            RANK() OVER
            (
                PARTITION BY
                    x."sourceId",
                    x."sourceType",
                    x.status,
                    x."updatedAt"
                ORDER BY
                    x."updatedAt" DESC,
                    x."workflowLevelId",
                    x."userEmail"
            ) AS "rankOrder",
            x."workflowLevelId",
			x."delegateUserId",
			x."onbehalfEmail",
			x."onbehalfName",
			x."isCompleteStep"
        FROM
        (
            ----------------------------------------------------------------------
            -- Approval (anyone) — non-eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'rejected' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'referback' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL	
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
					WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL	
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessName"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessName"
                    ELSE a."userName"
                END AS "userName",
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessEmail"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessEmail"
                    ELSE a."userEmail"
                END AS "userEmail",
                a."actionAt" AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                o."organisationName" AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName",
				a."isCompleteStep"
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
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'approval'
              -- AND a."groupApprovalResolution" = 'anyone'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."submissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NULL
              AND a."actionAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Approval (anyone) — eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL	
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessName"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessName"
                    ELSE a."userName"
                END AS "userName",
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessEmail"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessEmail"
                    ELSE a."userEmail"
                END AS "userEmail",
                CASE
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN a."witnessSignCompletedAt"
					WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL	
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN a."esignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN a."witnessSignInitiatedAt"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN a."esignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN a."esignInitiatedAt"
                    ELSE a."actionAt"
                END AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                o."organisationName" AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName",
				a."isCompleteStep"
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
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'approval'
              -- AND a."groupApprovalResolution" = 'anyone'
              AND a."approvalStatus" IN ('esign-initiated', 'approved')
              AND a."submissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Subset — non-eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'rejected' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'referback' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL	
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessName"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessName"
                    ELSE a."userName"
                END AS "userName",
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessEmail"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessEmail"
                    ELSE a."userEmail"
                END AS "userEmail",
                a."actionAt" AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                o."organisationName" AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName",
				a."isCompleteStep"
            FROM workflow."submissionApprovalsHistory" a
            LEFT JOIN workflow."submissionApprovalsSubset" b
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
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'subset'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."submissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NULL
              AND a."actionAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Subset — eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'rejected' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'referback' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL	
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessName"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessName"
                    ELSE a."userName"
                END AS "userName",
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessEmail"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessEmail"
                    ELSE a."userEmail"
                END AS "userEmail",
                CASE
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN a."witnessSignCompletedAt"
					WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL	
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN a."esignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN a."witnessSignInitiatedAt"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN a."esignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN a."esignInitiatedAt"
                    ELSE a."actionAt"
                END AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                o."organisationName" AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName",
				a."isCompleteStep"
            FROM workflow."submissionApprovalsHistory" a
            LEFT JOIN workflow."submissionApprovalsSubset" b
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
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'subset'
              AND a."approvalStatus" IN ('esign-initiated', 'approved')
              AND a."submissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NOT NULL
        ) x
        ORDER BY
            x."updatedAt",
            x."sourceId"
    ) ranked
    WHERE ranked."rankOrder" = 1
),
deduped AS
(
    SELECT
        h."sourceId",
        h."sourceType",
        h.status,
        h."userName",
        h."userEmail",
        h."updatedAt",
        h."Department",
        h."Role",
        h."Vendor",
        h.comments,
        h."workflowLevelId",
        LAG(h.status) OVER wnd AS prev_status,
        LAG(h."userEmail") OVER wnd AS prev_user_email,
        LAG(h."workflowLevelId") OVER wnd AS prev_workflow_level,
        LAG(h."sourceType") OVER wnd AS prev_source_type
    FROM history h
    WINDOW wnd AS
    (
        ORDER BY
            h."updatedAt",
            h."workflowLevelId",
            h."sourceType",
            h."sourceId"
    )
)
SELECT
    d."sourceId",
    d.status,
    d."userName",
    d."userEmail",
    d."updatedAt",
    d."Department",
    d."Role",
    d."Vendor",
    d.comments
FROM deduped d
WHERE NOT
(
    d.status = d.prev_status
    AND d."sourceType" = d.prev_source_type
    AND d."workflowLevelId" IS NOT DISTINCT FROM d.prev_workflow_level
    AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
)
AND NOT
(
    d.status = 'approved'
    AND d.prev_status = 'esign-completed'
)
AND NOT
(
    d.status = 'approved'
    AND d.prev_status = 'approved'
    AND d."sourceType" = 'approval'
    AND d.prev_source_type = 'subset'
    AND d."workflowLevelId" IS NOT DISTINCT FROM d.prev_workflow_level
)
ORDER BY
    d."updatedAt",
    d."sourceId";
$function$
;
