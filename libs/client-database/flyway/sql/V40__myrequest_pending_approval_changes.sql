

DROP FUNCTION IF EXISTS reports.get_my_request_submissions_summary_by_email(varchar, uuid, int4, date, date, varchar, numeric, varchar, varchar);

DROP FUNCTION IF EXISTS reports.get_my_request_submissions_summary_by_email(varchar, uuid, int4, date, date, varchar, numeric, varchar, varchar, numeric, numeric, int4, int4);

CREATE OR REPLACE FUNCTION reports.get_my_request_submissions_summary_by_email(p_email character varying, p_form_template_id uuid DEFAULT NULL::uuid, p_form_template_version integer DEFAULT NULL::integer, p_contract_start_date date DEFAULT NULL::date, p_contract_end_date date DEFAULT NULL::date, p_budget_currency character varying DEFAULT NULL::character varying, p_budget_value numeric DEFAULT NULL::numeric, p_organisation_name character varying DEFAULT NULL::character varying, p_department_name character varying DEFAULT NULL::character varying, p_budget_min numeric DEFAULT NULL::numeric, p_budget_max numeric DEFAULT NULL::numeric, p_page_number integer DEFAULT 1, p_page_size integer DEFAULT NULL::integer)
 RETURNS TABLE("submissionId" uuid, "formSubmissionsCode" character varying, "formTemplateId" uuid, "formTemplateTitle" character varying, "formTemplateCode" character varying, "formTemplateVersion" integer, "formTypeId" uuid, "formTypeName" character varying, "formTypeCode" character varying, "submissionStatus" character varying, "vendorId" uuid, "vendorName" character varying, "vendorCode" character varying, "departmentId" uuid, "departmentName" character varying, "departmentCode" character varying, "formSubmittedBy" text, "formSubmittedByEmail" text, "formSubmittedAt" timestamp with time zone, "contractStartDate" date, "contractEndDate" date, "budgetCurrency" text, "budgetValue" numeric, "fieldCount" bigint, "formTemplateFieldCount" integer, "formFields" jsonb, "roleName" character varying, "contractName" text, _total integer)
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
    -- Count after DISTINCT and before LIMIT, so every row of the page
    -- carries the full match count. The old function had no total column.
    COUNT(*) OVER ()::integer AS "_total"
FROM (
    -- The old query did not distinct.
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
    -- Email match and the published-template rule below are the V16 rules.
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
      -- Old rule: a start date alone matched that exact day, and a range
      -- applied only when both dates were sent.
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
-- Same sort as V16. The old function had no LIMIT. LIMIT NULL is unlimited.
ORDER BY
    d."formSubmittedAt" DESC,
    d."submissionId"
LIMIT p_page_size
OFFSET CASE
    WHEN p_page_size IS NULL THEN 0
    ELSE (COALESCE(p_page_number, 1) - 1) * p_page_size
END;
$function$
;


DROP FUNCTION IF EXISTS reports.get_pending_approval_submissions_by_email(varchar, uuid, int4, date, date, varchar, numeric, varchar, varchar);
DROP FUNCTION IF EXISTS reports.get_pending_approval_submissions_by_email(varchar, uuid, int4, date, date, varchar, numeric, varchar, varchar, int4, int4);
DROP FUNCTION IF EXISTS reports.get_pending_approval_submissions_by_email(varchar, uuid, int4, date, date, varchar, numeric, varchar, varchar, numeric, numeric, int4, int4);

CREATE OR REPLACE FUNCTION reports.get_pending_approval_submissions_by_email(p_email character varying, p_form_template_id uuid DEFAULT NULL::uuid, p_form_template_version integer DEFAULT NULL::integer, p_contract_start_date date DEFAULT NULL::date, p_contract_end_date date DEFAULT NULL::date, p_budget_currency character varying DEFAULT NULL::character varying, p_budget_value numeric DEFAULT NULL::numeric, p_organisation_name character varying DEFAULT NULL::character varying, p_department_name character varying DEFAULT NULL::character varying, p_budget_min numeric DEFAULT NULL::numeric, p_budget_max numeric DEFAULT NULL::numeric, p_page_number integer DEFAULT 1, p_page_size integer DEFAULT NULL::integer)
 RETURNS TABLE("submissionId" uuid, "formSubmissionsCode" character varying, "formTemplateId" uuid, "formTemplateTitle" character varying, "formTemplateCode" character varying, "formTemplateVersion" integer, "formTypeId" uuid, "formTypeName" character varying, "formTypeCode" character varying, "submissionStatus" character varying, "vendorId" uuid, "vendorName" character varying, "vendorCode" character varying, "departmentId" uuid, "departmentName" character varying, "departmentCode" character varying, "formSubmittedBy" text, "formSubmittedByEmail" text, "formSubmittedAt" timestamp with time zone, "contractStartDate" date, "contractEndDate" date, "budgetCurrency" text, "budgetValue" numeric, "fieldCount" bigint, "formTemplateFieldCount" integer, "formFields" jsonb, "roleName" character varying, "approvalStatus" character varying, "roleId" uuid, "contractName" text, _total integer)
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
    d."contractName",
    -- Count after DISTINCT and before LIMIT, so every row of the page
    -- carries the full match count. The old function had no total column.
    COUNT(*) OVER ()::integer AS "_total"
FROM (
    -- The old query did not distinct. The pending view can repeat a submission.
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
        s."contractName"
    FROM reports."pendingSubmissionSummaryView" s
    -- Role, email, and approval rules below are the V22 rules, unchanged.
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
              -- V41 (2026-10-23): admin is roles.code.
              -- roles.name left out an admin whose display name is not admin.
              AND lower(r.code) = 'admin'
              AND um."isActive" = TRUE
        )
        OR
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
        s."submissionId" IN
        (
            SELECT sa."submissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = sa."userId"
            WHERE sa."submissionId" IS NOT NULL
              AND sa."approvalStatus" = 'pending'
              AND lower(up.email) = lower(p_email)

            UNION

            SELECT sa."submissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN workflow."workflowLevels" wl
                ON wl.id = sa."workflowLevelId"
            INNER JOIN "userAccess"."delegateUserMapping" dum
                ON dum."userId" = sa."userId" and dum."isActive" = TRUE
            INNER JOIN "userAccess"."userMappings" delegate_um
                ON delegate_um.id = dum."userMappingId"
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = dum."delegateUserId"
            WHERE sa."submissionId" IS NOT NULL
              AND sa."approvalStatus" = 'pending'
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

            SELECT sa."submissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN "userAccess"."userProfiles" req
                ON req.id = sa."createdBy"
            LEFT JOIN "userAccess"."userProfiles" pm
                ON pm.id = req."primaryManagerId"
            LEFT JOIN "userAccess"."userProfiles" sm
                ON sm.id = req."secondaryManagerId"
            WHERE sa."submissionId" IS NOT NULL
              AND sa."approvalStatus" = 'pending'
              AND sa."isReportingManager" = TRUE
              AND (
                    lower(pm.email) = lower(p_email)
                 OR lower(sm.email) = lower(p_email)
              )

            UNION

            SELECT sa."submissionId"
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
            WHERE sa."submissionId" IS NOT NULL
              AND sa."approvalStatus" = 'pending'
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

            SELECT sa."submissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN "userAccess"."userMappings" um
                ON um."roleId" = sa."roleId"
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = um."userId"
            WHERE sa."submissionId" IS NOT NULL
              AND sa."approvalStatus" = 'pending'
              AND sa."isReportingManager" = FALSE
              AND sa."departmentId" IS NULL
              AND LOWER(up.email) = LOWER(p_email)
              AND NOT EXISTS
              (
                  SELECT 1
                  FROM workflow."submissionApprovalsSubset" sas
                  WHERE sas."submissionId" IS NOT NULL
                    AND sas."submissionId" = sa."submissionId"
                    AND sas."workflowLevelId" = sa."workflowLevelId"
                    AND sas."userId" = up.id
                    AND sas."approvalStatus" IN ('approved', 'esign-initiated')
              )

            UNION

            SELECT sa."submissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN "userAccess"."userMappings" um
                ON um."roleId" = sa."roleId"
               AND um."departmentId" = sa."departmentId"
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = um."userId"
            WHERE sa."submissionId" IS NOT NULL
              AND sa."approvalStatus" = 'pending'
              AND LOWER(up.email) = LOWER(p_email)
              AND NOT EXISTS
              (
                  SELECT 1
                  FROM workflow."submissionApprovalsSubset" sas
                  WHERE sas."submissionId" IS NOT NULL
                    AND sas."submissionId" = sa."submissionId"
                    AND sas."workflowLevelId" = sa."workflowLevelId"
                    AND sas."userId" = up.id
                    AND sas."approvalStatus" IN ('approved', 'esign-initiated')
              )

            UNION

            SELECT sa."submissionId"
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
            WHERE sa."submissionId" IS NOT NULL
              AND sa."approvalStatus" = 'pending'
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
                  WHERE sas."submissionId" IS NOT NULL
                    AND sas."submissionId" = sa."submissionId"
                    AND sas."workflowLevelId" = sa."workflowLevelId"
                    AND sas."userId" = um."userId"
                    AND sas."approvalStatus" IN ('approved', 'esign-initiated')
              )

            UNION

            SELECT sa."submissionId"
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
            WHERE sa."submissionId" IS NOT NULL
              AND sa."approvalStatus" = 'pending'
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
                  WHERE sas."submissionId" IS NOT NULL
                    AND sas."submissionId" = sa."submissionId"
                    AND sas."workflowLevelId" = sa."workflowLevelId"
                    AND sas."userId" = um."userId"
                    AND sas."approvalStatus" IN ('approved', 'esign-initiated')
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
    -- Old rule: a start date alone matched that exact day, and a range
    -- applied only when both dates were sent.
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
        OR lower(trim(s."budgetCurrency")) = lower(trim(p_budget_currency))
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
) d
-- Same sort as V22, but it now runs after the count. LIMIT NULL is unlimited.
-- Old offset was always (page - 1) * page size, and page size defaulted to 20.
ORDER BY
    d."formSubmittedAt" DESC,
    d."submissionId"
LIMIT p_page_size
OFFSET CASE
    WHEN p_page_size IS NULL THEN 0
    ELSE (COALESCE(p_page_number, 1) - 1) * p_page_size
END;
$function$
;