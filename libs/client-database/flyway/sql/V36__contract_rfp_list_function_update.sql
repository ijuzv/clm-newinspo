-- Team Request, Approved, and eSign Initiated lists.
-- Same paging change as V35 (My Request) and V36 (Pending Approval).
--
-- Changed from the old versions:
--   * Return is no longer SETOF the view. It is the view columns plus "_total".
--     CREATE OR REPLACE cannot change a return type, so each old function is dropped.
--   * p_budget_min and p_budget_max are new. They sit before the page arguments.
--   * p_page_size default was 20. NULL now means no limit.
--   * A start date alone used to mean that exact day, and a range applied only
--     when both dates were sent. Each date is now its own check.
--   * Work order was filter, sort, then LIMIT. It is now filter, DISTINCT,
--     count into "_total", sort, then LIMIT.
--
-- Unchanged: who can see a row; template rules; exact p_budget_value;
-- currency, vendor-name, and department checks.

DROP FUNCTION IF EXISTS reports.get_team_request_submissions_summary_by_email(
    character varying, uuid, integer, date, date,
    character varying, numeric, character varying, character varying,
    integer, integer
);

CREATE FUNCTION reports.get_team_request_submissions_summary_by_email(
    p_email character varying,
    p_form_template_id uuid DEFAULT NULL::uuid,
    p_form_template_version integer DEFAULT NULL::integer,
    p_contract_start_date date DEFAULT NULL::date,
    p_contract_end_date date DEFAULT NULL::date,
    p_budget_currency character varying DEFAULT NULL::character varying,
    p_budget_value numeric DEFAULT NULL::numeric,
    p_organisation_name character varying DEFAULT NULL::character varying,
    p_department_name character varying DEFAULT NULL::character varying,
    p_budget_min numeric DEFAULT NULL::numeric,
    p_budget_max numeric DEFAULT NULL::numeric,
    p_page_number integer DEFAULT 1,
    p_page_size integer DEFAULT NULL::integer
)
RETURNS TABLE (
    "submissionId" uuid,
    "formSubmissionsCode" character varying,
    "formTemplateId" uuid,
    "formTemplateTitle" character varying,
    "formTemplateCode" character varying,
    "formTemplateVersion" integer,
    "formTypeId" uuid,
    "formTypeName" character varying,
    "formTypeCode" character varying,
    "submissionStatus" character varying,
    "vendorId" uuid,
    "vendorName" character varying,
    "vendorCode" character varying,
    "departmentId" uuid,
    "departmentName" character varying,
    "departmentCode" character varying,
    "formSubmittedBy" text,
    "formSubmittedByEmail" text,
    "formSubmittedAt" timestamp with time zone,
    "contractStartDate" date,
    "contractEndDate" date,
    "budgetCurrency" text,
    "budgetValue" numeric,
    "fieldCount" bigint,
    "formTemplateFieldCount" integer,
    "formFields" jsonb,
    "roleName" character varying,
    "contractName" text,
    "_total" integer
)
LANGUAGE sql
STABLE
AS $function$
SELECT
    d."submissionId",
    d."formSubmissionsCode",
    d."formTemplateId",
    d."formTemplateTitle",
    d."formTemplateCode",
    d."formTemplateVersion",
    d."formTypeId",
    d."formTypeName",
    d."formTypeCode",
    d."submissionStatus",
    d."vendorId",
    d."vendorName",
    d."vendorCode",
    d."departmentId",
    d."departmentName",
    d."departmentCode",
    d."formSubmittedBy",
    d."formSubmittedByEmail",
    d."formSubmittedAt",
    d."contractStartDate",
    d."contractEndDate",
    d."budgetCurrency",
    d."budgetValue",
    d."fieldCount",
    d."formTemplateFieldCount",
    d."formFields",
    d."roleName",
    d."contractName",
    COUNT(*) OVER ()::integer AS "_total"
FROM (
    SELECT DISTINCT
        s."submissionId",
        s."formSubmissionsCode",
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
        s."contractName"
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
              AND lower(r.code) = 'admin'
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
          OR s."contractStartDate" >= p_contract_start_date
    )
    AND (
          p_contract_end_date IS NULL
          OR s."contractEndDate" <= p_contract_end_date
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
          p_budget_min IS NULL
          OR s."budgetValue" >= p_budget_min
    )
    AND (
          p_budget_max IS NULL
          OR s."budgetValue" <= p_budget_max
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
) d
ORDER BY
    d."formSubmittedAt" DESC,
    d."submissionId"
LIMIT p_page_size
OFFSET CASE
    WHEN p_page_size IS NULL THEN 0
    ELSE (COALESCE(p_page_number, 1) - 1) * p_page_size
END;
$function$;

DROP FUNCTION IF EXISTS reports.get_approved_request_submissions_summary_by_email(
    character varying, uuid, integer, date, date,
    character varying, numeric, character varying, character varying,
    integer, integer
);

CREATE FUNCTION reports.get_approved_request_submissions_summary_by_email(
    p_email character varying,
    p_form_template_id uuid DEFAULT NULL::uuid,
    p_form_template_version integer DEFAULT NULL::integer,
    p_contract_start_date date DEFAULT NULL::date,
    p_contract_end_date date DEFAULT NULL::date,
    p_budget_currency character varying DEFAULT NULL::character varying,
    p_budget_value numeric DEFAULT NULL::numeric,
    p_organisation_name character varying DEFAULT NULL::character varying,
    p_department_name character varying DEFAULT NULL::character varying,
    p_budget_min numeric DEFAULT NULL::numeric,
    p_budget_max numeric DEFAULT NULL::numeric,
    p_page_number integer DEFAULT 1,
    p_page_size integer DEFAULT NULL::integer
)
RETURNS TABLE (
    "submissionId" uuid,
    "formSubmissionsCode" character varying,
    "formTemplateId" uuid,
    "formTemplateTitle" character varying,
    "formTemplateCode" character varying,
    "formTemplateVersion" integer,
    "formTypeId" uuid,
    "formTypeName" character varying,
    "formTypeCode" character varying,
    "submissionStatus" character varying,
    "vendorId" uuid,
    "vendorName" character varying,
    "vendorCode" character varying,
    "departmentId" uuid,
    "departmentName" character varying,
    "departmentCode" character varying,
    "formSubmittedBy" text,
    "formSubmittedByEmail" text,
    "formSubmittedAt" timestamp with time zone,
    "contractStartDate" date,
    "contractEndDate" date,
    "budgetCurrency" text,
    "budgetValue" numeric,
    "fieldCount" bigint,
    "formTemplateFieldCount" integer,
    "formFields" jsonb,
    "roleName" character varying,
    "approvalStatus" character varying,
    "roleId" uuid,
    "userEmail" character varying,
    "contractName" text,
    "_total" integer
)
LANGUAGE sql
STABLE
AS $function$
SELECT
    d."submissionId",
    d."formSubmissionsCode",
    d."formTemplateId",
    d."formTemplateTitle",
    d."formTemplateCode",
    d."formTemplateVersion",
    d."formTypeId",
    d."formTypeName",
    d."formTypeCode",
    d."submissionStatus",
    d."vendorId",
    d."vendorName",
    d."vendorCode",
    d."departmentId",
    d."departmentName",
    d."departmentCode",
    d."formSubmittedBy",
    d."formSubmittedByEmail",
    d."formSubmittedAt",
    d."contractStartDate",
    d."contractEndDate",
    d."budgetCurrency",
    d."budgetValue",
    d."fieldCount",
    d."formTemplateFieldCount",
    d."formFields",
    d."roleName",
    d."approvalStatus",
    d."roleId",
    d."userEmail",
    d."contractName",
    COUNT(*) OVER ()::integer AS "_total"
FROM (
    SELECT DISTINCT
        s."submissionId",
        s."formSubmissionsCode",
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
        s."approvalStatus",
        s."roleId",
        s."userEmail",
        s."contractName"
    FROM reports."approvedRequestsSubmissionSummaryView" s
    INNER JOIN forms."formTemplates" ft
        ON ft.id = s."formTemplateId"
    WHERE
    s."submissionId" IN
    (
        SELECT sh."submissionId"
        FROM workflow."submissionApprovalsHistory" sh
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sh."userId"
        WHERE sh."submissionId" IS NOT NULL
          AND sh."approvalStatus" = 'approved'
          AND sh."sourceType" = 'approval'
          AND sh."userId" IS NOT NULL
          AND sh."delegateUserId" IS NULL
          AND COALESCE(sh."isReportingManager", FALSE) = FALSE
          AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
              NOT IN ('everyone', 'majority')
          AND lower(up.email) = lower(p_email)

        UNION

        SELECT sh."submissionId"
        FROM workflow."submissionApprovalsHistory" sh
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sh."delegateUserId"
        WHERE sh."submissionId" IS NOT NULL
          AND sh."approvalStatus" = 'approved'
          AND sh."sourceType" = 'approval'
          AND sh."userId" IS NOT NULL
          AND sh."delegateUserId" IS NOT NULL
          AND COALESCE(sh."isReportingManager", FALSE) = FALSE
          AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
              NOT IN ('everyone', 'majority')
          AND lower(up.email) = lower(p_email)

        UNION

        SELECT sh."submissionId"
        FROM workflow."submissionApprovalsHistory" sh
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sh."userId"
        WHERE sh."submissionId" IS NOT NULL
          AND sh."approvalStatus" = 'approved'
          AND sh."sourceType" = 'approval'
          AND sh."userId" IS NOT NULL
          AND sh."delegateUserId" IS NULL
          AND sh."isReportingManager" = TRUE
          AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
              NOT IN ('everyone', 'majority')
          AND lower(up.email) = lower(p_email)

        UNION

        SELECT sh."submissionId"
        FROM workflow."submissionApprovalsHistory" sh
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sh."delegateUserId"
        WHERE sh."submissionId" IS NOT NULL
          AND sh."approvalStatus" = 'approved'
          AND sh."sourceType" = 'approval'
          AND sh."userId" IS NOT NULL
          AND sh."delegateUserId" IS NOT NULL
          AND sh."isReportingManager" = TRUE
          AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
              NOT IN ('everyone', 'majority')
          AND lower(up.email) = lower(p_email)

        UNION

        SELECT sh."submissionId"
        FROM workflow."submissionApprovalsHistory" sh
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sh."userId"
        WHERE sh."submissionId" IS NOT NULL
          AND sh."approvalStatus" = 'approved'
          AND sh."sourceType" = 'approval'
          AND sh."userId" IS NOT NULL
          AND sh."delegateUserId" IS NULL
          AND sh."roleId" IS NOT NULL
          AND sh."departmentId" IS NULL
          AND COALESCE(sh."isReportingManager", FALSE) = FALSE
          AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
              NOT IN ('everyone', 'majority')
          AND lower(up.email) = lower(p_email)

        UNION

        SELECT sh."submissionId"
        FROM workflow."submissionApprovalsHistory" sh
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sh."delegateUserId"
        WHERE sh."submissionId" IS NOT NULL
          AND sh."approvalStatus" = 'approved'
          AND sh."sourceType" = 'approval'
          AND sh."userId" IS NOT NULL
          AND sh."delegateUserId" IS NOT NULL
          AND sh."roleId" IS NOT NULL
          AND sh."departmentId" IS NULL
          AND COALESCE(sh."isReportingManager", FALSE) = FALSE
          AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
              NOT IN ('everyone', 'majority')
          AND lower(up.email) = lower(p_email)

        UNION

        SELECT sas."submissionId"
        FROM workflow."submissionApprovalsSubset" sas
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sas."userId"
        WHERE sas."submissionId" IS NOT NULL
          AND sas."approvalStatus" = 'approved'
          AND sas."userId" IS NOT NULL
          AND sas."delegateUserId" IS NULL
          AND sas."roleId" IS NOT NULL
          AND sas."departmentId" IS NULL
          AND sas."isActive" = TRUE
          AND lower(up.email) = lower(p_email)

        UNION

        SELECT sas."submissionId"
        FROM workflow."submissionApprovalsSubset" sas
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sas."delegateUserId"
        WHERE sas."submissionId" IS NOT NULL
          AND sas."approvalStatus" = 'approved'
          AND sas."userId" IS NOT NULL
          AND sas."delegateUserId" IS NOT NULL
          AND sas."roleId" IS NOT NULL
          AND sas."departmentId" IS NULL
          AND sas."isActive" = TRUE
          AND lower(up.email) = lower(p_email)

        UNION

        SELECT sh."submissionId"
        FROM workflow."submissionApprovalsHistory" sh
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sh."userId"
        WHERE sh."submissionId" IS NOT NULL
          AND sh."approvalStatus" = 'approved'
          AND sh."sourceType" = 'approval'
          AND sh."userId" IS NOT NULL
          AND sh."delegateUserId" IS NULL
          AND sh."roleId" IS NOT NULL
          AND sh."departmentId" IS NOT NULL
          AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
              NOT IN ('everyone', 'majority')
          AND lower(up.email) = lower(p_email)

        UNION

        SELECT sh."submissionId"
        FROM workflow."submissionApprovalsHistory" sh
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sh."delegateUserId"
        WHERE sh."submissionId" IS NOT NULL
          AND sh."approvalStatus" = 'approved'
          AND sh."sourceType" = 'approval'
          AND sh."userId" IS NOT NULL
          AND sh."delegateUserId" IS NOT NULL
          AND sh."roleId" IS NOT NULL
          AND sh."departmentId" IS NOT NULL
          AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
              NOT IN ('everyone', 'majority')
          AND lower(up.email) = lower(p_email)

        UNION

        SELECT sas."submissionId"
        FROM workflow."submissionApprovalsSubset" sas
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sas."userId"
        WHERE sas."submissionId" IS NOT NULL
          AND sas."approvalStatus" = 'approved'
          AND sas."userId" IS NOT NULL
          AND sas."delegateUserId" IS NULL
          AND sas."roleId" IS NOT NULL
          AND sas."departmentId" IS NOT NULL
          AND sas."isActive" = TRUE
          AND lower(up.email) = lower(p_email)

        UNION

        SELECT sas."submissionId"
        FROM workflow."submissionApprovalsSubset" sas
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sas."delegateUserId"
        WHERE sas."submissionId" IS NOT NULL
          AND sas."approvalStatus" = 'approved'
          AND sas."userId" IS NOT NULL
          AND sas."delegateUserId" IS NOT NULL
          AND sas."roleId" IS NOT NULL
          AND sas."departmentId" IS NOT NULL
          AND sas."isActive" = TRUE
          AND lower(up.email) = lower(p_email)

        UNION

        SELECT sh."submissionId"
        FROM workflow."submissionApprovalsHistory" sh
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sh."userId"
        WHERE sh."submissionId" IS NOT NULL
          AND sh."approvalStatus" = 'approved'
          AND sh."sourceType" = 'approval'
          AND sh."isCompleteStep" = TRUE
          AND sh."userId" IS NOT NULL
          AND sh."delegateUserId" IS NULL
          AND lower(up.email) = lower(p_email)

        UNION

        SELECT sh."submissionId"
        FROM workflow."submissionApprovalsHistory" sh
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sh."delegateUserId"
        WHERE sh."submissionId" IS NOT NULL
          AND sh."approvalStatus" = 'approved'
          AND sh."sourceType" = 'approval'
          AND sh."isCompleteStep" = TRUE
          AND sh."delegateUserId" IS NOT NULL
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
        OR (
            p_form_template_id IS NULL
            AND ft.status = 'published'
        )
    )
    AND (
          p_contract_start_date IS NULL
          OR s."contractStartDate" >= p_contract_start_date
    )
    AND (
          p_contract_end_date IS NULL
          OR s."contractEndDate" <= p_contract_end_date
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
          p_budget_min IS NULL
          OR s."budgetValue" >= p_budget_min
    )
    AND (
          p_budget_max IS NULL
          OR s."budgetValue" <= p_budget_max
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
) d
ORDER BY
    d."formSubmittedAt" DESC,
    d."submissionId"
LIMIT p_page_size
OFFSET CASE
    WHEN p_page_size IS NULL THEN 0
    ELSE (COALESCE(p_page_number, 1) - 1) * p_page_size
END;
$function$;

DROP FUNCTION IF EXISTS reports.get_esign_initiated_submissions_summary_by_email(
    character varying, date, date,
    character varying, numeric, character varying, character varying,
    integer, integer
);

CREATE FUNCTION reports.get_esign_initiated_submissions_summary_by_email(
    p_email character varying,
    p_contract_start_date date DEFAULT NULL::date,
    p_contract_end_date date DEFAULT NULL::date,
    p_budget_currency character varying DEFAULT NULL::character varying,
    p_budget_value numeric DEFAULT NULL::numeric,
    p_organisation_name character varying DEFAULT NULL::character varying,
    p_department_name character varying DEFAULT NULL::character varying,
    p_budget_min numeric DEFAULT NULL::numeric,
    p_budget_max numeric DEFAULT NULL::numeric,
    p_page_number integer DEFAULT 1,
    p_page_size integer DEFAULT NULL::integer
)
RETURNS TABLE (
    "submissionId" uuid,
    "formSubmissionsCode" character varying,
    "formTemplateId" uuid,
    "formTemplateTitle" character varying,
    "formTemplateCode" character varying,
    "formTemplateVersion" integer,
    "formTypeId" uuid,
    "formTypeName" character varying,
    "formTypeCode" character varying,
    "submissionStatus" character varying,
    "vendorId" uuid,
    "vendorName" character varying,
    "vendorCode" character varying,
    "departmentId" uuid,
    "departmentName" character varying,
    "departmentCode" character varying,
    "formSubmittedBy" text,
    "formSubmittedByEmail" text,
    "formSubmittedAt" timestamp with time zone,
    "contractStartDate" date,
    "contractEndDate" date,
    "budgetCurrency" text,
    "budgetValue" numeric,
    "fieldCount" bigint,
    "formTemplateFieldCount" integer,
    "formFields" jsonb,
    "roleName" character varying,
    "approvalStatus" character varying,
    "roleId" uuid,
    "userEmail" character varying,
    "contractName" text,
    "_total" integer
)
LANGUAGE sql
STABLE
AS $function$
SELECT
    d."submissionId",
    d."formSubmissionsCode",
    d."formTemplateId",
    d."formTemplateTitle",
    d."formTemplateCode",
    d."formTemplateVersion",
    d."formTypeId",
    d."formTypeName",
    d."formTypeCode",
    d."submissionStatus",
    d."vendorId",
    d."vendorName",
    d."vendorCode",
    d."departmentId",
    d."departmentName",
    d."departmentCode",
    d."formSubmittedBy",
    d."formSubmittedByEmail",
    d."formSubmittedAt",
    d."contractStartDate",
    d."contractEndDate",
    d."budgetCurrency",
    d."budgetValue",
    d."fieldCount",
    d."formTemplateFieldCount",
    d."formFields",
    d."roleName",
    d."approvalStatus",
    d."roleId",
    d."userEmail",
    d."contractName",
    COUNT(*) OVER ()::integer AS "_total"
FROM (
    SELECT DISTINCT
        v."submissionId",
        v."formSubmissionsCode",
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
        v."formSubmittedBy",
        v."formSubmittedByEmail",
        v."formSubmittedAt",
        v."contractStartDate",
        v."contractEndDate",
        v."budgetCurrency",
        v."budgetValue",
        v."fieldCount",
        v."formTemplateFieldCount",
        v."formFields",
        v."roleName",
        v."approvalStatus",
        v."roleId",
        v."userEmail",
        v."contractName"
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
        v."submissionId" IN
        (
            SELECT sa."submissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = sa."userId"
            WHERE sa."submissionId" IS NOT NULL
              AND sa."approvalStatus" = 'esign-initiated'
              AND sa."userId" IS NOT NULL
              AND sa."delegateUserId" IS NULL
              AND lower(up.email) = lower(p_email)

            UNION

            SELECT sa."submissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN workflow."workflowLevels" wl
                ON wl.id = sa."workflowLevelId"
            INNER JOIN "userAccess"."delegateUserMapping" dum
                ON dum."userId" = sa."userId" AND dum."isActive" = TRUE
            INNER JOIN "userAccess"."userMappings" delegate_um
                ON delegate_um.id = dum."userMappingId"
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = dum."delegateUserId"
            WHERE sa."submissionId" IS NOT NULL
              AND sa."approvalStatus" = 'esign-initiated'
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

            SELECT sas."submissionId"
            FROM workflow."submissionApprovalsSubset" sas
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = sas."userId"
            WHERE sas."submissionId" IS NOT NULL
              AND sas."approvalStatus" = 'esign-initiated'
              AND sas."isActive" = TRUE
              AND sas."userId" IS NOT NULL
              AND sas."delegateUserId" IS NULL
              AND sas."roleId" IS NOT NULL
              AND sas."departmentId" IS NULL
              AND lower(up.email) = lower(p_email)

            UNION

            SELECT sas."submissionId"
            FROM workflow."submissionApprovalsSubset" sas
            INNER JOIN workflow."submissionApprovals" sa
                ON sa."submissionId" = sas."submissionId"
               AND sa."workflowLevelId" = sas."workflowLevelId"
            INNER JOIN workflow."workflowLevels" wl
                ON wl.id = sa."workflowLevelId"
            INNER JOIN "userAccess"."userMappings" um
                ON um."roleId" = sa."roleId"
               AND um."userId" = sas."userId"
            INNER JOIN "userAccess"."delegateUserMapping" dum
                ON dum."userId" = um."userId" AND dum."isActive" = TRUE
            INNER JOIN "userAccess"."userMappings" delegate_um
                ON delegate_um.id = dum."userMappingId"
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = dum."delegateUserId"
            WHERE sas."submissionId" IS NOT NULL
              AND sas."approvalStatus" = 'esign-initiated'
              AND sas."isActive" = TRUE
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

            UNION

            SELECT sas."submissionId"
            FROM workflow."submissionApprovalsSubset" sas
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = sas."userId"
            WHERE sas."submissionId" IS NOT NULL
              AND sas."approvalStatus" = 'esign-initiated'
              AND sas."isActive" = TRUE
              AND sas."userId" IS NOT NULL
              AND sas."delegateUserId" IS NULL
              AND sas."roleId" IS NOT NULL
              AND sas."departmentId" IS NOT NULL
              AND lower(up.email) = lower(p_email)

            UNION

            SELECT sas."submissionId"
            FROM workflow."submissionApprovalsSubset" sas
            INNER JOIN workflow."submissionApprovals" sa
                ON sa."submissionId" = sas."submissionId"
               AND sa."workflowLevelId" = sas."workflowLevelId"
            INNER JOIN workflow."workflowLevels" wl
                ON wl.id = sa."workflowLevelId"
            INNER JOIN "userAccess"."userMappings" um
                ON um."roleId" = sa."roleId"
               AND um."departmentId" = sa."departmentId"
               AND um."userId" = sas."userId"
            INNER JOIN "userAccess"."delegateUserMapping" dum
                ON dum."userId" = um."userId" AND dum."isActive" = TRUE
            INNER JOIN "userAccess"."userMappings" delegate_um
                ON delegate_um.id = dum."userMappingId"
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = dum."delegateUserId"
            WHERE sas."submissionId" IS NOT NULL
              AND sas."approvalStatus" = 'esign-initiated'
              AND sas."isActive" = TRUE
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
        )
    )
    AND ft.status = 'published'
    AND (
          p_contract_start_date IS NULL
          OR v."contractStartDate" >= p_contract_start_date
    )
    AND (
          p_contract_end_date IS NULL
          OR v."contractEndDate" <= p_contract_end_date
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
          p_budget_min IS NULL
          OR v."budgetValue" >= p_budget_min
    )
    AND (
          p_budget_max IS NULL
          OR v."budgetValue" <= p_budget_max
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
) d
ORDER BY
    d."formSubmittedAt" DESC,
    d."submissionId"
LIMIT p_page_size
OFFSET CASE
    WHEN p_page_size IS NULL THEN 0
    ELSE (COALESCE(p_page_number, 1) - 1) * p_page_size
END;
$function$;


-- RFP My Request, Team Request, Pending Approval, and Approved lists.
-- Same paging change as V35, V36, and V37.
--
-- Changed from the old versions:
--   * Return is no longer SETOF the view. It is the view columns plus "_total".
--     CREATE OR REPLACE cannot change a return type, so each old function is dropped.
--   * p_budget_min and p_budget_max are new. They sit before the page arguments.
--   * Deadline, status, and search are new. The API used to apply them after LIMIT,
--     so a page could miss rows that match the list filters.
--   * p_page_size default was 20 (My Request had no page arguments). NULL now
--     means no limit.
--   * A start date alone used to mean that exact day, and a range applied only
--     when both dates were sent. Each date is now its own check.
--   * Work order was filter, sort, then LIMIT. It is now filter, DISTINCT ON
--     (rfpSubmissionId), count into "_total", sort, then LIMIT.
--
-- Unchanged: who can see a row; template rules; exact p_budget_value;
-- currency and department checks. p_organisation_name stays unused.
-- Pending Approval admin is still roles.name. Team Request admin is still roles.code.

-- ----------------------------------------------------------------------------
-- reports.get_rfp_myrequest
-- Old (V16): 9 arguments, RETURNS SETOF reports.myrfprequestssummaryview,
-- no page arguments, no LIMIT.
-- New: view columns plus "_total". Budget min/max, deadline, status, search,
-- and page arguments are appended. Page size NULL means no limit.
-- Unchanged: email match; published template when no template id; no draft
-- filter; exact budget; currency; department. Organisation stays unused.
-- ----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS reports.get_rfp_myrequest(
    character varying, uuid, integer, date, date,
    character varying, numeric, character varying, character varying
);

CREATE FUNCTION reports.get_rfp_myrequest(
    p_email character varying,
    p_form_template_id uuid DEFAULT NULL::uuid,
    p_form_template_version integer DEFAULT NULL::integer,
    p_contract_start_date date DEFAULT NULL::date,
    p_contract_end_date date DEFAULT NULL::date,
    p_budget_currency character varying DEFAULT NULL::character varying,
    p_budget_value numeric DEFAULT NULL::numeric,
    -- Still unused. Kept so existing named calls do not break.
    p_organisation_name character varying DEFAULT NULL::character varying,
    p_department_name character varying DEFAULT NULL::character varying,
    p_budget_min numeric DEFAULT NULL::numeric,
    p_budget_max numeric DEFAULT NULL::numeric,
    p_deadline_from date DEFAULT NULL::date,
    p_deadline_to date DEFAULT NULL::date,
    p_status character varying DEFAULT NULL::character varying,
    p_search character varying DEFAULT NULL::character varying,
    p_page_number integer DEFAULT 1,
    p_page_size integer DEFAULT NULL::integer
)
RETURNS TABLE (
    "rfpSubmissionId" uuid,
    "rfpNumber" character varying,
    "formTemplateId" uuid,
    "formTemplateTitle" character varying,
    "formTemplateCode" character varying,
    "formTemplateVersion" integer,
    "formTypeId" uuid,
    "formTypeName" character varying,
    "formTypeCode" character varying,
    "rfpStatus" text,
    "departmentId" uuid,
    "departmentName" character varying,
    "departmentCode" character varying,
    "rfpSubmittedBy" text,
    "rfpSubmittedByEmail" text,
    "rfpSubmittedAt" timestamp with time zone,
    "rfpStartDate" date,
    "rfpEndDate" date,
    "budgetCurrency" text,
    "budgetValue" numeric,
    "fieldCount" bigint,
    "formTemplateFieldCount" integer,
    "formFields" jsonb,
    "roleName" character varying,
    "invitedVendorCount" integer,
    "_total" integer
)
LANGUAGE sql
STABLE
AS $function$

WITH search AS (
    SELECT CASE
        WHEN p_search IS NULL OR btrim(p_search) = '' THEN NULL::text
        ELSE '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    END AS pat
)
SELECT
    d."rfpSubmissionId",
    d."rfpNumber",
    d."formTemplateId",
    d."formTemplateTitle",
    d."formTemplateCode",
    d."formTemplateVersion",
    d."formTypeId",
    d."formTypeName",
    d."formTypeCode",
    d."rfpStatus",
    d."departmentId",
    d."departmentName",
    d."departmentCode",
    d."rfpSubmittedBy",
    d."rfpSubmittedByEmail",
    d."rfpSubmittedAt",
    d."rfpStartDate",
    d."rfpEndDate",
    d."budgetCurrency",
    d."budgetValue",
    d."fieldCount",
    d."formTemplateFieldCount",
    d."formFields",
    d."roleName",
    d."invitedVendorCount",
    -- Count after DISTINCT ON and before LIMIT. Every row of the page
    -- carries the full match count. The old function had no total column.
    COUNT(*) OVER ()::integer AS "_total"
FROM (
    -- One row per RFP before the count. A plain DISTINCT of every column
    -- keeps approval-level rows when any column differs.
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
        s."invitedVendorCount"
    FROM reports.myrfprequestssummaryview s
    INNER JOIN forms."formTemplates" ft
        ON ft.id = s."formTemplateId"
    LEFT JOIN forms."rfpSubmissions" rf
        ON rf.id = s."rfpSubmissionId"
    CROSS JOIN search q
    WHERE lower(s."rfpSubmittedByEmail") = lower(p_email)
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

      -- Old rule: a start date alone matched that exact rfpStartDate, and a
      -- range applied only when both dates were sent. Each date is its own check.
      AND (
            p_contract_start_date IS NULL
            OR s."rfpStartDate" >= p_contract_start_date
      )
      AND (
            p_contract_end_date IS NULL
            OR s."rfpEndDate" <= p_contract_end_date
      )
      -- Deadline is the list filter on rfpEndDate only. It is not the
      -- start-date argument above. NULL means no deadline filter.
      AND (
            p_deadline_from IS NULL
            OR s."rfpEndDate" >= p_deadline_from
      )
      AND (
            p_deadline_to IS NULL
            OR s."rfpEndDate" <= p_deadline_to
      )
      AND (
            p_budget_currency IS NULL
            OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
      )
      -- Unchanged: exact match. NULL budget value does not match a min or a max.
      AND (
            p_budget_value IS NULL
            OR s."budgetValue" = p_budget_value
      )
      AND (
            p_budget_min IS NULL
            OR s."budgetValue" >= p_budget_min
      )
      AND (
            p_budget_max IS NULL
            OR s."budgetValue" <= p_budget_max
      )
      -- p_organisation_name is still unused. RFP has no vendor filter.
      AND (
            p_department_name IS NULL
            OR btrim(p_department_name) = ''
            OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
            OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
      )
      AND (
            p_status IS NULL
            OR btrim(p_status) = ''
            OR s."rfpStatus" = btrim(p_status)
      )
      -- Search used to run in the API after LIMIT. % and _ in the term are literals.
      AND (
            q.pat IS NULL
            OR s."rfpNumber" ILIKE q.pat ESCAPE '\'
            OR rf."rfpName" ILIKE q.pat ESCAPE '\'
            OR s."departmentName" ILIKE q.pat ESCAPE '\'
            OR s."rfpSubmittedBy" ILIKE q.pat ESCAPE '\'
            OR rf."rfpCategory"::text ILIKE q.pat ESCAPE '\'
      )
    ORDER BY s."rfpSubmissionId", s."rfpSubmittedAt" DESC NULLS LAST

) d
ORDER BY
    d."rfpSubmittedAt" DESC,
    d."rfpSubmissionId"
LIMIT p_page_size
OFFSET CASE
    WHEN p_page_size IS NULL THEN 0
    ELSE (COALESCE(p_page_number, 1) - 1) * p_page_size
END;
$function$;

-- ----------------------------------------------------------------------------
-- reports.get_rfp_teamrequest
-- Old (V27): 11 arguments, RETURNS SETOF reports.myrfprequestssummaryview,
-- page size default 20, LIMIT after the filters.
-- New: same shape as get_rfp_myrequest above. Page size NULL means no limit.
-- Unchanged: admin is still lower(roles.code) = 'admin', or the caller's
-- departments; drafts stay hidden; published template when no template id.
-- Organisation stays unused.
-- ----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS reports.get_rfp_teamrequest(
    character varying, uuid, integer, date, date,
    character varying, numeric, character varying, character varying,
    integer, integer
);

CREATE FUNCTION reports.get_rfp_teamrequest(
    p_email character varying,
    p_form_template_id uuid DEFAULT NULL::uuid,
    p_form_template_version integer DEFAULT NULL::integer,
    p_contract_start_date date DEFAULT NULL::date,
    p_contract_end_date date DEFAULT NULL::date,
    p_budget_currency character varying DEFAULT NULL::character varying,
    p_budget_value numeric DEFAULT NULL::numeric,
    -- Still unused. Kept so existing named calls do not break.
    p_organisation_name character varying DEFAULT NULL::character varying,
    p_department_name character varying DEFAULT NULL::character varying,
    p_budget_min numeric DEFAULT NULL::numeric,
    p_budget_max numeric DEFAULT NULL::numeric,
    p_deadline_from date DEFAULT NULL::date,
    p_deadline_to date DEFAULT NULL::date,
    p_status character varying DEFAULT NULL::character varying,
    p_search character varying DEFAULT NULL::character varying,
    p_page_number integer DEFAULT 1,
    p_page_size integer DEFAULT NULL::integer
)
RETURNS TABLE (
    "rfpSubmissionId" uuid,
    "rfpNumber" character varying,
    "formTemplateId" uuid,
    "formTemplateTitle" character varying,
    "formTemplateCode" character varying,
    "formTemplateVersion" integer,
    "formTypeId" uuid,
    "formTypeName" character varying,
    "formTypeCode" character varying,
    "rfpStatus" text,
    "departmentId" uuid,
    "departmentName" character varying,
    "departmentCode" character varying,
    "rfpSubmittedBy" text,
    "rfpSubmittedByEmail" text,
    "rfpSubmittedAt" timestamp with time zone,
    "rfpStartDate" date,
    "rfpEndDate" date,
    "budgetCurrency" text,
    "budgetValue" numeric,
    "fieldCount" bigint,
    "formTemplateFieldCount" integer,
    "formFields" jsonb,
    "roleName" character varying,
    "invitedVendorCount" integer,
    "_total" integer
)
LANGUAGE sql
STABLE
AS $function$

WITH search AS (
    SELECT CASE
        WHEN p_search IS NULL OR btrim(p_search) = '' THEN NULL::text
        ELSE '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    END AS pat
)
SELECT
    d."rfpSubmissionId",
    d."rfpNumber",
    d."formTemplateId",
    d."formTemplateTitle",
    d."formTemplateCode",
    d."formTemplateVersion",
    d."formTypeId",
    d."formTypeName",
    d."formTypeCode",
    d."rfpStatus",
    d."departmentId",
    d."departmentName",
    d."departmentCode",
    d."rfpSubmittedBy",
    d."rfpSubmittedByEmail",
    d."rfpSubmittedAt",
    d."rfpStartDate",
    d."rfpEndDate",
    d."budgetCurrency",
    d."budgetValue",
    d."fieldCount",
    d."formTemplateFieldCount",
    d."formFields",
    d."roleName",
    d."invitedVendorCount",
    -- Count after DISTINCT ON and before LIMIT. Every row of the page
    -- carries the full match count. The old function had no total column.
    COUNT(*) OVER ()::integer AS "_total"
FROM (
    -- One row per RFP before the count. A plain DISTINCT of every column
    -- keeps approval-level rows when any column differs.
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
        s."invitedVendorCount"
    FROM reports.myrfprequestssummaryview s
    INNER JOIN forms."formTemplates" ft
        ON ft.id = s."formTemplateId"
    LEFT JOIN forms."rfpSubmissions" rf
        ON rf.id = s."rfpSubmissionId"
    CROSS JOIN search q
    WHERE (
            EXISTS (
                SELECT 1
                FROM "userAccess"."userMappings" um
                INNER JOIN "userAccess"."userProfiles" up
                    ON up.id = um."userId"
                INNER JOIN "userAccess".roles r
                    ON r.id = um."roleId"
                WHERE lower(up.email) = lower(p_email)
                  AND lower(r.code) = 'admin'
                  AND um."isActive" = TRUE
            )
            OR s."departmentId" IN (
                SELECT um."departmentId"
                FROM "userAccess"."userMappings" um
                INNER JOIN "userAccess"."userProfiles" up
                    ON up.id = um."userId"
                WHERE lower(up.email) = lower(p_email)
                  AND um."isActive" = TRUE
            )
      )
      AND lower(s."rfpStatus") <> 'draft'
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

      -- Old rule: a start date alone matched that exact rfpStartDate, and a
      -- range applied only when both dates were sent. Each date is its own check.
      AND (
            p_contract_start_date IS NULL
            OR s."rfpStartDate" >= p_contract_start_date
      )
      AND (
            p_contract_end_date IS NULL
            OR s."rfpEndDate" <= p_contract_end_date
      )
      -- Deadline is the list filter on rfpEndDate only. It is not the
      -- start-date argument above. NULL means no deadline filter.
      AND (
            p_deadline_from IS NULL
            OR s."rfpEndDate" >= p_deadline_from
      )
      AND (
            p_deadline_to IS NULL
            OR s."rfpEndDate" <= p_deadline_to
      )
      AND (
            p_budget_currency IS NULL
            OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
      )
      -- Unchanged: exact match. NULL budget value does not match a min or a max.
      AND (
            p_budget_value IS NULL
            OR s."budgetValue" = p_budget_value
      )
      AND (
            p_budget_min IS NULL
            OR s."budgetValue" >= p_budget_min
      )
      AND (
            p_budget_max IS NULL
            OR s."budgetValue" <= p_budget_max
      )
      -- p_organisation_name is still unused. RFP has no vendor filter.
      AND (
            p_department_name IS NULL
            OR btrim(p_department_name) = ''
            OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
            OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
      )
      AND (
            p_status IS NULL
            OR btrim(p_status) = ''
            OR s."rfpStatus" = btrim(p_status)
      )
      -- Search used to run in the API after LIMIT. % and _ in the term are literals.
      AND (
            q.pat IS NULL
            OR s."rfpNumber" ILIKE q.pat ESCAPE '\'
            OR rf."rfpName" ILIKE q.pat ESCAPE '\'
            OR s."departmentName" ILIKE q.pat ESCAPE '\'
            OR s."rfpSubmittedBy" ILIKE q.pat ESCAPE '\'
            OR rf."rfpCategory"::text ILIKE q.pat ESCAPE '\'
      )
    ORDER BY s."rfpSubmissionId", s."rfpSubmittedAt" DESC NULLS LAST

) d
ORDER BY
    d."rfpSubmittedAt" DESC,
    d."rfpSubmissionId"
LIMIT p_page_size
OFFSET CASE
    WHEN p_page_size IS NULL THEN 0
    ELSE (COALESCE(p_page_number, 1) - 1) * p_page_size
END;
$function$;

-- ----------------------------------------------------------------------------
-- reports.get_rfp_pendingrequest
-- Old (V22): 11 arguments, RETURNS SETOF reports.pendingrfpview,
-- page size default 20, LIMIT after the filters.
-- New: pending view columns plus "_total". Page size NULL means no limit.
-- Unchanged: who can see a pending row. Admin is still lower(roles.name) = 'admin'.
-- A null template id still does not require a published template.
-- Organisation stays unused.
-- ----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS reports.get_rfp_pendingrequest(
    character varying, uuid, integer, date, date,
    character varying, numeric, character varying, character varying,
    integer, integer
);

CREATE FUNCTION reports.get_rfp_pendingrequest(
    p_email character varying,
    p_form_template_id uuid DEFAULT NULL::uuid,
    p_form_template_version integer DEFAULT NULL::integer,
    p_contract_start_date date DEFAULT NULL::date,
    p_contract_end_date date DEFAULT NULL::date,
    p_budget_currency character varying DEFAULT NULL::character varying,
    p_budget_value numeric DEFAULT NULL::numeric,
    -- Still unused. Kept so existing named calls do not break.
    p_organisation_name character varying DEFAULT NULL::character varying,
    p_department_name character varying DEFAULT NULL::character varying,
    p_budget_min numeric DEFAULT NULL::numeric,
    p_budget_max numeric DEFAULT NULL::numeric,
    p_deadline_from date DEFAULT NULL::date,
    p_deadline_to date DEFAULT NULL::date,
    p_status character varying DEFAULT NULL::character varying,
    p_search character varying DEFAULT NULL::character varying,
    p_page_number integer DEFAULT 1,
    p_page_size integer DEFAULT NULL::integer
)
RETURNS TABLE (
    "rfpSubmissionId" uuid,
    "rfpNumber" character varying,
    "formTemplateId" uuid,
    "formTemplateTitle" character varying,
    "formTemplateCode" character varying,
    "formTemplateVersion" integer,
    "formTypeId" uuid,
    "formTypeName" character varying,
    "formTypeCode" character varying,
    "rfpStatus" text,
    "departmentId" uuid,
    "departmentName" character varying,
    "departmentCode" character varying,
    "rfpSubmittedBy" text,
    "rfpSubmittedByEmail" text,
    "rfpSubmittedAt" timestamp with time zone,
    "rfpStartDate" date,
    "rfpEndDate" date,
    "budgetCurrency" text,
    "budgetValue" numeric,
    "fieldCount" bigint,
    "formTemplateFieldCount" integer,
    "formFields" jsonb,
    "roleName" character varying,
    "invitedVendorCount" integer,
    "approvalStatus" character varying,
    "roleId" uuid,
    "recordType" character varying,
    "_total" integer
)
LANGUAGE sql
STABLE
AS $function$

WITH search AS (
    SELECT CASE
        WHEN p_search IS NULL OR btrim(p_search) = '' THEN NULL::text
        ELSE '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    END AS pat
)
SELECT
    d."rfpSubmissionId",
    d."rfpNumber",
    d."formTemplateId",
    d."formTemplateTitle",
    d."formTemplateCode",
    d."formTemplateVersion",
    d."formTypeId",
    d."formTypeName",
    d."formTypeCode",
    d."rfpStatus",
    d."departmentId",
    d."departmentName",
    d."departmentCode",
    d."rfpSubmittedBy",
    d."rfpSubmittedByEmail",
    d."rfpSubmittedAt",
    d."rfpStartDate",
    d."rfpEndDate",
    d."budgetCurrency",
    d."budgetValue",
    d."fieldCount",
    d."formTemplateFieldCount",
    d."formFields",
    d."roleName",
    d."invitedVendorCount",
    d."approvalStatus",
    d."roleId",
    d."recordType",
    -- Count after DISTINCT ON and before LIMIT. Every row of the page
    -- carries the full match count. The old function had no total column.
    COUNT(*) OVER ()::integer AS "_total"
FROM (
    -- One row per RFP before the count. A plain DISTINCT of every column
    -- keeps approval-level rows when any column differs.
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
        s."approvalStatus",
        s."roleId",
        s."recordType"
    FROM reports.pendingrfpview s
    LEFT JOIN forms."rfpSubmissions" rf
        ON rf.id = s."rfpSubmissionId"
    CROSS JOIN search q
    WHERE
    (
        -----------------------------------------------------------------------
        -- Admin: see all pending
        -----------------------------------------------------------------------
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

        -----------------------------------------------------------------------
        -- Active delegate of an Admin: same pending list as Admin
        -- (Do not require dum.userMappingId — orphaned mapping ids would
        --  block the bypass while normal assignee-delegate paths still work.)
        -----------------------------------------------------------------------
        EXISTS
        (
            SELECT 1
            FROM "userAccess"."delegateUserMapping" dum
            INNER JOIN "userAccess"."userProfiles" owner
                ON owner.id = dum."userId" and dum."isActive" = TRUE
            INNER JOIN "userAccess"."userMappings" owner_um
                ON owner_um."userId" = owner.id
               AND owner_um."isActive" = TRUE
            INNER JOIN "userAccess".roles owner_role
                ON owner_role.id = owner_um."roleId"
            INNER JOIN "userAccess"."userProfiles" del
                ON del.id = dum."delegateUserId"
            WHERE lower(del.email) = lower(p_email)
              AND (
                    lower(owner_role.name) = 'admin'
                 OR lower(owner_role.code) = 'admin'
              )
              AND del."isDelegateUser" = TRUE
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
                ON dum."userId" = sa."userId" and dum."isActive" = TRUE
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
                and dum."isActive" = TRUE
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
                ON dum."userId" = um."userId" and dum."isActive" = TRUE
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
                ON dum."userId" = um."userId" and dum."isActive" = TRUE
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

      -- Old rule: a start date alone matched that exact rfpStartDate, and a
      -- range applied only when both dates were sent. Each date is its own check.
      AND (
            p_contract_start_date IS NULL
            OR s."rfpStartDate" >= p_contract_start_date
      )
      AND (
            p_contract_end_date IS NULL
            OR s."rfpEndDate" <= p_contract_end_date
      )
      -- Deadline is the list filter on rfpEndDate only. It is not the
      -- start-date argument above. NULL means no deadline filter.
      AND (
            p_deadline_from IS NULL
            OR s."rfpEndDate" >= p_deadline_from
      )
      AND (
            p_deadline_to IS NULL
            OR s."rfpEndDate" <= p_deadline_to
      )
      AND (
            p_budget_currency IS NULL
            OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
      )
      -- Unchanged: exact match. NULL budget value does not match a min or a max.
      AND (
            p_budget_value IS NULL
            OR s."budgetValue" = p_budget_value
      )
      AND (
            p_budget_min IS NULL
            OR s."budgetValue" >= p_budget_min
      )
      AND (
            p_budget_max IS NULL
            OR s."budgetValue" <= p_budget_max
      )
      -- p_organisation_name is still unused. RFP has no vendor filter.
      AND (
            p_department_name IS NULL
            OR btrim(p_department_name) = ''
            OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
            OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
      )
      AND (
            p_status IS NULL
            OR btrim(p_status) = ''
            OR s."rfpStatus" = btrim(p_status)
      )
      -- Search used to run in the API after LIMIT. % and _ in the term are literals.
      AND (
            q.pat IS NULL
            OR s."rfpNumber" ILIKE q.pat ESCAPE '\'
            OR rf."rfpName" ILIKE q.pat ESCAPE '\'
            OR s."departmentName" ILIKE q.pat ESCAPE '\'
            OR s."rfpSubmittedBy" ILIKE q.pat ESCAPE '\'
            OR rf."rfpCategory"::text ILIKE q.pat ESCAPE '\'
      )
    ORDER BY s."rfpSubmissionId", s."rfpSubmittedAt" DESC NULLS LAST

) d
ORDER BY
    d."rfpSubmittedAt" DESC,
    d."rfpSubmissionId"
LIMIT p_page_size
OFFSET CASE
    WHEN p_page_size IS NULL THEN 0
    ELSE (COALESCE(p_page_number, 1) - 1) * p_page_size
END;
$function$;

-- ----------------------------------------------------------------------------
-- reports.get_rfp_approvedrequest
-- Old (V22): 11 arguments, RETURNS SETOF reports.approvedrfpview,
-- page size default 20, LIMIT after the filters.
-- New: approved view columns plus "_total". Page size NULL means no limit.
-- Unchanged: who-approved history and subset unions; published template when
-- no template id. Organisation stays unused.
-- ----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS reports.get_rfp_approvedrequest(
    character varying, uuid, integer, date, date,
    character varying, numeric, character varying, character varying,
    integer, integer
);

CREATE FUNCTION reports.get_rfp_approvedrequest(
    p_email character varying,
    p_form_template_id uuid DEFAULT NULL::uuid,
    p_form_template_version integer DEFAULT NULL::integer,
    p_contract_start_date date DEFAULT NULL::date,
    p_contract_end_date date DEFAULT NULL::date,
    p_budget_currency character varying DEFAULT NULL::character varying,
    p_budget_value numeric DEFAULT NULL::numeric,
    -- Still unused. Kept so existing named calls do not break.
    p_organisation_name character varying DEFAULT NULL::character varying,
    p_department_name character varying DEFAULT NULL::character varying,
    p_budget_min numeric DEFAULT NULL::numeric,
    p_budget_max numeric DEFAULT NULL::numeric,
    p_deadline_from date DEFAULT NULL::date,
    p_deadline_to date DEFAULT NULL::date,
    p_status character varying DEFAULT NULL::character varying,
    p_search character varying DEFAULT NULL::character varying,
    p_page_number integer DEFAULT 1,
    p_page_size integer DEFAULT NULL::integer
)
RETURNS TABLE (
    "rfpSubmissionId" uuid,
    "rfpNumber" character varying,
    "formTemplateId" uuid,
    "formTemplateTitle" character varying,
    "formTemplateCode" character varying,
    "formTemplateVersion" integer,
    "formTypeId" uuid,
    "formTypeName" character varying,
    "formTypeCode" character varying,
    "rfpStatus" text,
    "departmentId" uuid,
    "departmentName" character varying,
    "departmentCode" character varying,
    "rfpSubmittedBy" text,
    "rfpSubmittedByEmail" text,
    "rfpSubmittedAt" timestamp with time zone,
    "rfpStartDate" date,
    "rfpEndDate" date,
    "budgetCurrency" text,
    "budgetValue" numeric,
    "fieldCount" bigint,
    "formTemplateFieldCount" integer,
    "formFields" jsonb,
    "roleName" character varying,
    "invitedVendorCount" integer,
    "approvalStatus" character varying,
    "roleId" uuid,
    "recordType" character varying,
    "_total" integer
)
LANGUAGE sql
STABLE
AS $function$

WITH search AS (
    SELECT CASE
        WHEN p_search IS NULL OR btrim(p_search) = '' THEN NULL::text
        ELSE '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    END AS pat
)
SELECT
    d."rfpSubmissionId",
    d."rfpNumber",
    d."formTemplateId",
    d."formTemplateTitle",
    d."formTemplateCode",
    d."formTemplateVersion",
    d."formTypeId",
    d."formTypeName",
    d."formTypeCode",
    d."rfpStatus",
    d."departmentId",
    d."departmentName",
    d."departmentCode",
    d."rfpSubmittedBy",
    d."rfpSubmittedByEmail",
    d."rfpSubmittedAt",
    d."rfpStartDate",
    d."rfpEndDate",
    d."budgetCurrency",
    d."budgetValue",
    d."fieldCount",
    d."formTemplateFieldCount",
    d."formFields",
    d."roleName",
    d."invitedVendorCount",
    d."approvalStatus",
    d."roleId",
    d."recordType",
    -- Count after DISTINCT ON and before LIMIT. Every row of the page
    -- carries the full match count. The old function had no total column.
    COUNT(*) OVER ()::integer AS "_total"
FROM (
    -- One row per RFP before the count. A plain DISTINCT of every column
    -- keeps approval-level rows when any column differs.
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
        s."approvalStatus",
        s."roleId",
        s."recordType"
    FROM reports.approvedrfpview s
    INNER JOIN forms."formTemplates" ft
        ON ft.id = s."formTemplateId"
    LEFT JOIN forms."rfpSubmissions" rf
        ON rf.id = s."rfpSubmissionId"
    CROSS JOIN search q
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

        UNION

        -----------------------------------------------------------------------
        -- Complete Step (actor)
        -- Admin/actor completed the RFP level: isCompleteStep + approved.
        -- Includes single / anyone / everyone / majority (no resolution filter).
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
          AND sh."isCompleteStep" = TRUE
          AND sh."userId" IS NOT NULL
          AND sh."delegateUserId" IS NULL
          AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
          AND lower(up.email) = lower(p_email)

        UNION

        -----------------------------------------------------------------------
        -- Complete Step (delegate stamp)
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
          AND sh."isCompleteStep" = TRUE
          AND sh."delegateUserId" IS NOT NULL
          AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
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

      -- Old rule: a start date alone matched that exact rfpStartDate, and a
      -- range applied only when both dates were sent. Each date is its own check.
      AND (
            p_contract_start_date IS NULL
            OR s."rfpStartDate" >= p_contract_start_date
      )
      AND (
            p_contract_end_date IS NULL
            OR s."rfpEndDate" <= p_contract_end_date
      )
      -- Deadline is the list filter on rfpEndDate only. It is not the
      -- start-date argument above. NULL means no deadline filter.
      AND (
            p_deadline_from IS NULL
            OR s."rfpEndDate" >= p_deadline_from
      )
      AND (
            p_deadline_to IS NULL
            OR s."rfpEndDate" <= p_deadline_to
      )
      AND (
            p_budget_currency IS NULL
            OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
      )
      -- Unchanged: exact match. NULL budget value does not match a min or a max.
      AND (
            p_budget_value IS NULL
            OR s."budgetValue" = p_budget_value
      )
      AND (
            p_budget_min IS NULL
            OR s."budgetValue" >= p_budget_min
      )
      AND (
            p_budget_max IS NULL
            OR s."budgetValue" <= p_budget_max
      )
      -- p_organisation_name is still unused. RFP has no vendor filter.
      AND (
            p_department_name IS NULL
            OR btrim(p_department_name) = ''
            OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
            OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
      )
      AND (
            p_status IS NULL
            OR btrim(p_status) = ''
            OR s."rfpStatus" = btrim(p_status)
      )
      -- Search used to run in the API after LIMIT. % and _ in the term are literals.
      AND (
            q.pat IS NULL
            OR s."rfpNumber" ILIKE q.pat ESCAPE '\'
            OR rf."rfpName" ILIKE q.pat ESCAPE '\'
            OR s."departmentName" ILIKE q.pat ESCAPE '\'
            OR s."rfpSubmittedBy" ILIKE q.pat ESCAPE '\'
            OR rf."rfpCategory"::text ILIKE q.pat ESCAPE '\'
      )
    ORDER BY s."rfpSubmissionId", s."rfpSubmittedAt" DESC NULLS LAST

) d
ORDER BY
    d."rfpSubmittedAt" DESC,
    d."rfpSubmissionId"
LIMIT p_page_size
OFFSET CASE
    WHEN p_page_size IS NULL THEN 0
    ELSE (COALESCE(p_page_number, 1) - 1) * p_page_size
END;
$function$;
