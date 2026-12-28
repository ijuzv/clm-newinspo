-- ==========================================================
-- eSign Initiated (contract lifecycle): require active
-- delegateUserMapping rows, same as pending list (V154).
--
-- Without dum."isActive" = TRUE, inactive/expired delegation
-- mappings still matched and showed submissions on the
-- eSign Initiated tab for former delegates.
-- ==========================================================

CREATE OR REPLACE FUNCTION reports.get_esign_initiated_submissions_summary_by_email(
    p_email character varying,
    p_contract_start_date date DEFAULT NULL::date,
    p_contract_end_date date DEFAULT NULL::date,
    p_budget_currency character varying DEFAULT NULL::character varying,
    p_budget_value numeric DEFAULT NULL::numeric,
    p_organisation_name character varying DEFAULT NULL::character varying,
    p_department_name character varying DEFAULT NULL::character varying,
    p_page_number integer DEFAULT 1,
    p_page_size integer DEFAULT 20
)
RETURNS SETOF reports."esignInitiatedSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $function$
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

    v."submissionId" IN
    (
        -------------------------------------------------------------------
        -- Direct Approver (anyone / single)
        -------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."userId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'esign-initiated'
          AND sa."userId" IS NOT NULL
          AND sa."delegateUserId" IS NULL
          AND lower(up.email) = lower(p_email)

        UNION

        -------------------------------------------------------------------
        -- Delegate Approver (anyone / single)
        -- Owner = sa.userId; delegate via delegateUserMapping (V57).
        -------------------------------------------------------------------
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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

        -------------------------------------------------------------------
        -- Role Only — subset (everyone / majority), no delegate
        -------------------------------------------------------------------
        SELECT sas."submissionId"
        FROM workflow."submissionApprovalsSubset" sas
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sas."userId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sas."submissionId" IS NOT NULL
          AND sas."approvalStatus" = 'esign-initiated'
          AND sas."isActive" = TRUE
          AND sas."userId" IS NOT NULL
          AND sas."delegateUserId" IS NULL
          AND sas."roleId" IS NOT NULL
          AND sas."departmentId" IS NULL
          AND lower(up.email) = lower(p_email)

        UNION

        -------------------------------------------------------------------
        -- Delegate Approver — Role Only subset (V57 delegateUserMapping)
        -------------------------------------------------------------------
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
            ON dum."userId" = um."userId" and dum."isActive" = TRUE
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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

        -------------------------------------------------------------------
        -- Role + Department — subset (everyone / majority), no delegate
        -------------------------------------------------------------------
        SELECT sas."submissionId"
        FROM workflow."submissionApprovalsSubset" sas
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sas."userId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sas."submissionId" IS NOT NULL
          AND sas."approvalStatus" = 'esign-initiated'
          AND sas."isActive" = TRUE
          AND sas."userId" IS NOT NULL
          AND sas."delegateUserId" IS NULL
          AND sas."roleId" IS NOT NULL
          AND sas."departmentId" IS NOT NULL
          AND lower(up.email) = lower(p_email)

        UNION

        -------------------------------------------------------------------
        -- Delegate Approver — Role + Department subset (V57 mapping)
        -------------------------------------------------------------------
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
            ON dum."userId" = um."userId" and dum."isActive" = TRUE
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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
$function$;

-- Exclude draft RFPs from Team Request list.
-- Drafts remain visible only via reports.get_rfp_myrequest (My Request tab).

CREATE OR REPLACE FUNCTION reports.get_rfp_teamrequest(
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
RETURNS SETOF reports.myrfprequestssummaryview
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports.myrfprequestssummaryview s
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
AND (
    p_contract_start_date IS NULL
    OR (
        p_contract_end_date IS NULL
        AND s."rfpStartDate" = p_contract_start_date
    )
    OR (
        p_contract_end_date IS NOT NULL
        AND s."rfpStartDate" >= p_contract_start_date
        AND s."rfpEndDate" <= p_contract_end_date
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

-- Allow multi-value exact status filters on reports.get_proposal_form_ai.
-- proposalStatus / invitationStatus / evaluationStatus / approvalStatus accept:
--   scalar string  -> column = 'value'
--   JSON array     -> column IN ('v1','v2',...)
-- Matching remains exact and case-sensitive (same as V24).
CREATE OR REPLACE FUNCTION reports.get_proposal_form_ai(
    p_filters jsonb DEFAULT '{}'::jsonb,
    p_page integer DEFAULT 1,
    p_page_size integer DEFAULT 10
)
RETURNS TABLE(
    "totalRowCount" bigint,
    "proposalSubmissionId" uuid,
    "proposalCode" text,
    "proposalStatus" text,
    "withdrawDate" date,
    "declinedDate" date,
    "withdrawReason" text,
    "proposalAmount" numeric,
    "currency" text,
    "showPricingCriteria" boolean,
    "vendorRepresentativeName" text,
    "vendorRepresentativeEmail" text,
    "vendorId" uuid,
    "vendorName" text,
    "vendorCode" text,
    "rfpSubmissionId" uuid,
    "rfpNumber" text,
    "rfpName" text,
    "vendorInvitationSent" text,
    "proposalEvaluationStarted" text,
    "invitationStatus" text,
    "invitationAt" timestamptz,
    "viewedAt" timestamptz,
    "respondedAt" timestamptz,
    "declinedAt" timestamptz,
    "declineReason" text,
    "clarificationEndDate" date,
    "pricingCriteria" jsonb,
    "evaluationStatus" text,
    "recommendation" text,
    "evaluationDate" timestamptz,
    "evaluationSubmittedAt" timestamptz,
    "evaluationCompletedAt" timestamptz,
    "currentApproverId" uuid,
    "proposalEvaluationApproverName" text,
    "proposalEvaluationApproverEmail" text,
    "evaluatorDepartmentId" uuid,
    "evaluatorDepartmentName" text,
    "evaluatorDepartmentCode" text,
    "approvalStatus" text,
    "isProposalEvaluation" boolean,
    "roleName" text,
    "levelOrder" integer,
    "setupLevelOrder" integer,
    "isFinalApprover" boolean,
    "hasDelegation" boolean,
    "isDelegated" boolean,
    "delegateUserName" text,
    "delegateUserEmail" text,
    "isCurrentApprover" boolean,
    "evaluationScores" jsonb,
    "score" numeric,
    "evaluationApprovalCount" integer,
    "isAwarded" boolean,
    "awardedDate" timestamptz,
    "contractSubmissionId" uuid,
    "contractCode" text,
    "proposalCodeEndsWith" text,
    "proposalDocumentCount" integer,
    "hasProposalDocuments" boolean,
    "clarificationCount" integer,
    "openClarificationCount" integer,
    "answeredClarificationCount" integer,
    "clarifications" jsonb
)
LANGUAGE plpgsql
STABLE
AS $function$
DECLARE
    v_sql            text;
    v_where          text := '';
    v_key            text;
    v_value          jsonb;
    v_offset         integer;
    v_filter_a       text;
    v_actor_email    text;
    v_has_access     boolean := false;
    v_is_admin       boolean := false;
BEGIN
    IF p_page < 1 THEN
        RAISE EXCEPTION 'Page must be greater than or equal to 1';
    END IF;

    IF p_page_size < 1 OR p_page_size > 100 THEN
        RAISE EXCEPTION 'Page size must be between 1 and 100';
    END IF;

    v_actor_email := nullif(btrim(COALESCE(p_filters->>'email', '')), '');
    IF v_actor_email IS NULL THEN
        RAISE EXCEPTION 'email is required in p_filters';
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM "userAccess"."userProfiles" up
        INNER JOIN "userAccess"."userMappings" um
            ON um."userId" = up.id AND COALESCE(um."isActive", true)
        INNER JOIN "userAccess".roles r
            ON r.id = um."roleId" AND COALESCE(r."isActive", true)
        WHERE lower(up.email) = lower(v_actor_email)
          AND lower(r.code) = 'admin'
    ) INTO v_is_admin;

    IF v_is_admin THEN
        v_has_access := true;
    ELSE
        SELECT EXISTS (
            SELECT 1
            FROM "userAccess"."userProfiles" up
            INNER JOIN "userAccess"."userMappings" um
                ON um."userId" = up.id AND COALESCE(um."isActive", true)
            INNER JOIN "userAccess".roles r
                ON r.id = um."roleId" AND COALESCE(r."isActive", true)
            INNER JOIN "userAccess"."rolePermissions" rp
                ON rp."roleId" = r.id AND COALESCE(rp."isActive", true)
            INNER JOIN "userAccess".modules m
                ON m.id = rp."moduleId" AND COALESCE(m."isActive", true) AND m.code IN ('proposals', 'proposals_management')
            INNER JOIN "userAccess".components c
                ON c.id = rp."componentId" AND COALESCE(c."isActive", true) AND c.code = 'view_proposals_page'
            WHERE lower(up.email) = lower(v_actor_email)
        ) INTO v_has_access;
    END IF;

    IF NOT COALESCE(v_has_access, false) THEN
        RETURN;
    END IF;

    -- Non-admin: only proposals they created (any proposalStatus).
    -- Admin: no creator scope - sees all matching other filters.
    -- Creator email is not exposed on the view; scope via base tables.
    IF NOT v_is_admin THEN
        v_where := format(
            'EXISTS (
                SELECT 1
                FROM forms."proposalSubmissions" ps_scope
                JOIN "userAccess"."userProfiles" up_scope
                  ON up_scope.id = ps_scope."createdBy"
                WHERE ps_scope.id = a."proposalSubmissionId"
                  AND lower(up_scope.email) = lower(%L)
            )',
            v_actor_email
        );
    END IF;

    v_offset := (p_page - 1) * p_page_size;

    FOR v_key, v_value IN
        SELECT key, value FROM jsonb_each(p_filters)
    LOOP
        IF v_key = 'email' THEN
            CONTINUE;
        END IF;

        IF v_key NOT IN (
            'proposalSubmissionId',
            'proposalCode',
            'proposalStatus',
            'proposalAmount',
            'proposalAmountMin',
            'proposalAmountMax',
            'currency',
            'showPricingCriteria',
            'vendorId',
            'vendorName',
            'vendorCode',
            'vendorRepresentativeName',
            'vendorRepresentativeEmail',
            'rfpSubmissionId',
            'rfpNumber',
            'rfpName',
            'vendorInvitationSent',
            'proposalEvaluationStarted',
            'invitationStatus',
            'evaluationStatus',
            'recommendation',
            'proposalEvaluationApproverEmail',
            'proposalEvaluationApproverName',
            'currentApproverId',
            'evaluatorDepartmentId',
            'evaluatorDepartmentName',
            'evaluatorDepartmentCode',
            'approvalStatus',
            'isProposalEvaluation',
            'roleName',
            'levelOrder',
            'setupLevelOrder',
            'isFinalApprover',
            'hasDelegation',
            'isDelegated',
            'delegateUserName',
            'delegateUserEmail',
            'isCurrentApprover',
            'score',
            'evaluationApprovalCount',
            'isAwarded',
            'contractSubmissionId',
            'contractCode',
            'proposalCodeEndsWith',
            'proposalDocumentCount',
            'hasProposalDocuments',
            'clarificationCount',
            'openClarificationCount',
            'answeredClarificationCount',
            'withdrawReason',
            'declineReason',
            'clarificationEndDate',
            'evaluationDateFrom',
            'evaluationDateTo',
            'awardedDateFrom',
            'awardedDateTo',
            'respondedAtFrom',
            'respondedAtTo',
            'invitationAtFrom',
            'invitationAtTo',
            'viewedAtFrom',
            'viewedAtTo',
            'declinedAtFrom',
            'declinedAtTo',
            'withdrawDateFrom',
            'withdrawDateTo',
            'declinedDateFrom',
            'declinedDateTo',
            'evaluationSubmittedAtFrom',
            'evaluationSubmittedAtTo',
            'evaluationCompletedAtFrom',
            'evaluationCompletedAtTo'
        ) THEN
            RAISE EXCEPTION 'Invalid filter column: %', v_key;
        END IF;

        IF v_where <> '' THEN
            v_where := v_where || ' AND ';
        END IF;

        IF v_value = 'null'::jsonb THEN
            -- Range / text filter keys map to a real view column for IS NULL.
            IF v_key = 'proposalAmountMin' OR v_key = 'proposalAmountMax' THEN
                v_where := v_where || 'a."proposalAmount" IS NULL';
            ELSIF v_key = 'evaluationDateFrom' OR v_key = 'evaluationDateTo' THEN
                v_where := v_where || 'a."evaluationDate" IS NULL';
            ELSIF v_key = 'awardedDateFrom' OR v_key = 'awardedDateTo' THEN
                v_where := v_where || 'a."awardedDate" IS NULL';
            ELSIF v_key = 'respondedAtFrom' OR v_key = 'respondedAtTo' THEN
                v_where := v_where || 'a."respondedAt" IS NULL';
            ELSIF v_key = 'invitationAtFrom' OR v_key = 'invitationAtTo' THEN
                v_where := v_where || 'a."invitationAt" IS NULL';
            ELSIF v_key = 'viewedAtFrom' OR v_key = 'viewedAtTo' THEN
                v_where := v_where || 'a."viewedAt" IS NULL';
            ELSIF v_key = 'declinedAtFrom' OR v_key = 'declinedAtTo' THEN
                v_where := v_where || 'a."declinedAt" IS NULL';
            ELSIF v_key = 'withdrawDateFrom' OR v_key = 'withdrawDateTo' THEN
                v_where := v_where || 'a."withdrawDate" IS NULL';
            ELSIF v_key = 'declinedDateFrom' OR v_key = 'declinedDateTo' THEN
                v_where := v_where || 'a."declinedDate" IS NULL';
            ELSIF v_key = 'evaluationSubmittedAtFrom' OR v_key = 'evaluationSubmittedAtTo' THEN
                v_where := v_where || 'a."evaluationSubmittedAt" IS NULL';
            ELSIF v_key = 'evaluationCompletedAtFrom' OR v_key = 'evaluationCompletedAtTo' THEN
                v_where := v_where || 'a."evaluationCompletedAt" IS NULL';
            ELSE
                v_where := v_where || format('a.%I IS NULL', v_key);
            END IF;
        ELSIF v_key IN (
            'proposalSubmissionId', 'vendorId', 'rfpSubmissionId',
            'currentApproverId', 'evaluatorDepartmentId', 'contractSubmissionId'
        ) THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                IF jsonb_array_length(v_value) = 0 THEN
                    v_where := v_where || 'FALSE';
                ELSE
                    v_where := v_where || format(
                        'a.%I IN (SELECT jsonb_array_elements_text(%L::jsonb)::uuid)', v_key, v_value);
                END IF;
            ELSE
                v_where := v_where || format('a.%I = %L::uuid', v_key, v_value #>> '{}');
            END IF;
        ELSIF v_key = 'proposalAmountMin' THEN
            v_where := v_where || format(
                'a."proposalAmount" >= %s',
                CASE
                    WHEN jsonb_typeof(v_value) = 'number' THEN v_value::text
                    ELSE quote_literal(v_value #>> '{}')
                END
            );
        ELSIF v_key = 'proposalAmountMax' THEN
            v_where := v_where || format(
                'a."proposalAmount" <= %s',
                CASE
                    WHEN jsonb_typeof(v_value) = 'number' THEN v_value::text
                    ELSE quote_literal(v_value #>> '{}')
                END
            );
        ELSIF v_key = 'evaluationDateFrom' THEN
            v_where := v_where || format(
                'a."evaluationDate" >= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'evaluationDateTo' THEN
            v_where := v_where || format(
                'a."evaluationDate" <= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'awardedDateFrom' THEN
            v_where := v_where || format(
                'a."awardedDate" >= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'awardedDateTo' THEN
            v_where := v_where || format(
                'a."awardedDate" <= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'respondedAtFrom' THEN
            v_where := v_where || format(
                'a."respondedAt" >= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'respondedAtTo' THEN
            v_where := v_where || format(
                'a."respondedAt" <= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'invitationAtFrom' THEN
            v_where := v_where || format(
                'a."invitationAt" >= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'invitationAtTo' THEN
            v_where := v_where || format(
                'a."invitationAt" <= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'viewedAtFrom' THEN
            v_where := v_where || format(
                'a."viewedAt" >= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'viewedAtTo' THEN
            v_where := v_where || format(
                'a."viewedAt" <= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'declinedAtFrom' THEN
            v_where := v_where || format(
                'a."declinedAt" >= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'declinedAtTo' THEN
            v_where := v_where || format(
                'a."declinedAt" <= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'withdrawDateFrom' THEN
            v_where := v_where || format(
                'a."withdrawDate" >= %L::date',
                v_value #>> '{}'
            );
        ELSIF v_key = 'withdrawDateTo' THEN
            v_where := v_where || format(
                'a."withdrawDate" <= %L::date',
                v_value #>> '{}'
            );
        ELSIF v_key = 'declinedDateFrom' THEN
            v_where := v_where || format(
                'a."declinedDate" >= %L::date',
                v_value #>> '{}'
            );
        ELSIF v_key = 'declinedDateTo' THEN
            v_where := v_where || format(
                'a."declinedDate" <= %L::date',
                v_value #>> '{}'
            );
        ELSIF v_key = 'evaluationSubmittedAtFrom' THEN
            v_where := v_where || format(
                'a."evaluationSubmittedAt" >= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'evaluationSubmittedAtTo' THEN
            v_where := v_where || format(
                'a."evaluationSubmittedAt" <= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'evaluationCompletedAtFrom' THEN
            v_where := v_where || format(
                'a."evaluationCompletedAt" >= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key = 'evaluationCompletedAtTo' THEN
            v_where := v_where || format(
                'a."evaluationCompletedAt" <= %L::timestamptz',
                v_value #>> '{}'
            );
        ELSIF v_key IN (
            'vendorName',
            'rfpName',
            'proposalCode',
            'proposalEvaluationApproverName',
            'vendorRepresentativeName',
            'delegateUserName',
            'withdrawReason',
            'declineReason'
        ) THEN
            v_where := v_where || format(
                'a.%I ILIKE %L',
                v_key,
                '%' || (v_value #>> '{}') || '%'
            );
        ELSIF v_key IN ('proposalCodeEndsWith') THEN
            v_where := v_where || format('a.%I ILIKE %L', v_key, '%' || (v_value #>> '{}'));

        -- Exact status match; scalar (=) or array (IN) for multi-status filters.
        ELSIF v_key IN (
            'proposalStatus',
            'invitationStatus',
            'evaluationStatus',
            'approvalStatus'
        ) THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                IF jsonb_array_length(v_value) = 0 THEN
                    v_where := v_where || 'FALSE';
                ELSE
                    v_where := v_where || format(
                        'a.%I::text IN (SELECT jsonb_array_elements_text(%L::jsonb))',
                        v_key,
                        v_value
                    );
                END IF;
            ELSE
                v_where := v_where || format(
                    'a.%I::text = %L',
                    v_key,
                    v_value #>> '{}'
                );
            END IF;

        ELSIF jsonb_typeof(v_value) = 'boolean' THEN
            v_where := v_where || format('a.%I = %s', v_key, v_value::text);
        ELSIF jsonb_typeof(v_value) = 'number' THEN
            v_where := v_where || format('a.%I = %s', v_key, v_value::text);
        ELSE
            v_where := v_where || format('a.%I::text = %L', v_key, v_value #>> '{}');
        END IF;
    END LOOP;

    v_filter_a := CASE WHEN v_where <> '' THEN ' WHERE ' || v_where ELSE '' END;

    -- Paginate on distinct proposal IDs, then return one row per proposal.
    v_sql := format(
$q$
        WITH filtered AS (
            SELECT a.*
            FROM reports."proposalFormAiView" a
            %s
        ),
        distinct_ids AS (
            SELECT DISTINCT f."proposalSubmissionId"
            FROM filtered f
        ),
        paged_ids AS (
            SELECT d."proposalSubmissionId"
            FROM distinct_ids d
            ORDER BY d."proposalSubmissionId"
            LIMIT %s OFFSET %s
        ),
        total AS (
            SELECT COUNT(*)::bigint AS "totalRowCount"
            FROM distinct_ids
        )
        SELECT
            t."totalRowCount",
            one."proposalSubmissionId",
            one."proposalCode"::text,
            one."proposalStatus"::text,
            one."withdrawDate"::date,
            one."declinedDate"::date,
            one."withdrawReason"::text,
            one."proposalAmount"::numeric,
            one."currency"::text,
            one."showPricingCriteria"::boolean,
            one."vendorRepresentativeName"::text,
            one."vendorRepresentativeEmail"::text,
            one."vendorId",
            one."vendorName"::text,
            one."vendorCode"::text,
            one."rfpSubmissionId",
            one."rfpNumber"::text,
            one."rfpName"::text,
            one."vendorInvitationSent"::text,
            one."proposalEvaluationStarted"::text,
            one."invitationStatus"::text,
            one."invitationAt"::timestamptz,
            one."viewedAt"::timestamptz,
            one."respondedAt"::timestamptz,
            one."declinedAt"::timestamptz,
            one."declineReason"::text,
            one."clarificationEndDate"::date,
            one."pricingCriteria",
            one."evaluationStatus"::text,
            one."recommendation"::text,
            one."evaluationDate"::timestamptz,
            one."evaluationSubmittedAt"::timestamptz,
            one."evaluationCompletedAt"::timestamptz,
            one."currentApproverId",
            one."proposalEvaluationApproverName"::text,
            one."proposalEvaluationApproverEmail"::text,
            one."evaluatorDepartmentId",
            one."evaluatorDepartmentName"::text,
            one."evaluatorDepartmentCode"::text,
            one."approvalStatus"::text,
            one."isProposalEvaluation"::boolean,
            one."roleName"::text,
            one."levelOrder"::integer,
            one."setupLevelOrder"::integer,
            one."isFinalApprover"::boolean,
            one."hasDelegation"::boolean,
            one."isDelegated"::boolean,
            one."delegateUserName"::text,
            one."delegateUserEmail"::text,
            one."isCurrentApprover"::boolean,
            one."evaluationScores",
            one."score"::numeric,
            one."evaluationApprovalCount"::integer,
            one."isAwarded"::boolean,
            one."awardedDate"::timestamptz,
            one."contractSubmissionId",
            one."contractCode"::text,
            one."proposalCodeEndsWith"::text,
            one."proposalDocumentCount"::integer,
            one."hasProposalDocuments"::boolean,
            one."clarificationCount"::integer,
            one."openClarificationCount"::integer,
            one."answeredClarificationCount"::integer,
            one."clarifications"
        FROM paged_ids p
        CROSS JOIN total t
        JOIN LATERAL (
            SELECT f.*
            FROM filtered f
            WHERE f."proposalSubmissionId" = p."proposalSubmissionId"
            ORDER BY f."levelOrder" NULLS LAST, f."evaluationDate" NULLS LAST
            LIMIT 1
        ) one ON true
        ORDER BY p."proposalSubmissionId"
$q$,
        v_filter_a, p_page_size, v_offset
    );

    RETURN QUERY EXECUTE v_sql;
END;
$function$;


drop view if exists reports."rfpFormAiView";

CREATE OR REPLACE VIEW reports."rfpFormAiView"
AS WITH field_agg AS (
         SELECT fsr."rfpSubmissionId",
            count(*)::integer AS "fieldCount",
            COALESCE(jsonb_agg(jsonb_build_object('fieldId', ff.id, 'fieldKey', ff."fieldKey", 'fieldName', COALESCE(NULLIF(ff.label, ''::text), NULLIF(ff."fieldKey", ''::text), ff.id::text), 'fieldType', ff.type, 'fieldValue',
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
                END) ORDER BY ff."sortOrder", ff.label) FILTER (WHERE ff.id IS NOT NULL AND (ff.type IS NULL OR (ff.type <> ALL (ARRAY['heading'::text, 'paragraph'::text, 'divider'::text, 'button'::text, 'banner'::text, 'spacer'::text])))), '[]'::jsonb) AS "formFields"
           FROM forms."rfpSubmissionResponses" fsr
             JOIN forms."formFields" ff ON ff.id = fsr."fieldId"
             LEFT JOIN forms."formFieldInputOptions" opt ON opt.id = fsr."optionValueRef"
          GROUP BY fsr."rfpSubmissionId"
        ), rfp_docs AS (
         SELECT rd_1."rfpSubmissionId",
            true AS "hasRfpDocuments",
            count(*)::integer AS "rfpDocumentCount",
            COALESCE(jsonb_agg(jsonb_build_object('documentId', rd_1.id, 'fileId', rd_1."fileId", 'displayOrder', rd_1."displayOrder", 'createdAt', rd_1."createdAt") ORDER BY rd_1."displayOrder", rd_1."createdAt"), '[]'::jsonb) AS "rfpDocuments"
           FROM forms."rfpDocuments" rd_1
          GROUP BY rd_1."rfpSubmissionId"
        ), vendor_invites AS (
         SELECT vi_1."rfpSubmissionId",
            count(*)::integer AS "invitedVendorCount",
            count(*) FILTER (WHERE vi_1.status::text = 'responded'::text)::integer AS "respondedVendorCount",
            COALESCE(jsonb_agg(jsonb_build_object('invitationId', vi_1.id, 'vendorId', vi_1."vendorId", 'vendorName', org."organisationName", 'vendorCode', org."organisationCode", 'status', vi_1.status, 'invitedAt', vi_1."createdAt") ORDER BY org."organisationCode"), '[]'::jsonb) AS "vendorInvitations"
           FROM forms."rfpVendorInvitations" vi_1
             LEFT JOIN master.organisations org ON org.id = vi_1."vendorId"
          WHERE COALESCE(vi_1."isActive", true) IS TRUE
          GROUP BY vi_1."rfpSubmissionId"
        ), proposal_stats AS (
         SELECT ps_1."rfpSubmissionId",
            count(*)::integer AS "proposalCount",
            count(*) FILTER (WHERE ps_1.status::text = 'submitted'::text)::integer AS "submittedProposalCount",
            COALESCE(jsonb_build_object('proposalIds', jsonb_agg(ps_1.id ORDER BY ps_1."proposalCode")), '{"proposalIds": []}'::jsonb) AS proposals
           FROM forms."proposalSubmissions" ps_1
          WHERE COALESCE(ps_1."isActive", true) IS TRUE
          GROUP BY ps_1."rfpSubmissionId"
        ), submission_level_stats AS (
         SELECT sa_1."rfpSubmissionId",
            count(*)::integer AS "approvalLevelCount",
            array_remove(array_agg(DISTINCT r_1.name ORDER BY r_1.name) FILTER (WHERE r_1.name IS NOT NULL), NULL::character varying) AS "approvalRoles",
            (array_agg(DISTINCT r_1.name ORDER BY r_1.name) FILTER (WHERE sa_1."isFinalApprover" IS TRUE AND r_1.name IS NOT NULL))[1]::text AS "finalApproverRole"
           FROM workflow."submissionApprovals" sa_1
             LEFT JOIN "userAccess".roles r_1 ON r_1.id = sa_1."roleId"
          WHERE sa_1."rfpSubmissionId" IS NOT NULL AND COALESCE(sa_1."isProposalEvaluation", false) IS FALSE AND COALESCE(sa_1."isActive", true) IS TRUE
          GROUP BY sa_1."rfpSubmissionId"
        ), vendor_clarifications AS (
         SELECT rvq."rfpSubmissionId",
            count(*)::integer AS "clarificationQuestionsCount",
            count(*) FILTER (WHERE NULLIF(TRIM(BOTH FROM COALESCE(rvq."responseText", ''::text)), ''::text) IS NOT NULL)::integer AS "clarificationAnsweredCount"
           FROM forms."rfpVendorQuestions" rvq
          WHERE COALESCE(rvq."isActive", true) IS TRUE AND rvq."rfpSubmissionId" IS NOT NULL
          GROUP BY rvq."rfpSubmissionId"
        )
 SELECT rfp.id AS "rfpSubmissionId",
    rfp."rfpNumber",
    rfp."rfpName" AS title,
    rfp."rfpStatus"::text AS "rfpStatus",
    rfp."rfpCategory"::text AS "rfpCategory",
    rfp."rfpType"::text AS "rfpType",
    rfp.priority::text AS priority,
    TRIM(BOTH FROM concat(COALESCE(up."firstName", ''::character varying), ' ', COALESCE(up."lastName", ''::character varying))) AS "requestorName",
    COALESCE(up.email, rfp."requesterEmail") AS "requestorEmail",
    dept.name AS "RfpDepartmentName",
    rfp."budgetType"::text AS "budgetType",
    rfp."maximumBudget" AS "budgetValue",
    rfp."maximumBudget" AS "budgetMin",
    rfp."maximumBudget" AS "budgetMax",
    rfp.currency AS "budgetCurrency",
    rfp."taxIncluded",
    rfp."submissionStartDate",
    rfp."submissionDeadline",
    rfp."evaluationStartDate",
    "right"(COALESCE(rfp."rfpNumber", ''::character varying)::text, 4) AS "rfpNumberEndsWith",
        CASE
            WHEN rfp."rfpStatus"::text = 'draft'::text THEN 'myRequest'::text
            WHEN rfp."rfpStatus"::text = ANY (ARRAY['pending approval'::text, 'refer back'::text]) THEN 'pendingApproval'::text
            WHEN rfp."rfpStatus"::text = ANY (ARRAY['approved'::text, 'open'::text, 'under evaluation'::text]) THEN 'openRfp'::text
            WHEN rfp."rfpStatus"::text = ANY (ARRAY['closed'::text, 'cancelled'::text, 'awarded'::text]) THEN 'closedRfp'::text
            ELSE rfp."rfpStatus"::text
        END AS "tabType",
    ws.name AS "workflowSetupName",
    ws.status AS "workflowSetupStatus",
    wl."levelOrder" AS "setupLevelOrder",
    wl."approverType",
    wl."conditionMatch",
    wl."delegationApproval" AS "levelDelegationApproval",
    COALESCE(sa."delegateUserId", sa."delegateUserRootId") AS "delegationApproverId",
    upd.email AS "delegationApproverEmail",
    TRIM(BOTH FROM concat(COALESCE(upd."firstName", ''::character varying), ' ', COALESCE(upd."lastName", ''::character varying))) AS "delegationApproverName",
    sa."approvalStatus" AS "workflowLevelStatus",
    r.name AS "roleName",
    d.name AS "SubmissionApprovalDepartmentName",
        CASE
            WHEN COALESCE(sa."delegateUserId", sa."delegateUserRootId") IS NOT NULL THEN TRIM(BOTH FROM concat(COALESCE(upd."firstName", ''::character varying), ' ', COALESCE(upd."lastName", ''::character varying)))
            ELSE TRIM(BOTH FROM concat(COALESCE(ap."firstName", ''::character varying), ' ', COALESCE(ap."lastName", ''::character varying)))
        END AS "approverUserName",
        CASE
            WHEN COALESCE(sa."delegateUserId", sa."delegateUserRootId") IS NOT NULL THEN upd.email
            ELSE ap.email
        END AS "approverUserEmail",
    sa."isFinalApprover",
    sa."groupApprovalResolution",
    sa."actionAt",
    sa.comments AS "approvalComments",
    sa."isCompleteStep",
    COALESCE(sa."esignEnabled", wlo."esignEnabled", false) AS esign,
    COALESCE(sa."witnessEsignEnabled", wlo."witnessEsignRequired", false) AS "witnessSign",
    sa."delegateUserId" IS NOT NULL OR sa."delegateUserRootId" IS NOT NULL OR slot."subsetDelegateUserId" IS NOT NULL AS "isDelegated",
    sls."finalApproverRole" AS "finalApproverRoleContains",
        CASE
            WHEN sa."approvalStatus"::text = 'pending'::text THEN r.name::text
            ELSE NULL::text
        END AS "currentRoleContains",
                CASE
            WHEN sa."approvalStatus"::text = 'pending'::text THEN true
            ELSE false
        END AS "isCurrentApprover",
    COALESCE(sls."approvalLevelCount", 0) AS "approvalLevelCountMin",
    COALESCE(sls."approvalLevelCount", 0) AS "approvalLevelCountMax",
        CASE
            WHEN slot."isAdminForceRow" THEN 'admin_force_complete'::text
            WHEN slot."subsetDelegateUserId" IS NOT NULL OR sa."delegateUserId" IS NOT NULL OR sa."delegateUserRootId" IS NOT NULL THEN 'delegated_approver'::text
            WHEN sa."approvalStatus"::text = 'pending'::text THEN 'pending_approver'::text
            WHEN sa."approvalStatus"::text = ANY (ARRAY['approved'::text, 'rejected'::text, 'referback'::text]) THEN 'acted_approver'::text
            ELSE 'requestor_and_workflow'::text
        END AS involvement,
    slot."subsetApprovalStatus",
        CASE
            WHEN slot."subsetDelegateUserId" IS NULL THEN ups.email
            WHEN slot."subsetDelegateUserId" IS NOT NULL THEN upsd.email
            ELSE NULL::character varying
        END AS "subsetApproverEmail",
        CASE
            WHEN slot."subsetDelegateUserId" IS NULL THEN TRIM(BOTH FROM concat(COALESCE(ups."firstName", ''::character varying), ' ', COALESCE(ups."lastName", ''::character varying)))
            WHEN slot."subsetDelegateUserId" IS NOT NULL THEN TRIM(BOTH FROM concat(COALESCE(upsd."firstName", ''::character varying), ' ', COALESCE(upsd."lastName", ''::character varying)))
            ELSE NULL::text
        END AS "subsetApproverName",
        CASE
            WHEN slot."isAdminForceRow" THEN COALESCE(upd.email, ap.email)
            WHEN slot."subsetDelegateUserId" IS NOT NULL THEN upsd.email
            WHEN COALESCE(sa."delegateUserId", sa."delegateUserRootId") IS NOT NULL THEN COALESCE(upd.email, ap.email)
            ELSE COALESCE(ups.email, ap.email)
        END AS "workflowApproverEmail",
        CASE
            WHEN slot."isAdminForceRow" THEN COALESCE(NULLIF(TRIM(BOTH FROM concat(COALESCE(upd."firstName", ''::character varying), ' ', COALESCE(upd."lastName", ''::character varying))), ''::text), TRIM(BOTH FROM concat(COALESCE(ap."firstName", ''::character varying), ' ', COALESCE(ap."lastName", ''::character varying))))
            WHEN slot."subsetDelegateUserId" IS NOT NULL THEN TRIM(BOTH FROM concat(COALESCE(upsd."firstName", ''::character varying), ' ', COALESCE(upsd."lastName", ''::character varying)))
            WHEN COALESCE(sa."delegateUserId", sa."delegateUserRootId") IS NOT NULL THEN COALESCE(NULLIF(TRIM(BOTH FROM concat(COALESCE(upd."firstName", ''::character varying), ' ', COALESCE(upd."lastName", ''::character varying))), ''::text), TRIM(BOTH FROM concat(COALESCE(ap."firstName", ''::character varying), ' ', COALESCE(ap."lastName", ''::character varying))))
            ELSE COALESCE(NULLIF(TRIM(BOTH FROM concat(COALESCE(ups."firstName", ''::character varying), ' ', COALESCE(ups."lastName", ''::character varying))), ''::text), TRIM(BOTH FROM concat(COALESCE(ap."firstName", ''::character varying), ' ', COALESCE(ap."lastName", ''::character varying))))
        END AS "workflowApproverName",
    COALESCE(slot."isAdminForceRow", false) AS "levelForceCompletedByAdmin",
        CASE
            WHEN slot."isAdminForceRow" THEN 'admin_force_complete'::text
            WHEN sa."groupApprovalResolution"::text = ANY (ARRAY['majority'::text, 'everyone'::text]) THEN 'subset_quorum'::text
            WHEN sa."groupApprovalResolution"::text = 'anyone'::text THEN 'anyone'::text
            ELSE 'single'::text
        END AS "levelActionSource",
    COALESCE(vi."vendorInvitations", '[]'::jsonb) AS "vendorInvitations",
    COALESCE(ps."proposalCount", 0) AS "proposalCount",
    COALESCE(ps."submittedProposalCount", 0) AS "submittedProposalCount",
    COALESCE(ps.proposals, '{"proposalIds": []}'::jsonb) AS proposals,
    rfp."vendorInvitationSent"::text AS "vendorInvitationSent",
    rfp."proposalEvaluationStarted"::text AS "proposalEvaluationStarted",
    rfp."cancellationComments",
    rfp."createdAt",
    rfp."updatedAt",
    COALESCE(rfp."isActive", true) AS "isActive",
    COALESCE(vc."clarificationQuestionsCount", 0) AS "clarificationQuestionsCount",
    (COALESCE(vc."clarificationQuestionsCount", 0)-COALESCE(vc."clarificationAnsweredCount", 0))
    as "openClarificationCount",
    COALESCE(vc."clarificationAnsweredCount", 0) AS "clarificationAnsweredCount",
    case when rfpd."documentCount">0 then true else false end as "hasRfpDocuments",
    rfpd."documentCount"
   FROM forms."rfpSubmissions" rfp
     LEFT JOIN forms."formTemplates" rfp_ft ON rfp_ft.id = rfp."rfpTemplateId"
     LEFT JOIN forms."formTemplates" prop_ft ON prop_ft.id = rfp."proposalTemplateId"
     LEFT JOIN forms."formTemplates" eval_ft ON eval_ft.id = rfp."evaluationTemplateId"
     LEFT JOIN forms."formTypes" fty ON fty.id = rfp_ft."formTypeId"
     LEFT JOIN "userAccess".departments dept ON dept.id = rfp.department
     LEFT JOIN "userAccess"."userProfiles" up ON up.id = rfp."createdBy"
     LEFT JOIN workflow."submissionApprovals" sa ON sa."rfpSubmissionId" = rfp.id AND COALESCE(sa."isProposalEvaluation", false) IS FALSE AND COALESCE(sa."isActive", true) IS TRUE
     LEFT JOIN workflow."workflowLevels" wl ON wl.id = sa."workflowLevelId"
     LEFT JOIN workflow."workflowSetups" ws ON ws.id = wl."workflowSetupId"
     LEFT JOIN workflow."workflowLevelOptions" wlo ON wlo."workflowLevelId" = wl.id
     LEFT JOIN "userAccess".roles r ON r.id = sa."roleId"
     LEFT JOIN "userAccess".departments d ON d.id = sa."departmentId"
     LEFT JOIN "userAccess"."userProfiles" ap ON ap.id = sa."userId"
     LEFT JOIN "userAccess"."userProfiles" upd ON upd.id = COALESCE(sa."delegateUserId", sa."delegateUserRootId")
     LEFT JOIN field_agg fa ON fa."rfpSubmissionId" = rfp.id
     LEFT JOIN rfp_docs rd ON rd."rfpSubmissionId" = rfp.id
     LEFT JOIN vendor_invites vi ON vi."rfpSubmissionId" = rfp.id
     LEFT JOIN proposal_stats ps ON ps."rfpSubmissionId" = rfp.id
     LEFT JOIN submission_level_stats sls ON sls."rfpSubmissionId" = rfp.id
     LEFT JOIN LATERAL ( SELECT sas.id AS "subsetApprovalId",
            sas."approvalStatus" AS "subsetApprovalStatus",
            sas."userId" AS "subsetUserId",
            sas."delegateUserId" AS "subsetDelegateUserId",
            false AS "isAdminForceRow"
           FROM workflow."submissionApprovalsSubset" sas
          WHERE sas."rfpSubmissionId" = sa."rfpSubmissionId" AND sas."workflowLevelId" = sa."workflowLevelId" AND COALESCE(sas."isActive", true) IS TRUE AND COALESCE(sas."isProposalEvaluation", false) IS FALSE
        UNION ALL
         SELECT NULL::uuid AS uuid,
            NULL::character varying AS "varchar",
            NULL::uuid AS uuid,
            NULL::uuid AS uuid,
            true
          WHERE sa.id IS NOT NULL AND (sa."groupApprovalResolution"::text = ANY (ARRAY['majority'::text, 'everyone'::text])) AND (sa."approvalStatus"::text = ANY (ARRAY['approved'::text, 'esign-initiated'::text])) AND sa."userId" IS NOT NULL AND NOT (EXISTS ( SELECT 1
                   FROM workflow."submissionApprovalsSubset" x
                  WHERE x."rfpSubmissionId" = sa."rfpSubmissionId" AND x."workflowLevelId" = sa."workflowLevelId" AND x."userId" = sa."userId" AND COALESCE(x."isActive", true) IS TRUE AND COALESCE(x."isProposalEvaluation", false) IS FALSE AND (x."approvalStatus"::text = ANY (ARRAY['approved'::text, 'esign-initiated'::text]))))) slot ON true
     LEFT JOIN "userAccess"."userProfiles" ups ON ups.id = slot."subsetUserId"
     LEFT JOIN "userAccess"."userProfiles" upsd ON upsd.id = slot."subsetDelegateUserId"
     LEFT JOIN vendor_clarifications vc ON vc."rfpSubmissionId" = rfp.id
     left join (select "rfpSubmissionId",count(*) as "documentCount" from forms."rfpDocuments" group by "rfpSubmissionId") 
     rfpd on rfpd."rfpSubmissionId"=rfp.id
  WHERE COALESCE(rfp."isActive", true) IS TRUE
  ORDER BY rfp."rfpNumber", sa."levelOrder", sa.id, slot."isAdminForceRow", slot."subsetApprovalId";


DROP FUNCTION IF EXISTS reports.get_rfp_form_ai(jsonb, int4, int4);

CREATE OR REPLACE FUNCTION reports.get_rfp_form_ai(
    p_filters jsonb DEFAULT '{}'::jsonb,
    p_page integer DEFAULT 1,
    p_page_size integer DEFAULT 10
)
RETURNS TABLE(
    "totalRowCount" bigint,
    "rfpSubmissionId" uuid,
    "rfpNumber" text,
    title text,
    "rfpStatus" text,
    "rfpCategory" text,
    "rfpType" text,
    priority text,
    "requestorName" text,
    "requestorEmail" text,
    "RfpDepartmentName" text,
    "budgetType" text,
    "budgetValue" numeric,
    "budgetMin" numeric,
    "budgetMax" numeric,
    "budgetCurrency" text,
    "taxIncluded" boolean,
    "submissionStartDate" date,
    "submissionDeadline" date,
    "evaluationStartDate" date,
    "rfpNumberEndsWith" text,
    "tabType" text,
    "workflowSetupName" text,
    "workflowSetupStatus" text,
    "setupLevelOrder" integer,
    "approverType" text,
    "conditionMatch" text,
    "levelDelegationApproval" boolean,
    "delegationApproverId" uuid,
    "delegationApproverEmail" text,
    "delegationApproverName" text,
    "workflowLevelStatus" text,
    "roleName" text,
    "roleId" uuid,
    "SubmissionApprovalDepartmentName" text,
    "approverUserName" text,
    "approverUserEmail" text,
    "isFinalApprover" boolean,
    "groupApprovalResolution" text,
    "actionAt" timestamp with time zone,
    "approvalComments" text,
    "isCompleteStep" boolean,
    esign boolean,
    "witnessSign" boolean,
    "isDelegated" boolean,
    "finalApproverRoleContains" text,
    "currentRoleContains" text,
    "isCurrentApprover" boolean,
    "approvalLevelCountMin" integer,
    "approvalLevelCountMax" integer,
    involvement text,
    "subsetApprovalStatus" text,
    "subsetApproverEmail" text,
    "subsetApproverName" text,
    "workflowApproverEmail" text,
    "workflowApproverName" text,
    "levelForceCompletedByAdmin" boolean,
    "levelActionSource" text,
    "vendorInvitations" jsonb,
    "proposalCount" integer,
    "submittedProposalCount" integer,
    proposals jsonb,
    "clarificationQuestionsCount" integer,
    "openClarificationCount" integer,
    "clarificationAnsweredCount" integer,
    "vendorInvitationSent" text,
    "proposalEvaluationStarted" text,
    "cancellationComments" text,
    "createdAt" timestamp with time zone,
    "updatedAt" timestamp with time zone,
    "isActive" boolean,
    "hasRfpDocuments" boolean,
    "documentCount" integer
)
LANGUAGE plpgsql
STABLE
AS $function$
DECLARE
    v_sql       text;
    v_where     text := '';
    v_key       text;
    v_value     jsonb;
    v_offset    integer;
    v_filter_a  text;
    v_from      text;
    v_to        text;
    v_col       text;
BEGIN
    IF p_page < 1 THEN
        RAISE EXCEPTION 'Page must be greater than or equal to 1';
    END IF;

    IF p_page_size < 1 OR p_page_size > 100 THEN
        RAISE EXCEPTION 'Page size must be between 1 and 100';
    END IF;

    v_offset := (p_page - 1) * p_page_size;

    FOR v_key, v_value IN
        SELECT key, value FROM jsonb_each(p_filters)
    LOOP
        IF v_key NOT IN (
            'rfpSubmissionId',
            'rfpNumber',
            'title',
            'rfpStatus',
            'rfpCategory',
            'rfpType',
            'priority',
            'requestorName',
            'requesterName',
            'requestorEmail',
            'RfpDepartmentName',
            'budgetType',
            'budgetValue',
            'budgetMin',
            'budgetMax',
            'budgetCurrency',
            'taxIncluded',
            'submissionStartDate',
            'submissionStartDateFrom',
            'submissionStartDateTo',
            'submissionDeadline',
            'submissionDeadlineFrom',
            'submissionDeadlineTo',
            'evaluationStartDate',
            'evaluationStartDateFrom',
            'evaluationStartDateTo',
            'rfpNumberEndsWith',
            'tabType',
            'workflowSetupName',
            'workflowSetupStatus',
            'setupLevelOrder',
            'approverType',
            'conditionMatch',
            'levelDelegationApproval',
            'delegationApproverId',
            'delegationApproverEmail',
            'delegationApproverName',
            'workflowLevelStatus',
            'roleName',
            'roleId',
            'SubmissionApprovalDepartmentName',
            'approverUserName',
            'approverUserEmail',
            'isFinalApprover',
            'groupApprovalResolution',
            'actionAt',
            'actionAtFrom',
            'actionAtTo',
            'isCompleteStep',
            'esign',
            'witnessSign',
            'isDelegated',
            'finalApproverRoleContains',
            'currentRoleContains',
            'isCurrentApprover',
            'approvalLevelCountMin',
            'approvalLevelCountMax',
            'involvement',
            'subsetApprovalStatus',
            'subsetApproverEmail',
            'subsetApproverName',
            'workflowApproverEmail',
            'workflowApproverName',
            'levelForceCompletedByAdmin',
            'levelActionSource',
            'proposalCount',
            'submittedProposalCount',
            'clarificationQuestionsCount',
            'openClarificationCount',
            'clarificationAnsweredCount',
            'vendorInvitationSent',
            'proposalEvaluationStarted',
            'createdAt',
            'createdAtFrom',
            'createdAtTo',
            'updatedAt',
            'updatedAtFrom',
            'updatedAtTo',
            'proposalId',
            'hasRfpDocuments',
            'documentCount',
            'isActive'
        ) THEN
            RAISE EXCEPTION 'Invalid filter column: %', v_key;
        END IF;

        IF v_key IN (
            'submissionStartDateFrom', 'submissionStartDateTo',
            'submissionDeadlineFrom', 'submissionDeadlineTo',
            'evaluationStartDateFrom', 'evaluationStartDateTo',
            'actionAtFrom', 'actionAtTo',
            'createdAtFrom', 'createdAtTo',
            'updatedAtFrom', 'updatedAtTo',
            'budgetMin', 'budgetMax'
        ) THEN
            CONTINUE;
        END IF;

        IF v_where <> '' THEN
            v_where := v_where || ' AND ';
        END IF;

        IF v_value = 'null'::jsonb THEN
            v_where := v_where || format('a.%I IS NULL', v_key);

        ELSIF v_key IN ('rfpSubmissionId', 'delegationApproverId') THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                IF jsonb_array_length(v_value) = 0 THEN
                    v_where := v_where || 'FALSE';
                ELSE
                    v_where := v_where || format(
                        'a.%I IN (SELECT jsonb_array_elements_text(%L::jsonb)::uuid)',
                        v_key,
                        v_value
                    );
                END IF;
            ELSE
                v_where := v_where || format(
                    'a.%I = %L::uuid',
                    v_key,
                    v_value #>> '{}'
                );
            END IF;

        ELSIF v_key = 'roleId' THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                IF jsonb_array_length(v_value) = 0 THEN
                    v_where := v_where || 'FALSE';
                ELSE
                    v_where := v_where || format(
$role$
(
    a."roleId" IN (SELECT jsonb_array_elements_text(%1$L::jsonb)::uuid)
    OR (
        LOWER(COALESCE(a."workflowLevelStatus", '')) = 'pending'
        AND EXISTS (
            SELECT 1
            FROM "userAccess"."delegateUserMapping" dum
            INNER JOIN "userAccess"."userMapping" owner_um
                ON owner_um."userId" = dum."userId"
               AND owner_um."isActive" = true
               AND owner_um."roleId" = a."roleId"
            INNER JOIN "userAccess"."userMapping" del_um
                ON del_um."userId" = dum."delegateUserId"
               AND del_um."isActive" = true
               AND del_um."roleId" IN (
                   SELECT jsonb_array_elements_text(%1$L::jsonb)::uuid
               )
            WHERE dum."isActive" = true
              AND (dum."userMappingId" IS NULL OR dum."userMappingId" = owner_um.id)
              AND dum."delegatesFrom" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date
              AND (
                  dum."delegateType" = 'always'
                  OR (
                      dum."delegateType" = 'until'
                      AND dum."delegatesTo" IS NOT NULL
                      AND dum."delegatesTo" >= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date
                  )
              )
        )
    )
)
$role$,
                        v_value
                    );
                END IF;
            ELSE
                v_where := v_where || format(
$role$
(
    a."roleId" = %1$L::uuid
    OR (
        LOWER(COALESCE(a."workflowLevelStatus", '')) = 'pending'
        AND EXISTS (
            SELECT 1
            FROM "userAccess"."delegateUserMapping" dum
            INNER JOIN "userAccess"."userMapping" owner_um
                ON owner_um."userId" = dum."userId"
               AND owner_um."isActive" = true
               AND owner_um."roleId" = a."roleId"
            INNER JOIN "userAccess"."userMapping" del_um
                ON del_um."userId" = dum."delegateUserId"
               AND del_um."isActive" = true
               AND del_um."roleId" = %1$L::uuid
            WHERE dum."isActive" = true
              AND (dum."userMappingId" IS NULL OR dum."userMappingId" = owner_um.id)
              AND dum."delegatesFrom" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date
              AND (
                  dum."delegateType" = 'always'
                  OR (
                      dum."delegateType" = 'until'
                      AND dum."delegatesTo" IS NOT NULL
                      AND dum."delegatesTo" >= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date
                  )
              )
        )
    )
)
$role$,
                    v_value #>> '{}'
                );
            END IF;

        ELSIF v_key = 'proposalId' THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                IF jsonb_array_length(v_value) = 0 THEN
                    v_where := v_where || 'FALSE';
                ELSE
                    v_where := v_where || format(
                        '(COALESCE(a.proposals->''proposalIds'', ''[]''::jsonb)
                          ?| ARRAY(SELECT jsonb_array_elements_text(%L::jsonb)))',
                        v_value
                    );
                END IF;
            ELSE
                v_where := v_where || format(
                    '(COALESCE(a.proposals->''proposalIds'', ''[]''::jsonb) ? %L)',
                    v_value #>> '{}'
                );
            END IF;

        ELSIF v_key IN ('requestorName', 'requesterName') THEN
            v_where := v_where || format(
                'a."requestorName" ILIKE %L',
                '%' || (v_value #>> '{}') || '%'
            );

        ELSIF v_key IN (
            'approverUserName',
            'subsetApproverName',
            'workflowApproverName',
            'delegationApproverName',
            'title',
            'workflowSetupName',
            'roleName',
            'RfpDepartmentName',
            'SubmissionApprovalDepartmentName'
        ) THEN
            v_where := v_where || format(
                'a.%I ILIKE %L',
                v_key,
                '%' || (v_value #>> '{}') || '%'
            );

        ELSIF v_key = 'rfpNumberEndsWith' THEN
            v_where := v_where || format(
                'a.%I ILIKE %L',
                v_key,
                '%' || (v_value #>> '{}')
            );

        ELSIF v_key IN (
            'submissionStartDate',
            'submissionDeadline',
            'evaluationStartDate',
            'actionAt',
            'createdAt',
            'updatedAt'
        ) THEN
            IF jsonb_typeof(v_value) = 'object' THEN
                v_from := NULLIF(trim(v_value->>'from'), '');
                v_to   := NULLIF(trim(v_value->>'to'), '');
                IF v_from IS NULL AND v_to IS NULL THEN
                    v_where := v_where || 'TRUE';
                ELSE
                    v_where := v_where || (
                        SELECT string_agg(part, ' AND ')
                        FROM (
                            SELECT CASE
                                WHEN v_key IN ('actionAt', 'createdAt', 'updatedAt') AND v_from IS NOT NULL
                                    THEN format('a.%I::date >= %L::date', v_key, v_from)
                                WHEN v_from IS NOT NULL
                                    THEN format('a.%I >= %L::date', v_key, v_from)
                            END AS part
                            UNION ALL
                            SELECT CASE
                                WHEN v_key IN ('actionAt', 'createdAt', 'updatedAt') AND v_to IS NOT NULL
                                    THEN format('a.%I::date <= %L::date', v_key, v_to)
                                WHEN v_to IS NOT NULL
                                    THEN format('a.%I <= %L::date', v_key, v_to)
                            END
                        ) s
                        WHERE part IS NOT NULL
                    );
                END IF;
            ELSE
                IF v_key IN ('actionAt', 'createdAt', 'updatedAt') THEN
                    v_where := v_where || format('a.%I::date = %L::date', v_key, v_value #>> '{}');
                ELSE
                    v_where := v_where || format('a.%I = %L::date', v_key, v_value #>> '{}');
                END IF;
            END IF;

        ELSIF v_key IN (
            'rfpStatus',
            'workflowLevelStatus',
            'workflowSetupStatus',
            'subsetApprovalStatus',
            'tabType',
            'involvement',
            'levelActionSource',
            'vendorInvitationSent',
            'proposalEvaluationStarted',
            'approverType',
            'conditionMatch',
            'groupApprovalResolution',
            'budgetType',
            'rfpCategory',
            'rfpType',
            'priority'
        ) THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                IF jsonb_array_length(v_value) = 0 THEN
                    v_where := v_where || 'FALSE';
                ELSE
                    v_where := v_where || format(
                        'LOWER(a.%I::text) IN (SELECT LOWER(x) FROM jsonb_array_elements_text(%L::jsonb) AS x)',
                        v_key,
                        v_value
                    );
                END IF;
            ELSE
                v_where := v_where || format(
                    'LOWER(a.%I::text) = LOWER(%L)',
                    v_key,
                    v_value #>> '{}'
                );
            END IF;

        ELSIF jsonb_typeof(v_value) = 'boolean' THEN
            v_where := v_where || format('a.%I = %s', v_key, v_value::text);

        ELSIF jsonb_typeof(v_value) = 'number' THEN
            v_where := v_where || format('a.%I = %s', v_key, v_value::text);

        ELSE
            v_where := v_where || format('a.%I::text = %L', v_key, v_value #>> '{}');
        END IF;
    END LOOP;

    FOR v_col, v_from, v_to IN
        SELECT * FROM (VALUES
            ('submissionStartDate',
             NULLIF(trim(p_filters->>'submissionStartDateFrom'), ''),
             NULLIF(trim(p_filters->>'submissionStartDateTo'), '')),
            ('submissionDeadline',
             NULLIF(trim(p_filters->>'submissionDeadlineFrom'), ''),
             NULLIF(trim(p_filters->>'submissionDeadlineTo'), '')),
            ('evaluationStartDate',
             NULLIF(trim(p_filters->>'evaluationStartDateFrom'), ''),
             NULLIF(trim(p_filters->>'evaluationStartDateTo'), '')),
            ('actionAt',
             NULLIF(trim(p_filters->>'actionAtFrom'), ''),
             NULLIF(trim(p_filters->>'actionAtTo'), '')),
            ('createdAt',
             NULLIF(trim(p_filters->>'createdAtFrom'), ''),
             NULLIF(trim(p_filters->>'createdAtTo'), '')),
            ('updatedAt',
             NULLIF(trim(p_filters->>'updatedAtFrom'), ''),
             NULLIF(trim(p_filters->>'updatedAtTo'), ''))
        ) AS t(col, dfrom, dto)
    LOOP
        IF v_from IS NOT NULL THEN
            IF v_where <> '' THEN v_where := v_where || ' AND '; END IF;
            IF v_col IN ('actionAt', 'createdAt', 'updatedAt') THEN
                v_where := v_where || format('a.%I::date >= %L::date', v_col, v_from);
            ELSE
                v_where := v_where || format('a.%I >= %L::date', v_col, v_from);
            END IF;
        END IF;
        IF v_to IS NOT NULL THEN
            IF v_where <> '' THEN v_where := v_where || ' AND '; END IF;
            IF v_col IN ('actionAt', 'createdAt', 'updatedAt') THEN
                v_where := v_where || format('a.%I::date <= %L::date', v_col, v_to);
            ELSE
                v_where := v_where || format('a.%I <= %L::date', v_col, v_to);
            END IF;
        END IF;
    END LOOP;

    IF p_filters ? 'budgetMin' AND jsonb_typeof(p_filters->'budgetMin') = 'number' THEN
        IF v_where <> '' THEN v_where := v_where || ' AND '; END IF;
        v_where := v_where || format('a."budgetValue" >= %s', p_filters->>'budgetMin');
    END IF;

    IF p_filters ? 'budgetMax' AND jsonb_typeof(p_filters->'budgetMax') = 'number' THEN
        IF v_where <> '' THEN v_where := v_where || ' AND '; END IF;
        v_where := v_where || format('a."budgetValue" <= %s', p_filters->>'budgetMax');
    END IF;

    v_filter_a := CASE WHEN v_where <> '' THEN ' WHERE ' || v_where ELSE '' END;

    v_sql := format(
$q$
        WITH filtered AS (
            SELECT a.*
            FROM reports."rfpFormAiView" a
            %s
        ),
        page_ids AS (
            SELECT s."rfpSubmissionId"
            FROM (
                SELECT DISTINCT ON (f."rfpSubmissionId")
                    f."rfpSubmissionId",
                    f."rfpNumber"
                FROM filtered f
                ORDER BY f."rfpSubmissionId", f."rfpNumber"
            ) s
            ORDER BY s."rfpNumber", s."rfpSubmissionId"
            LIMIT %s OFFSET %s
        )
        SELECT
            (SELECT COUNT(DISTINCT f2."rfpSubmissionId")::bigint FROM filtered f2) AS "totalRowCount",
            f."rfpSubmissionId",
            f."rfpNumber"::text,
            f.title::text,
            f."rfpStatus"::text,
            f."rfpCategory"::text,
            f."rfpType"::text,
            f.priority::text,
            f."requestorName"::text,
            f."requestorEmail"::text,
            f."RfpDepartmentName"::text,
            f."budgetType"::text,
            f."budgetValue"::numeric,
            f."budgetMin"::numeric,
            f."budgetMax"::numeric,
            f."budgetCurrency"::text,
            f."taxIncluded"::boolean,
            f."submissionStartDate"::date,
            f."submissionDeadline"::date,
            f."evaluationStartDate"::date,
            f."rfpNumberEndsWith"::text,
            f."tabType"::text,
            f."workflowSetupName"::text,
            f."workflowSetupStatus"::text,
            f."setupLevelOrder"::integer,
            f."approverType"::text,
            f."conditionMatch"::text,
            f."levelDelegationApproval"::boolean,
            f."delegationApproverId",
            f."delegationApproverEmail"::text,
            f."delegationApproverName"::text,
            f."workflowLevelStatus"::text,
            f."roleName"::text,
            f."roleId",
            f."SubmissionApprovalDepartmentName"::text,
            f."approverUserName"::text,
            f."approverUserEmail"::text,
            f."isFinalApprover"::boolean,
            f."groupApprovalResolution"::text,
            f."actionAt"::timestamptz,
            f."approvalComments"::text,
            f."isCompleteStep"::boolean,
            f.esign::boolean,
            f."witnessSign"::boolean,
            f."isDelegated"::boolean,
            f."finalApproverRoleContains"::text,
            f."currentRoleContains"::text,
            f."isCurrentApprover"::boolean,
            f."approvalLevelCountMin"::integer,
            f."approvalLevelCountMax"::integer,
            f.involvement::text,
            f."subsetApprovalStatus"::text,
            f."subsetApproverEmail"::text,
            f."subsetApproverName"::text,
            f."workflowApproverEmail"::text,
            f."workflowApproverName"::text,
            f."levelForceCompletedByAdmin"::boolean,
            f."levelActionSource"::text,
            f."vendorInvitations"::jsonb,
            f."proposalCount"::integer,
            f."submittedProposalCount"::integer,
            f.proposals::jsonb,
            f."clarificationQuestionsCount"::integer,
            f."openClarificationCount"::integer,
            f."clarificationAnsweredCount"::integer,
            f."vendorInvitationSent"::text,
            f."proposalEvaluationStarted"::text,
            f."cancellationComments"::text,
            f."createdAt"::timestamptz,
            f."updatedAt"::timestamptz,
            f."isActive"::boolean,
            f."hasRfpDocuments"::boolean,
            COALESCE(f."documentCount", 0)::integer
        FROM filtered f
        INNER JOIN page_ids p ON p."rfpSubmissionId" = f."rfpSubmissionId"
        ORDER BY f."rfpNumber", f."setupLevelOrder", f."actionAt", f."subsetApproverEmail"
$q$,
        v_filter_a,
        p_page_size,
        v_offset
    );

    RETURN QUERY EXECUTE v_sql;
END;
$function$;
