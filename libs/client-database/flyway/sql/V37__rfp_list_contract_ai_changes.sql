-- Vendor NDA rejected: tenant admin rejects a signed NDA → that vendor.
-- recipient_name is the organisation name. Reason is organisations.rejectComments.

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
    'Vendor NDA Rejected',
    'vendor_nda_rejected',
    'Sent to the vendor when the tenant admin rejects their signed NDA.',
    '"{{recipient_name}}", "{{reason}}", "{{action_link}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{recipient_name}}", "{{reason}}", "{{action_link}}"'
WHERE code = 'vendor_nda_rejected';

UPDATE notifications."notificationTemplateTypes" ntt
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE m.code = 'vendor_management'
  AND ntt.code = 'vendor_nda_rejected';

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
        'vendor_nda_rejected',
        'Vendor NDA Rejected Template',
        'Your NDA was rejected',
        $html$<div><span style="font-size: 14px;">Dear {{recipient_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your NDA has been rejected.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Reason: {{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please review the reason and upload a new signed NDA using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;"><a href="{{action_link}}">{{action_link}}</a></span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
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


DROP FUNCTION IF EXISTS reports.get_contract_form_ai(text, _text, jsonb, int4, int4, _text, text);

CREATE OR REPLACE FUNCTION reports.get_contract_form_ai(p_email text, p_tab_types text[] DEFAULT NULL::text[], p_filters jsonb DEFAULT '{}'::jsonb, p_page integer DEFAULT 1, p_page_size integer DEFAULT 10, p_sort_columns text[] DEFAULT NULL::text[], p_sort_order text DEFAULT 'DESC'::text)
 RETURNS TABLE("totalRowCount" bigint, "submissionId" uuid, "formSubmissionsCode" text, "formSubmissionStatus" text, title text, "formTypeCode" text, "formTypeName" text, "createdSource" text, "requestorName" text, "requestorEmail" text, "vendorName" text, "vendorCode" text, "FormSubmissionDepartmentName" text, "FormSubmissionDepartmentCode" text, "budgetValue" numeric, "budgetMin" numeric, "budgetMax" numeric, "budgetCurrency" text, "contractStartDate" date, "contractEndDate" date, "renewalWindowDays" integer, "renewalDaysLeft" integer, "canRenew" boolean, "formSubmissionCodeEndsWith" text, "contractCodeEndsWith" text, "tabType" text, "levelOrder" integer, "approverType" text, "levelDelegationApproval" boolean, "delegationApproverId" uuid, "delegationApproverEmail" text, "delegationApproverName" text, "workflowStatus" text, "roleName" text, "approverUserName" text, "approverUserEmail" text, "isFinalApprover" boolean, "groupApprovalResolution" text, "actionAt" timestamp with time zone, "approvalComments" text, "isCompleteStep" boolean, esign boolean, "witnessSign" boolean, "isDelegated" boolean, "finalApproverRoleContains" text, "currentRoleContains" text, "isCurrentApprover" boolean, "approvalLevelCountMin" integer, "approvalLevelCountMax" integer, involvement text, "subsetApprovalStatus" text, "subsetApproverEmail" text, "subsetApproverName" text, "workflowApproverEmail" text, "workflowApproverName" text, "levelForceCompletedByAdmin" boolean, "levelActionSource" text, "contractCode" text, "contractName" text, "contractRepositoryStatus" text, "inContractRepository" boolean, "parentContractCode" text, "parentContractName" text, "parentContractStatus" text, "parentSubmissionId" uuid, "hasParentContract" boolean, "linkedContracts" jsonb, "linkedContractCount" integer, "hasLinkedContracts" boolean, "aiDocumentCount" integer, "aiDocumentSummary" jsonb, msa boolean, "msaType" text, "hasSupportingDocuments" boolean, "supportingDocumentCount" integer, "counterpartySign" boolean, "formFields" jsonb, "fieldCount" integer, "formTemplateFieldCount" integer, "subsetApprovals" jsonb, "createdAt" timestamp with time zone, "updatedAt" timestamp with time zone, "isActive" boolean)
 LANGUAGE plpgsql
 STABLE
AS $function$
DECLARE
    v_email text := lower(btrim(COALESCE(p_email, '')));
    v_is_admin boolean := false;
    v_allowed text[] := ARRAY[]::text[];
    v_tabs text[] := ARRAY[]::text[];
    v_scope_ids uuid[] := ARRAY[]::uuid[];
    v_sql text;
    v_where text := '';
    v_key text;
    v_value jsonb;
    v_offset integer;
    v_filter_a text;
    v_from text;
    v_to text;
    v_col text;
    v_has_level_filter boolean := false;
    v_page_cap integer := 1000000;
    v_ctes text;
    v_sort_cols text[];
    v_sort_dir text;
    v_sort_col text;
    v_sort_i integer := 0;
    v_default_sort boolean := false;
    v_select_sort text := '';
    v_order_inner text := '';
    v_order_outer text := '';
    v_order_final text := '';
BEGIN
    IF v_email = '' THEN
        RAISE EXCEPTION 'p_email is required';
    END IF;

    IF p_page < 1 THEN
        RAISE EXCEPTION 'Page must be greater than or equal to 1';
    END IF;

    IF p_page_size < 1 OR p_page_size > 100 THEN
        RAISE EXCEPTION 'Page size must be between 1 and 100';
    END IF;

    v_offset := (p_page - 1) * p_page_size;

    SELECT EXISTS (
        SELECT 1
        FROM "userAccess"."userProfiles" up
        INNER JOIN "userAccess"."userMappings" um
            ON um."userId" = up.id AND COALESCE(um."isActive", true)
        INNER JOIN "userAccess".roles r
            ON r.id = um."roleId" AND COALESCE(r."isActive", true)
        WHERE lower(up.email) = v_email
          AND lower(r.code) = 'admin'
    ) INTO v_is_admin;

    IF v_is_admin THEN
        v_allowed := ARRAY[
            'myRequest',
            'teamRequest',
            'pendingApproval',
            'approvedRequest',
            'esignInitiated',
            'contractRepositoryMy',
            'contractRepositoryTeam'
        ];
    ELSE
        SELECT COALESCE(array_agg(DISTINCT x.tab), ARRAY[]::text[])
        INTO v_allowed
        FROM (
            SELECT CASE c.code
                WHEN 'view_contract_my_request_tab' THEN 'myRequest'
                WHEN 'view_contract_team_request_tab' THEN 'teamRequest'
                WHEN 'view_contract_approve_list_tab' THEN 'pendingApproval'
                WHEN 'view_contract_approved_list_tab' THEN 'approvedRequest'
                WHEN 'view_contract_esign_initiated_tab' THEN 'esignInitiated'
                WHEN 'view_contract_repository_my_tab' THEN 'contractRepositoryMy'
                WHEN 'view_contract_repository_team_tab' THEN 'contractRepositoryTeam'
            END AS tab
            FROM "userAccess"."userProfiles" up
            INNER JOIN "userAccess"."userMappings" um
                ON um."userId" = up.id AND COALESCE(um."isActive", true)
            INNER JOIN "userAccess".roles r
                ON r.id = um."roleId" AND COALESCE(r."isActive", true)
            INNER JOIN "userAccess"."rolePermissions" rp
                ON rp."roleId" = r.id AND COALESCE(rp."isActive", true)
            INNER JOIN "userAccess".components c
                ON c.id = rp."componentId" AND COALESCE(c."isActive", true)
            WHERE lower(up.email) = v_email
              AND c.code IN (
                  'view_contract_my_request_tab',
                  'view_contract_team_request_tab',
                  'view_contract_approve_list_tab',
                  'view_contract_approved_list_tab',
                  'view_contract_esign_initiated_tab',
                  'view_contract_repository_my_tab',
                  'view_contract_repository_team_tab'
              )
        ) x
        WHERE x.tab IS NOT NULL;
    END IF;

    IF p_tab_types IS NULL OR cardinality(p_tab_types) = 0 THEN
        v_tabs := v_allowed;
    ELSE
        SELECT COALESCE(array_agg(DISTINCT t), ARRAY[]::text[])
        INTO v_tabs
        FROM (
            SELECT u AS t
            FROM unnest(p_tab_types) AS u
            WHERE u = ANY (v_allowed)

            UNION

            SELECT x.t
            FROM unnest(p_tab_types) AS u
            CROSS JOIN LATERAL (
                VALUES ('contractRepositoryMy'), ('contractRepositoryTeam')
            ) AS x(t)
            WHERE u = 'contractRepository'
              AND x.t = ANY (v_allowed)
        ) s;
    END IF;

    IF v_tabs IS NULL OR cardinality(v_tabs) = 0 THEN
        RETURN;
    END IF;

    IF 'myRequest' = ANY (v_tabs) THEN
        v_scope_ids := v_scope_ids || ARRAY(
            SELECT DISTINCT s."submissionId"
            FROM reports.get_my_request_submissions_summary_by_email(p_email) s
            WHERE s."submissionId" IS NOT NULL
        );
    END IF;

    IF 'teamRequest' = ANY (v_tabs) THEN
        v_scope_ids := v_scope_ids || ARRAY(
            SELECT DISTINCT s."submissionId"
            FROM reports.get_team_request_submissions_summary_by_email(
                p_email, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, v_page_cap
            ) s
            WHERE s."submissionId" IS NOT NULL
        );
    END IF;

    IF 'pendingApproval' = ANY (v_tabs) THEN
        v_scope_ids := v_scope_ids || ARRAY(
            SELECT DISTINCT s."submissionId"
            FROM reports.get_pending_approval_submissions_by_email(
                p_email, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, v_page_cap
            ) s
            WHERE s."submissionId" IS NOT NULL
        );
    END IF;

    IF 'approvedRequest' = ANY (v_tabs) THEN
        v_scope_ids := v_scope_ids || ARRAY(
            SELECT DISTINCT s."submissionId"
            FROM reports.get_approved_request_submissions_summary_by_email(
                p_email, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, v_page_cap
            ) s
            WHERE s."submissionId" IS NOT NULL
        );
    END IF;

    IF 'esignInitiated' = ANY (v_tabs) THEN
        v_scope_ids := v_scope_ids || ARRAY(
            SELECT DISTINCT s."submissionId"
            FROM reports.get_esign_initiated_submissions_summary_by_email(
                p_email, NULL, NULL, NULL, NULL, NULL, NULL, 1, v_page_cap
            ) s
            WHERE s."submissionId" IS NOT NULL
        );
    END IF;

    IF 'contractRepositoryMy' = ANY (v_tabs) THEN
        v_scope_ids := v_scope_ids || ARRAY(
            SELECT DISTINCT cd."submissionRefId"
            FROM contracts."contractDetails" cd
            INNER JOIN forms."formSubmissions" fs ON fs.id = cd."submissionRefId"
            INNER JOIN "userAccess"."userProfiles" up ON up.id = fs."createdBy"
            WHERE COALESCE(cd."isActive", true)
              AND cd."submissionRefId" IS NOT NULL
              AND lower(up.email) = v_email
        );
    END IF;

    IF 'contractRepositoryTeam' = ANY (v_tabs) THEN
        IF v_is_admin THEN
            v_scope_ids := v_scope_ids || ARRAY(
                SELECT DISTINCT cd."submissionRefId"
                FROM contracts."contractDetails" cd
                WHERE COALESCE(cd."isActive", true)
                  AND cd."submissionRefId" IS NOT NULL
            );
        ELSE
            v_scope_ids := v_scope_ids || ARRAY(
                SELECT DISTINCT cd."submissionRefId"
                FROM contracts."contractDetails" cd
                WHERE COALESCE(cd."isActive", true)
                  AND cd."submissionRefId" IS NOT NULL
                  AND cd."departmentId" IN (
                      SELECT um."departmentId"
                      FROM "userAccess"."userMappings" um
                      INNER JOIN "userAccess"."userProfiles" up ON up.id = um."userId"
                      WHERE lower(up.email) = v_email
                        AND COALESCE(um."isActive", true)
                  )
            );
        END IF;
    END IF;

    SELECT COALESCE(array_agg(DISTINCT x), ARRAY[]::uuid[])
    INTO v_scope_ids
    FROM unnest(v_scope_ids) AS x
    WHERE x IS NOT NULL;

    IF v_scope_ids IS NULL OR cardinality(v_scope_ids) = 0 THEN
        RETURN;
    END IF;

    v_has_level_filter := (
        p_filters ? 'isCurrentApprover'
        OR p_filters ? 'isFinalApprover'
        OR p_filters ? 'currentRoleContains'
        OR p_filters ? 'finalApproverRoleContains'
    );

    FOR v_key, v_value IN
        SELECT key, value FROM jsonb_each(COALESCE(p_filters, '{}'::jsonb))
    LOOP
        IF v_key NOT IN (
            'submissionId',
            'formSubmissionsCode',
            'formSubmissionStatus',
            'title',
            'formTypeCode',
            'formTypeName',
            'createdSource',
            'requestorName',
            'requesterName',
            'requestorEmail',
            'vendorName',
            'vendorCode',
            'FormSubmissionDepartmentName',
            'FormSubmissionDepartmentCode',
            'budgetValue',
            'budgetMin',
            'budgetMax',
            'budgetCurrency',
            'contractStartDate',
            'contractStartDateFrom',
            'contractStartDateTo',
            'contractEndDate',
            'contractEndDateFrom',
            'contractEndDateTo',
            'renewalWindowDays',
            'renewalDaysLeft',
            'canRenew',
            'formSubmissionCodeEndsWith',
            'contractCodeEndsWith',
            'tabType',
            'levelOrder',
            'approverType',
            'levelDelegationApproval',
            'delegationApproverId',
            'delegationApproverEmail',
            'delegationApproverName',
            'workflowStatus',
            'roleName',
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
            'contractCode',
            'contractName',
            'contractRepositoryStatus',
            'inContractRepository',
            'parentContractCode',
            'parentContractName',
            'parentContractStatus',
            'parentSubmissionId',
            'hasParentContract',
            'linkedContractCount',
            'hasLinkedContracts',
            'aiDocumentCount',
            'msa',
            'msaType',
            'hasSupportingDocuments',
            'supportingDocumentCount',
            'counterpartySign',
            'formField',
            'fieldCount',
            'formTemplateFieldCount',
            'createdAt',
            'createdAtFrom',
            'createdAtTo',
            'updatedAt',
            'updatedAtFrom',
            'updatedAtTo',
            'isActive'
        ) THEN
            RAISE EXCEPTION 'Invalid filter column: %', v_key;
        END IF;

        IF v_key IN (
            'contractStartDateFrom', 'contractStartDateTo',
            'contractEndDateFrom', 'contractEndDateTo',
            'actionAtFrom', 'actionAtTo',
            'createdAtFrom', 'createdAtTo',
            'updatedAtFrom', 'updatedAtTo',
            'budgetMin', 'budgetMax',
            'approvalLevelCountMin', 'approvalLevelCountMax'
        ) THEN
            CONTINUE;
        END IF;

        IF v_where <> '' THEN
            v_where := v_where || ' AND ';
        END IF;

        IF v_value = 'null'::jsonb THEN
            v_where := v_where || format('a.%I IS NULL', v_key);

        ELSIF v_key IN ('submissionId', 'delegationApproverId', 'parentSubmissionId') THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                IF jsonb_array_length(v_value) = 0 THEN
                    v_where := v_where || 'FALSE';
                ELSE
                    v_where := v_where || format(
                        'a.%I IN (SELECT jsonb_array_elements_text(%L::jsonb)::uuid)',
                        v_key, v_value
                    );
                END IF;
            ELSE
                v_where := v_where || format('a.%I = %L::uuid', v_key, v_value #>> '{}');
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
            'vendorName',
            'contractName',
            'parentContractName',
            'contractCode',
            'parentContractCode',
            'formSubmissionsCode'
        ) THEN
            v_where := v_where || format(
                'a.%I ILIKE %L',
                v_key,
                '%' || (v_value #>> '{}') || '%'
            );

        ELSIF v_key IN (
            'roleName',
            'FormSubmissionDepartmentName',
            'FormSubmissionDepartmentCode',
            'requestorEmail',
            'approverUserEmail',
            'subsetApproverEmail',
            'workflowApproverEmail',
            'delegationApproverEmail'
        ) THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                IF jsonb_array_length(v_value) = 0 THEN
                    v_where := v_where || 'FALSE';
                ELSE
                    v_where := v_where || format(
                        'LOWER(a.%I::text) IN (SELECT LOWER(x) FROM jsonb_array_elements_text(%L::jsonb) AS x)',
                        v_key, v_value
                    );
                END IF;
            ELSE
                v_where := v_where || format(
                    'LOWER(a.%I::text) = LOWER(%L)',
                    v_key, v_value #>> '{}'
                );
            END IF;

        ELSIF v_key IN ('formSubmissionCodeEndsWith', 'contractCodeEndsWith') THEN
            v_where := v_where || format(
                'a.%I ILIKE %L',
                v_key,
                '%' || (v_value #>> '{}')
            );

        ELSIF v_key IN ('currentRoleContains', 'finalApproverRoleContains') THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                IF jsonb_array_length(v_value) = 0 THEN
                    v_where := v_where || 'FALSE';
                ELSE
                    v_where := v_where || format(
                        'LOWER(COALESCE(a.%I, '''')) IN (SELECT LOWER(x) FROM jsonb_array_elements_text(%L::jsonb) AS x)',
                        v_key, v_value
                    );
                END IF;
            ELSE
                v_where := v_where || format(
                    'LOWER(COALESCE(a.%I, '''')) = LOWER(%L)',
                    v_key, v_value #>> '{}'
                );
            END IF;

        ELSIF v_key IN (
            'contractStartDate', 'contractEndDate',
            'actionAt', 'createdAt', 'updatedAt'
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
            'formSubmissionStatus',
            'workflowStatus',
            'subsetApprovalStatus',
            'tabType',
            'involvement',
            'levelActionSource',
            'approverType',
            'groupApprovalResolution',
            'contractRepositoryStatus',
            'parentContractStatus',
            'msaType',
            'formTypeCode',
            'formTypeName',
            'createdSource',
            'budgetCurrency',
            'vendorCode'
        ) THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                IF jsonb_array_length(v_value) = 0 THEN
                    v_where := v_where || 'FALSE';
                ELSE
                    v_where := v_where || format(
                        'LOWER(a.%I::text) IN (SELECT LOWER(x) FROM jsonb_array_elements_text(%L::jsonb) AS x)',
                        v_key, v_value
                    );
                END IF;
            ELSE
                v_where := v_where || format(
                    'LOWER(a.%I::text) = LOWER(%L)',
                    v_key, v_value #>> '{}'
                );
            END IF;

        ELSIF v_key = 'formField' AND jsonb_typeof(v_value) = 'array' THEN
            IF jsonb_array_length(v_value) = 0 THEN
                v_where := v_where || 'FALSE';
            ELSE
                v_where := v_where || (
                    SELECT string_agg(
                        format(
                            'EXISTS (
                                SELECT 1
                                FROM jsonb_array_elements(a."formFields") elem
                                WHERE elem->>''fieldName'' ILIKE %L
                                  AND elem->>''fieldValue'' ILIKE %L
                             )',
                            e->>'name',
                            '%' || COALESCE(e->>'value', '') || '%'
                        ),
                        ' AND '
                    )
                    FROM jsonb_array_elements(v_value) e
                );
            END IF;

        ELSIF v_key = 'formField' AND jsonb_typeof(v_value) = 'object' THEN
            v_where := v_where || format(
                'EXISTS (
                    SELECT 1
                    FROM jsonb_array_elements(a."formFields") elem
                    WHERE elem->>''fieldName'' ILIKE %L
                      AND elem->>''fieldValue'' ILIKE %L
                 )',
                v_value->>'name',
                '%' || COALESCE(v_value->>'value', '') || '%'
            );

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
            ('contractStartDate',
             NULLIF(trim(p_filters->>'contractStartDateFrom'), ''),
             NULLIF(trim(p_filters->>'contractStartDateTo'), '')),
            ('contractEndDate',
             NULLIF(trim(p_filters->>'contractEndDateFrom'), ''),
             NULLIF(trim(p_filters->>'contractEndDateTo'), '')),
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

    IF p_filters ? 'approvalLevelCountMin' AND jsonb_typeof(p_filters->'approvalLevelCountMin') = 'number' THEN
        IF v_where <> '' THEN v_where := v_where || ' AND '; END IF;
        v_where := v_where || format('a."approvalLevelCountMin" >= %s', p_filters->>'approvalLevelCountMin');
    END IF;

    IF p_filters ? 'approvalLevelCountMax' AND jsonb_typeof(p_filters->'approvalLevelCountMax') = 'number' THEN
        IF v_where <> '' THEN v_where := v_where || ' AND '; END IF;
        v_where := v_where || format('a."approvalLevelCountMax" <= %s', p_filters->>'approvalLevelCountMax');
    END IF;

    v_filter_a := CASE WHEN v_where <> '' THEN ' AND ' || v_where ELSE '' END;

    v_sort_dir := upper(btrim(COALESCE(p_sort_order, 'DESC')));
    IF v_sort_dir NOT IN ('ASC', 'DESC') THEN
        RAISE EXCEPTION 'p_sort_order must be ASC or DESC';
    END IF;

    IF p_sort_columns IS NULL OR cardinality(p_sort_columns) = 0 THEN
        v_sort_cols := ARRAY['createdAt'];
        v_default_sort := true;
    ELSE
        v_sort_cols := p_sort_columns;
        v_default_sort := false;
    END IF;

    FOREACH v_sort_col IN ARRAY v_sort_cols
    LOOP
        IF v_sort_col NOT IN (
            'submissionId',
            'formSubmissionsCode',
            'formSubmissionStatus',
            'title',
            'formTypeCode',
            'formTypeName',
            'createdSource',
            'requestorName',
            'requestorEmail',
            'vendorName',
            'vendorCode',
            'FormSubmissionDepartmentName',
            'FormSubmissionDepartmentCode',
            'budgetValue',
            'budgetMin',
            'budgetMax',
            'budgetCurrency',
            'contractStartDate',
            'contractEndDate',
            'renewalWindowDays',
            'renewalDaysLeft',
            'canRenew',
            'formSubmissionCodeEndsWith',
            'contractCodeEndsWith',
            'tabType',
            'levelOrder',
            'approverType',
            'levelDelegationApproval',
            'delegationApproverId',
            'delegationApproverEmail',
            'delegationApproverName',
            'workflowStatus',
            'roleName',
            'approverUserName',
            'approverUserEmail',
            'isFinalApprover',
            'groupApprovalResolution',
            'actionAt',
            'approvalComments',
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
            'contractCode',
            'contractName',
            'contractRepositoryStatus',
            'inContractRepository',
            'parentContractCode',
            'parentContractName',
            'parentContractStatus',
            'parentSubmissionId',
            'hasParentContract',
            'linkedContractCount',
            'hasLinkedContracts',
            'aiDocumentCount',
            'msa',
            'msaType',
            'hasSupportingDocuments',
            'supportingDocumentCount',
            'counterpartySign',
            'fieldCount',
            'formTemplateFieldCount',
            'createdAt',
            'updatedAt',
            'isActive'
        ) THEN
            RAISE EXCEPTION 'Invalid sort column: %', v_sort_col;
        END IF;

        v_sort_i := v_sort_i + 1;
        v_select_sort := v_select_sort || format(', f.%I AS sort_%s', v_sort_col, v_sort_i);

        IF v_order_inner <> '' THEN
            v_order_inner := v_order_inner || ', ';
            v_order_outer := v_order_outer || ', ';
            v_order_final := v_order_final || ', ';
        END IF;

        v_order_inner := v_order_inner || format('f.%I %s NULLS LAST', v_sort_col, v_sort_dir);
        v_order_outer := v_order_outer || format('s.sort_%s %s NULLS LAST', v_sort_i, v_sort_dir);
        v_order_final := v_order_final || format('f.%I %s NULLS LAST', v_sort_col, v_sort_dir);
    END LOOP;

    v_order_inner := 'f."submissionId", ' || v_order_inner
        || ', f."levelOrder" NULLS LAST, f."subsetApproverEmail" NULLS LAST';
    v_order_outer := v_order_outer || ', s."submissionId"';

    IF v_default_sort THEN
        v_order_final := format(
            'f."createdAt" %s NULLS LAST, COALESCE(f."contractCode", f."formSubmissionsCode"), f."levelOrder" NULLS LAST, f."subsetApproverEmail" NULLS LAST',
            v_sort_dir
        );
    ELSE
        v_order_final := v_order_final
            || ', f."submissionId", f."levelOrder" NULLS LAST, f."subsetApproverEmail" NULLS LAST';
    END IF;

    IF v_has_level_filter THEN
        v_ctes :=
$q$
WITH scoped AS (
    SELECT a.*
    FROM reports."contractFormAiView" a
    WHERE a."submissionId" = ANY (%1$L::uuid[])
    %2$s
),
match_ids AS (
    SELECT DISTINCT s."submissionId"
    FROM scoped s
),
filtered AS (
    SELECT a.*
    FROM reports."contractFormAiView" a
    WHERE a."submissionId" = ANY (%1$L::uuid[])
      AND a."submissionId" IN (SELECT m."submissionId" FROM match_ids m)
),
$q$;
    ELSE
        v_ctes :=
$q$
WITH filtered AS (
    SELECT a.*
    FROM reports."contractFormAiView" a
    WHERE a."submissionId" = ANY (%1$L::uuid[])
    %2$s
),
$q$;
    END IF;

    v_sql := format(
        v_ctes ||
$q$
page_ids AS (
    SELECT s."submissionId"
    FROM (
        SELECT DISTINCT ON (f."submissionId")
            f."submissionId"
            %5$s
        FROM filtered f
        ORDER BY %6$s
    ) s
    ORDER BY %7$s
    LIMIT %3$s OFFSET %4$s
)
SELECT
    (SELECT COUNT(DISTINCT f2."submissionId")::bigint FROM filtered f2) AS "totalRowCount",
    f."submissionId",
    f."formSubmissionsCode"::text,
    f."formSubmissionStatus"::text,
    f.title::text,
    f."formTypeCode"::text,
    f."formTypeName"::text,
    f."createdSource"::text,
    f."requestorName"::text,
    f."requestorEmail"::text,
    f."vendorName"::text,
    f."vendorCode"::text,
    f."FormSubmissionDepartmentName"::text,
    f."FormSubmissionDepartmentCode"::text,
    f."budgetValue"::numeric,
    f."budgetMin"::numeric,
    f."budgetMax"::numeric,
    f."budgetCurrency"::text,
    f."contractStartDate"::date,
    f."contractEndDate"::date,
    f."renewalWindowDays"::integer,
    f."renewalDaysLeft"::integer,
    f."canRenew"::boolean,
    f."formSubmissionCodeEndsWith"::text,
    f."contractCodeEndsWith"::text,
    f."tabType"::text,
    f."levelOrder"::integer,
    f."approverType"::text,
    f."levelDelegationApproval"::boolean,
    f."delegationApproverId",
    f."delegationApproverEmail"::text,
    f."delegationApproverName"::text,
    f."workflowStatus"::text,
    f."roleName"::text,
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
    f."contractCode"::text,
    f."contractName"::text,
    f."contractRepositoryStatus"::text,
    f."inContractRepository"::boolean,
    f."parentContractCode"::text,
    f."parentContractName"::text,
    f."parentContractStatus"::text,
    f."parentSubmissionId",
    f."hasParentContract"::boolean,
    f."linkedContracts"::jsonb,
    f."linkedContractCount"::integer,
    f."hasLinkedContracts"::boolean,
    f."aiDocumentCount"::integer,
    f."aiDocumentSummary"::jsonb,
    f.msa::boolean,
    f."msaType"::text,
    f."hasSupportingDocuments"::boolean,
    f."supportingDocumentCount"::integer,
    f."counterpartySign"::boolean,
    f."formFields"::jsonb,
    f."fieldCount"::integer,
    f."formTemplateFieldCount"::integer,
    f."subsetApprovals"::jsonb,
    f."createdAt"::timestamptz,
    f."updatedAt"::timestamptz,
    f."isActive"::boolean
FROM filtered f
INNER JOIN page_ids p ON p."submissionId" = f."submissionId"
ORDER BY %8$s
$q$,
        v_scope_ids,
        v_filter_a,
        p_page_size,
        v_offset,
        v_select_sort,
        v_order_inner,
        v_order_outer,
        v_order_final
    );

    RETURN QUERY EXECUTE v_sql;
END;
$function$
;



DROP FUNCTION IF EXISTS reports.get_rfp_form_ai(varchar, _text, jsonb, int4, int4, _text, text);

CREATE OR REPLACE FUNCTION reports.get_rfp_form_ai(p_email character varying, p_tab_types text[] DEFAULT NULL::text[], p_filters jsonb DEFAULT '{}'::jsonb, p_page integer DEFAULT 1, p_page_size integer DEFAULT 10, p_sort_columns text[] DEFAULT NULL::text[], p_sort_order text DEFAULT 'DESC'::text)
 RETURNS TABLE("totalRowCount" bigint, "rfpSubmissionId" uuid, "rfpNumber" text, title text, "rfpStatus" text, "rfpCategory" text, "rfpType" text, priority text, "requestorName" text, "requestorEmail" text, "RfpDepartmentName" text, "budgetType" text, "budgetValue" numeric, "budgetMin" numeric, "budgetMax" numeric, "budgetCurrency" text, "taxIncluded" boolean, "submissionStartDate" date, "submissionDeadline" date, "evaluationStartDate" date, "rfpNumberEndsWith" text, "tabType" text, "workflowSetupName" text, "workflowSetupStatus" text, "setupLevelOrder" integer, "approverType" text, "conditionMatch" text, "levelDelegationApproval" boolean, "delegationApproverId" uuid, "delegationApproverEmail" text, "delegationApproverName" text, "workflowLevelStatus" text, "roleName" text, "SubmissionApprovalDepartmentName" text, "approverUserName" text, "approverUserEmail" text, "isFinalApprover" boolean, "groupApprovalResolution" text, "actionAt" timestamp with time zone, "approvalComments" text, "isCompleteStep" boolean, esign boolean, "witnessSign" boolean, "isDelegated" boolean, "finalApproverRoleContains" text, "currentRoleContains" text, "isCurrentApprover" boolean, "approvalLevelCountMin" integer, "approvalLevelCountMax" integer, involvement text, "subsetApprovalStatus" text, "subsetApproverEmail" text, "subsetApproverName" text, "workflowApproverEmail" text, "workflowApproverName" text, "levelForceCompletedByAdmin" boolean, "levelActionSource" text, "vendorInvitations" jsonb, "proposalCount" integer, "submittedProposalCount" integer, proposals jsonb, "clarificationQuestionsCount" integer, "openClarificationCount" integer, "clarificationAnsweredCount" integer, "vendorInvitationSent" text, "proposalEvaluationStarted" text, "cancellationComments" text, "createdAt" timestamp with time zone, "updatedAt" timestamp with time zone, "isActive" boolean, "hasRfpDocuments" boolean, "documentCount" integer)
 LANGUAGE plpgsql
 STABLE
AS $function$
DECLARE
    v_sql          text;
    v_rfp_where    text := '';
    v_level_where  text := '';
    v_pred         text;
    v_target       text;
    v_key          text;
    v_value        jsonb;
    v_offset       integer;
    v_from         text;
    v_to           text;
    v_col          text;
    v_tab          text;
    v_tabs         text[];
    v_requested    text[];
    v_allowed      text[] := ARRAY[]::text[];
    v_id_sql       text := '';
    v_norm_tab     text;
    v_code         text;
    v_rfp_preds    text := '';
    v_level_preds  text := '';
    v_sort_dir     text;
    v_sort_col     text;
    v_sort_i       integer := 0;
    v_select_sort  text := '';
    v_order_inner  text := '';
    v_order_outer  text := '';
    v_order_final  text := '';
BEGIN
    IF p_email IS NULL OR btrim(p_email) = '' THEN
        RAISE EXCEPTION 'p_email is required';
    END IF;

    IF p_page < 1 THEN
        RAISE EXCEPTION 'Page must be greater than or equal to 1';
    END IF;

    IF p_page_size < 1 OR p_page_size > 100 THEN
        RAISE EXCEPTION 'Page size must be between 1 and 100';
    END IF;

    v_offset := (p_page - 1) * p_page_size;

    FOR v_code IN
        SELECT DISTINCT c.code
        FROM "userAccess"."userProfiles" up
        INNER JOIN "userAccess"."userMappings" um
            ON um."userId" = up.id
           AND COALESCE(um."isActive", true) IS TRUE
        INNER JOIN "userAccess"."rolePermissions" rp
            ON rp."roleId" = um."roleId"
           AND COALESCE(rp."isActive", true) IS TRUE
        INNER JOIN "userAccess".components c
            ON c.id = rp."componentId"
        WHERE lower(up.email) = lower(btrim(p_email))
          AND c.code IN (
              'view_rfp_my_request_tab',
              'view_rfp_team_request_tab',
              'view_rfp_approve_list_tab',
              'view_rfp_approved_list_tab'
          )
    LOOP
        IF v_code = 'view_rfp_my_request_tab' THEN
            v_allowed := array_append(v_allowed, 'myRequest');
        ELSIF v_code = 'view_rfp_team_request_tab' THEN
            v_allowed := array_append(v_allowed, 'teamRequest');
        ELSIF v_code = 'view_rfp_approve_list_tab' THEN
            v_allowed := array_append(v_allowed, 'pendingApproval');
        ELSIF v_code = 'view_rfp_approved_list_tab' THEN
            v_allowed := array_append(v_allowed, 'approvedRequest');
        END IF;
    END LOOP;

    v_allowed := ARRAY(SELECT DISTINCT unnest(v_allowed));

    IF v_allowed IS NULL OR cardinality(v_allowed) = 0 THEN
        RETURN;
    END IF;

    IF p_tab_types IS NULL OR cardinality(p_tab_types) = 0 THEN
        v_tabs := v_allowed;
    ELSE
        v_requested := ARRAY[]::text[];
        FOREACH v_tab IN ARRAY p_tab_types
        LOOP
            v_norm_tab := lower(replace(btrim(v_tab), ' ', ''));
            IF v_norm_tab IN ('myrequest', 'myrequests') THEN
                v_requested := array_append(v_requested, 'myRequest');
            ELSIF v_norm_tab IN ('teamrequest', 'teamrequests') THEN
                v_requested := array_append(v_requested, 'teamRequest');
            ELSIF v_norm_tab IN ('pendingapproval', 'pendingrequest', 'pendingrequests') THEN
                v_requested := array_append(v_requested, 'pendingApproval');
            ELSIF v_norm_tab IN ('approvedrequest', 'approvedrequests', 'approved') THEN
                v_requested := array_append(v_requested, 'approvedRequest');
            ELSE
                RAISE EXCEPTION
                    'Invalid tab type: %. Allowed: myRequest, teamRequest, pendingApproval, approvedRequest',
                    v_tab;
            END IF;
        END LOOP;

        v_tabs := ARRAY(
            SELECT DISTINCT r
            FROM unnest(v_requested) AS r
            WHERE r = ANY (v_allowed)
        );

        IF v_tabs IS NULL OR cardinality(v_tabs) = 0 THEN
            RETURN;
        END IF;
    END IF;

    FOREACH v_tab IN ARRAY v_tabs
    LOOP
        IF v_id_sql <> '' THEN
            v_id_sql := v_id_sql || ' UNION ';
        END IF;

        IF v_tab = 'myRequest' THEN
            v_id_sql := v_id_sql || format(
                'SELECT DISTINCT t."rfpSubmissionId" FROM reports.get_rfp_myrequest(%L) t',
                p_email
            );
        ELSIF v_tab = 'teamRequest' THEN
            v_id_sql := v_id_sql || format(
                'SELECT DISTINCT t."rfpSubmissionId" FROM reports.get_rfp_teamrequest(%L, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, 2147483647) t',
                p_email
            );
        ELSIF v_tab = 'pendingApproval' THEN
            v_id_sql := v_id_sql || format(
                'SELECT DISTINCT t."rfpSubmissionId" FROM reports.get_rfp_pendingrequest(%L, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, 2147483647) t',
                p_email
            );
        ELSIF v_tab = 'approvedRequest' THEN
            v_id_sql := v_id_sql || format(
                'SELECT DISTINCT t."rfpSubmissionId" FROM reports.get_rfp_approvedrequest(%L, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, 2147483647) t',
                p_email
            );
        END IF;
    END LOOP;

    FOR v_key, v_value IN
        SELECT key, value FROM jsonb_each(COALESCE(p_filters, '{}'::jsonb))
    LOOP
        IF v_key NOT IN (
            'rfpSubmissionId', 'rfpNumber', 'title', 'rfpStatus', 'rfpCategory', 'rfpType',
            'priority', 'requestorName', 'requesterName', 'requestorEmail', 'RfpDepartmentName',
            'budgetType', 'budgetValue', 'budgetMin', 'budgetMax', 'budgetCurrency', 'taxIncluded',
            'submissionStartDate', 'submissionStartDateFrom', 'submissionStartDateTo',
            'submissionDeadline', 'submissionDeadlineFrom', 'submissionDeadlineTo',
            'evaluationStartDate', 'evaluationStartDateFrom', 'evaluationStartDateTo',
            'rfpNumberEndsWith', 'tabType', 'workflowSetupName', 'workflowSetupStatus',
            'setupLevelOrder', 'approverType', 'conditionMatch', 'levelDelegationApproval',
            'delegationApproverId', 'delegationApproverEmail', 'delegationApproverName',
            'workflowLevelStatus', 'roleName', 'SubmissionApprovalDepartmentName',
            'approverUserName', 'approverUserEmail', 'isFinalApprover', 'groupApprovalResolution',
            'actionAt', 'actionAtFrom', 'actionAtTo', 'isCompleteStep', 'esign', 'witnessSign',
            'isDelegated', 'finalApproverRoleContains', 'currentRoleContains', 'isCurrentApprover',
            'approvalLevelCount', 'approvalLevelCountMin', 'approvalLevelCountMax', 'involvement',
            'subsetApprovalStatus', 'subsetApproverEmail', 'subsetApproverName',
            'workflowApproverEmail', 'workflowApproverName', 'levelForceCompletedByAdmin',
            'levelActionSource',
            'proposalCount', 'proposalCountMin', 'proposalCountMax',
            'submittedProposalCount', 'submittedProposalCountMin', 'submittedProposalCountMax',
            'clarificationQuestionsCount', 'clarificationQuestionsCountMin', 'clarificationQuestionsCountMax',
            'openClarificationCount', 'openClarificationCountMin', 'openClarificationCountMax',
            'clarificationAnsweredCount', 'clarificationAnsweredCountMin', 'clarificationAnsweredCountMax',
            'vendorInvitationSent', 'proposalEvaluationStarted',
            'createdAt', 'createdAtFrom', 'createdAtTo',
            'updatedAt', 'updatedAtFrom', 'updatedAtTo',
            'proposalId', 'hasRfpDocuments',
            'documentCount', 'documentCountMin', 'documentCountMax',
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
            'budgetMin', 'budgetMax',
            'approvalLevelCountMin', 'approvalLevelCountMax',
            'proposalCountMin', 'proposalCountMax',
            'submittedProposalCountMin', 'submittedProposalCountMax',
            'documentCountMin', 'documentCountMax',
            'clarificationQuestionsCountMin', 'clarificationQuestionsCountMax',
            'openClarificationCountMin', 'openClarificationCountMax',
            'clarificationAnsweredCountMin', 'clarificationAnsweredCountMax'
        ) THEN
            CONTINUE;
        END IF;

        IF v_key IN (
            'budgetValue', 'proposalCount', 'submittedProposalCount', 'documentCount',
            'clarificationQuestionsCount', 'openClarificationCount',
            'clarificationAnsweredCount', 'approvalLevelCount'
        ) AND jsonb_typeof(v_value) = 'object' THEN
            CONTINUE;
        END IF;

        IF v_key IN (
            'isCurrentApprover',
            'isFinalApprover',
            'currentRoleContains',
            'finalApproverRoleContains'
        ) THEN
            v_target := 'level';
        ELSE
            v_target := 'rfp';
        END IF;

        v_pred := NULL;

        IF v_value = 'null'::jsonb THEN
            v_pred := format('a.%I IS NULL', v_key);

        ELSIF v_key IN ('rfpSubmissionId', 'delegationApproverId') THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                IF jsonb_array_length(v_value) = 0 THEN
                    v_pred := 'FALSE';
                ELSE
                    v_pred := format(
                        'a.%I IN (SELECT jsonb_array_elements_text(%L::jsonb)::uuid)',
                        v_key, v_value
                    );
                END IF;
            ELSE
                v_pred := format('a.%I = %L::uuid', v_key, v_value #>> '{}');
            END IF;

        ELSIF v_key IN (
                'requestorEmail', 'approverUserEmail', 'subsetApproverEmail',
                'workflowApproverEmail', 'delegationApproverEmail',
                'rfpNumber', 'budgetCurrency',
                'finalApproverRoleContains', 'currentRoleContains',
                'roleName',
                'RfpDepartmentName',
                'SubmissionApprovalDepartmentName'
        ) THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                IF jsonb_array_length(v_value) = 0 THEN
                    v_pred := 'FALSE';
                ELSE
                    v_pred := format(
                        'LOWER(a.%I::text) IN (SELECT LOWER(x) FROM jsonb_array_elements_text(%L::jsonb) AS x)',
                        v_key, v_value
                    );
                END IF;
            ELSE
                v_pred := format(
                    'LOWER(a.%I::text) = LOWER(%L)',
                    v_key, v_value #>> '{}'
                );
            END IF;

        ELSIF v_key IN (
            'rfpStatus', 'workflowLevelStatus', 'workflowSetupStatus', 'subsetApprovalStatus',
            'tabType', 'involvement', 'levelActionSource', 'vendorInvitationSent',
            'proposalEvaluationStarted', 'approverType', 'conditionMatch',
            'groupApprovalResolution', 'budgetType', 'rfpCategory', 'rfpType', 'priority'
        ) THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                IF jsonb_array_length(v_value) = 0 THEN
                    v_pred := 'FALSE';
                ELSE
                    v_pred := format(
                        'LOWER(a.%I::text) IN (SELECT LOWER(x) FROM jsonb_array_elements_text(%L::jsonb) AS x)',
                        v_key, v_value
                    );
                END IF;
            ELSE
                v_pred := format(
                    'LOWER(a.%I::text) = LOWER(%L)',
                    v_key, v_value #>> '{}'
                );
            END IF;

        ELSIF v_key IN ('requestorName', 'requesterName') THEN
            v_pred := format(
                'a."requestorName" ILIKE %L',
                '%' || (v_value #>> '{}') || '%'
            );

        ELSIF v_key IN (
            'approverUserName', 'subsetApproverName', 'workflowApproverName',
            'delegationApproverName', 'title', 'workflowSetupName'
        ) THEN
            v_pred := format(
                'a.%I ILIKE %L',
                v_key, '%' || (v_value #>> '{}') || '%'
            );

        ELSIF v_key = 'rfpNumberEndsWith' THEN
            v_pred := format(
                'a.%I ILIKE %L',
                v_key, '%' || (v_value #>> '{}')
            );

        ELSIF v_key = 'proposalId' THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                IF jsonb_array_length(v_value) = 0 THEN
                    v_pred := 'FALSE';
                ELSE
                    v_pred := format(
                        '(COALESCE(a.proposals->''proposalIds'', ''[]''::jsonb)
                          ?| ARRAY(SELECT jsonb_array_elements_text(%L::jsonb)))',
                        v_value
                    );
                END IF;
            ELSE
                v_pred := format(
                    '(COALESCE(a.proposals->''proposalIds'', ''[]''::jsonb) ? %L)',
                    v_value #>> '{}'
                );
            END IF;

        ELSIF v_key IN (
            'submissionStartDate', 'submissionDeadline', 'evaluationStartDate',
            'actionAt', 'createdAt', 'updatedAt'
        ) THEN
            IF jsonb_typeof(v_value) = 'object' THEN
                v_from := NULLIF(trim(v_value->>'from'), '');
                v_to   := NULLIF(trim(v_value->>'to'), '');
                IF v_from IS NULL AND v_to IS NULL THEN
                    v_pred := 'TRUE';
                ELSE
                    v_pred := (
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
                    v_pred := format('a.%I::date = %L::date', v_key, v_value #>> '{}');
                ELSE
                    v_pred := format('a.%I = %L::date', v_key, v_value #>> '{}');
                END IF;
            END IF;

        ELSIF jsonb_typeof(v_value) = 'boolean' THEN
            v_pred := format('a.%I = %s', v_key, v_value::text);

        ELSIF jsonb_typeof(v_value) = 'number' THEN
            v_pred := format('a.%I = %s', v_key, v_value::text);

        ELSE
            v_pred := format('a.%I::text = %L', v_key, v_value #>> '{}');
        END IF;

        IF v_pred IS NOT NULL THEN
            IF v_target = 'level' THEN
                IF v_level_where <> '' THEN
                    v_level_where := v_level_where || ' AND ';
                END IF;
                v_level_where := v_level_where || v_pred;
            ELSE
                IF v_rfp_where <> '' THEN
                    v_rfp_where := v_rfp_where || ' AND ';
                END IF;
                v_rfp_where := v_rfp_where || v_pred;
            END IF;
        END IF;
    END LOOP;

    FOR v_col, v_from, v_to IN
        SELECT * FROM (VALUES
            ('submissionStartDate', NULLIF(trim(p_filters->>'submissionStartDateFrom'), ''), NULLIF(trim(p_filters->>'submissionStartDateTo'), '')),
            ('submissionDeadline', NULLIF(trim(p_filters->>'submissionDeadlineFrom'), ''), NULLIF(trim(p_filters->>'submissionDeadlineTo'), '')),
            ('evaluationStartDate', NULLIF(trim(p_filters->>'evaluationStartDateFrom'), ''), NULLIF(trim(p_filters->>'evaluationStartDateTo'), '')),
            ('createdAt', NULLIF(trim(p_filters->>'createdAtFrom'), ''), NULLIF(trim(p_filters->>'createdAtTo'), '')),
            ('updatedAt', NULLIF(trim(p_filters->>'updatedAtFrom'), ''), NULLIF(trim(p_filters->>'updatedAtTo'), ''))
        ) AS t(col, dfrom, dto)
    LOOP
        IF v_from IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || CASE
                WHEN v_col IN ('createdAt', 'updatedAt')
                    THEN format('a.%I::date >= %L::date', v_col, v_from)
                ELSE format('a.%I >= %L::date', v_col, v_from)
            END;
        END IF;
        IF v_to IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || CASE
                WHEN v_col IN ('createdAt', 'updatedAt')
                    THEN format('a.%I::date <= %L::date', v_col, v_to)
                ELSE format('a.%I <= %L::date', v_col, v_to)
            END;
        END IF;
    END LOOP;

    v_from := NULLIF(trim(p_filters->>'actionAtFrom'), '');
    v_to   := NULLIF(trim(p_filters->>'actionAtTo'), '');
    IF v_from IS NOT NULL THEN
        IF v_level_where <> '' THEN v_level_where := v_level_where || ' AND '; END IF;
        v_level_where := v_level_where || format('a."actionAt"::date >= %L::date', v_from);
    END IF;
    IF v_to IS NOT NULL THEN
        IF v_level_where <> '' THEN v_level_where := v_level_where || ' AND '; END IF;
        v_level_where := v_level_where || format('a."actionAt"::date <= %L::date', v_to);
    END IF;

    IF p_filters ? 'budgetMin' AND jsonb_typeof(p_filters->'budgetMin') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('a."budgetValue" >= %s', p_filters->>'budgetMin');
    END IF;
    IF p_filters ? 'budgetMax' AND jsonb_typeof(p_filters->'budgetMax') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('a."budgetValue" <= %s', p_filters->>'budgetMax');
    END IF;
    IF p_filters ? 'budgetValue' AND jsonb_typeof(p_filters->'budgetValue') = 'object' THEN
        v_from := NULLIF(trim(p_filters->'budgetValue'->>'from'), '');
        v_to   := NULLIF(trim(p_filters->'budgetValue'->>'to'), '');
        IF v_from IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('a."budgetValue" >= %s', v_from);
        END IF;
        IF v_to IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('a."budgetValue" <= %s', v_to);
        END IF;
    END IF;

    IF p_filters ? 'approvalLevelCountMin' AND jsonb_typeof(p_filters->'approvalLevelCountMin') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('a."approvalLevelCountMin" >= %s', p_filters->>'approvalLevelCountMin');
    END IF;
    IF p_filters ? 'approvalLevelCountMax' AND jsonb_typeof(p_filters->'approvalLevelCountMax') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('a."approvalLevelCountMax" <= %s', p_filters->>'approvalLevelCountMax');
    END IF;
    IF p_filters ? 'approvalLevelCount' AND jsonb_typeof(p_filters->'approvalLevelCount') = 'object' THEN
        v_from := NULLIF(trim(p_filters->'approvalLevelCount'->>'from'), '');
        v_to   := NULLIF(trim(p_filters->'approvalLevelCount'->>'to'), '');
        IF v_from IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('a."approvalLevelCountMin" >= %s', v_from);
        END IF;
        IF v_to IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('a."approvalLevelCountMax" <= %s', v_to);
        END IF;
    END IF;

    IF p_filters ? 'proposalCountMin' AND jsonb_typeof(p_filters->'proposalCountMin') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('a."proposalCount" >= %s', p_filters->>'proposalCountMin');
    END IF;
    IF p_filters ? 'proposalCountMax' AND jsonb_typeof(p_filters->'proposalCountMax') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('a."proposalCount" <= %s', p_filters->>'proposalCountMax');
    END IF;
    IF p_filters ? 'proposalCount' AND jsonb_typeof(p_filters->'proposalCount') = 'object' THEN
        v_from := NULLIF(trim(p_filters->'proposalCount'->>'from'), '');
        v_to   := NULLIF(trim(p_filters->'proposalCount'->>'to'), '');
        IF v_from IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('a."proposalCount" >= %s', v_from);
        END IF;
        IF v_to IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('a."proposalCount" <= %s', v_to);
        END IF;
    END IF;

    IF p_filters ? 'submittedProposalCountMin' AND jsonb_typeof(p_filters->'submittedProposalCountMin') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('a."submittedProposalCount" >= %s', p_filters->>'submittedProposalCountMin');
    END IF;
    IF p_filters ? 'submittedProposalCountMax' AND jsonb_typeof(p_filters->'submittedProposalCountMax') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('a."submittedProposalCount" <= %s', p_filters->>'submittedProposalCountMax');
    END IF;
    IF p_filters ? 'submittedProposalCount' AND jsonb_typeof(p_filters->'submittedProposalCount') = 'object' THEN
        v_from := NULLIF(trim(p_filters->'submittedProposalCount'->>'from'), '');
        v_to   := NULLIF(trim(p_filters->'submittedProposalCount'->>'to'), '');
        IF v_from IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('a."submittedProposalCount" >= %s', v_from);
        END IF;
        IF v_to IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('a."submittedProposalCount" <= %s', v_to);
        END IF;
    END IF;

    IF p_filters ? 'documentCountMin' AND jsonb_typeof(p_filters->'documentCountMin') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('COALESCE(a."documentCount",0) >= %s', p_filters->>'documentCountMin');
    END IF;
    IF p_filters ? 'documentCountMax' AND jsonb_typeof(p_filters->'documentCountMax') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('COALESCE(a."documentCount",0) <= %s', p_filters->>'documentCountMax');
    END IF;
    IF p_filters ? 'documentCount' AND jsonb_typeof(p_filters->'documentCount') = 'object' THEN
        v_from := NULLIF(trim(p_filters->'documentCount'->>'from'), '');
        v_to   := NULLIF(trim(p_filters->'documentCount'->>'to'), '');
        IF v_from IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('COALESCE(a."documentCount",0) >= %s', v_from);
        END IF;
        IF v_to IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('COALESCE(a."documentCount",0) <= %s', v_to);
        END IF;
    END IF;

    IF p_filters ? 'clarificationQuestionsCountMin' AND jsonb_typeof(p_filters->'clarificationQuestionsCountMin') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('a."clarificationQuestionsCount" >= %s', p_filters->>'clarificationQuestionsCountMin');
    END IF;
    IF p_filters ? 'clarificationQuestionsCountMax' AND jsonb_typeof(p_filters->'clarificationQuestionsCountMax') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('a."clarificationQuestionsCount" <= %s', p_filters->>'clarificationQuestionsCountMax');
    END IF;
    IF p_filters ? 'clarificationQuestionsCount' AND jsonb_typeof(p_filters->'clarificationQuestionsCount') = 'object' THEN
        v_from := NULLIF(trim(p_filters->'clarificationQuestionsCount'->>'from'), '');
        v_to   := NULLIF(trim(p_filters->'clarificationQuestionsCount'->>'to'), '');
        IF v_from IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('a."clarificationQuestionsCount" >= %s', v_from);
        END IF;
        IF v_to IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('a."clarificationQuestionsCount" <= %s', v_to);
        END IF;
    END IF;

    IF p_filters ? 'openClarificationCountMin' AND jsonb_typeof(p_filters->'openClarificationCountMin') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('a."openClarificationCount" >= %s', p_filters->>'openClarificationCountMin');
    END IF;
    IF p_filters ? 'openClarificationCountMax' AND jsonb_typeof(p_filters->'openClarificationCountMax') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('a."openClarificationCount" <= %s', p_filters->>'openClarificationCountMax');
    END IF;
    IF p_filters ? 'openClarificationCount' AND jsonb_typeof(p_filters->'openClarificationCount') = 'object' THEN
        v_from := NULLIF(trim(p_filters->'openClarificationCount'->>'from'), '');
        v_to   := NULLIF(trim(p_filters->'openClarificationCount'->>'to'), '');
        IF v_from IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('a."openClarificationCount" >= %s', v_from);
        END IF;
        IF v_to IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('a."openClarificationCount" <= %s', v_to);
        END IF;
    END IF;

    IF p_filters ? 'clarificationAnsweredCountMin' AND jsonb_typeof(p_filters->'clarificationAnsweredCountMin') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('a."clarificationAnsweredCount" >= %s', p_filters->>'clarificationAnsweredCountMin');
    END IF;
    IF p_filters ? 'clarificationAnsweredCountMax' AND jsonb_typeof(p_filters->'clarificationAnsweredCountMax') = 'number' THEN
        IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
        v_rfp_where := v_rfp_where || format('a."clarificationAnsweredCount" <= %s', p_filters->>'clarificationAnsweredCountMax');
    END IF;
    IF p_filters ? 'clarificationAnsweredCount' AND jsonb_typeof(p_filters->'clarificationAnsweredCount') = 'object' THEN
        v_from := NULLIF(trim(p_filters->'clarificationAnsweredCount'->>'from'), '');
        v_to   := NULLIF(trim(p_filters->'clarificationAnsweredCount'->>'to'), '');
        IF v_from IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('a."clarificationAnsweredCount" >= %s', v_from);
        END IF;
        IF v_to IS NOT NULL THEN
            IF v_rfp_where <> '' THEN v_rfp_where := v_rfp_where || ' AND '; END IF;
            v_rfp_where := v_rfp_where || format('a."clarificationAnsweredCount" <= %s', v_to);
        END IF;
    END IF;

    v_rfp_preds   := CASE WHEN v_rfp_where   <> '' THEN ' AND ' || v_rfp_where   ELSE '' END;
    v_level_preds := CASE WHEN v_level_where <> '' THEN ' AND ' || v_level_where ELSE '' END;

    v_sort_dir := upper(btrim(COALESCE(p_sort_order, 'DESC')));
    IF v_sort_dir NOT IN ('ASC', 'DESC') THEN
        RAISE EXCEPTION 'p_sort_order must be ASC or DESC';
    END IF;

    IF p_sort_columns IS NULL OR cardinality(p_sort_columns) = 0 THEN
        v_select_sort := ', f."rfpNumber" AS sort_1';
        v_order_inner := 'f."rfpSubmissionId", f."rfpNumber"';
        v_order_outer := 's.sort_1 NULLS LAST, s."rfpSubmissionId"';
        v_order_final := 'f."createdAt" DESC NULLS LAST, f."rfpNumber", f."setupLevelOrder" NULLS LAST, f."actionAt" NULLS LAST, f."subsetApproverEmail" NULLS LAST';
    ELSE
        FOREACH v_sort_col IN ARRAY p_sort_columns
        LOOP
            IF v_sort_col NOT IN (
                'rfpSubmissionId', 'rfpNumber', 'title', 'rfpStatus', 'rfpCategory', 'rfpType',
                'priority', 'requestorName', 'requestorEmail', 'RfpDepartmentName',
                'budgetType', 'budgetValue', 'budgetMin', 'budgetMax', 'budgetCurrency', 'taxIncluded',
                'submissionStartDate', 'submissionDeadline', 'evaluationStartDate', 'rfpNumberEndsWith',
                'tabType', 'workflowSetupName', 'workflowSetupStatus', 'setupLevelOrder',
                'approverType', 'conditionMatch', 'levelDelegationApproval',
                'delegationApproverId', 'delegationApproverEmail', 'delegationApproverName',
                'workflowLevelStatus', 'roleName', 'SubmissionApprovalDepartmentName',
                'approverUserName', 'approverUserEmail', 'isFinalApprover', 'groupApprovalResolution',
                'actionAt', 'approvalComments', 'isCompleteStep', 'esign', 'witnessSign', 'isDelegated',
                'finalApproverRoleContains', 'currentRoleContains', 'isCurrentApprover',
                'approvalLevelCountMin', 'approvalLevelCountMax', 'involvement',
                'subsetApprovalStatus', 'subsetApproverEmail', 'subsetApproverName',
                'workflowApproverEmail', 'workflowApproverName',
                'levelForceCompletedByAdmin', 'levelActionSource',
                'proposalCount', 'submittedProposalCount',
                'clarificationQuestionsCount', 'openClarificationCount', 'clarificationAnsweredCount',
                'vendorInvitationSent', 'proposalEvaluationStarted', 'cancellationComments',
                'createdAt', 'updatedAt', 'isActive', 'hasRfpDocuments', 'documentCount'
            ) THEN
                RAISE EXCEPTION 'Invalid sort column: %', v_sort_col;
            END IF;

            v_sort_i := v_sort_i + 1;
            v_select_sort := v_select_sort || format(', f.%I AS sort_%s', v_sort_col, v_sort_i);

            IF v_order_inner <> '' THEN
                v_order_inner := v_order_inner || ', ';
                v_order_outer := v_order_outer || ', ';
                v_order_final := v_order_final || ', ';
            END IF;

            v_order_inner := v_order_inner || format('f.%I %s NULLS LAST', v_sort_col, v_sort_dir);
            v_order_outer := v_order_outer || format('s.sort_%s %s NULLS LAST', v_sort_i, v_sort_dir);
            v_order_final := v_order_final || format('f.%I %s NULLS LAST', v_sort_col, v_sort_dir);
        END LOOP;

        v_order_inner := 'f."rfpSubmissionId", ' || v_order_inner
            || ', f."setupLevelOrder" NULLS LAST, f."actionAt" NULLS LAST, f."subsetApproverEmail" NULLS LAST';
        v_order_outer := v_order_outer || ', s."rfpSubmissionId"';
        v_order_final := v_order_final
            || ', f."rfpSubmissionId", f."setupLevelOrder" NULLS LAST, f."actionAt" NULLS LAST, f."subsetApproverEmail" NULLS LAST';
    END IF;

    v_sql := format(
$q$
        WITH tab_ids AS (
            %1$s
        ),
        match_ids AS (
            SELECT DISTINCT a."rfpSubmissionId"
            FROM reports."rfpFormAiView" a
            INNER JOIN tab_ids t ON t."rfpSubmissionId" = a."rfpSubmissionId"
            WHERE TRUE
            %2$s
            %3$s
        ),
        filtered AS (
            SELECT a.*
            FROM reports."rfpFormAiView" a
            INNER JOIN match_ids m ON m."rfpSubmissionId" = a."rfpSubmissionId"
        ),
        page_ids AS (
            SELECT s."rfpSubmissionId"
            FROM (
                SELECT DISTINCT ON (f."rfpSubmissionId")
                    f."rfpSubmissionId"
                    %6$s
                FROM filtered f
                ORDER BY %7$s
            ) s
            ORDER BY %8$s
            LIMIT %4$s OFFSET %5$s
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
        ORDER BY %9$s
$q$,
        v_id_sql,
        v_rfp_preds,
        v_level_preds,
        p_page_size,
        v_offset,
        v_select_sort,
        v_order_inner,
        v_order_outer,
        v_order_final
    );

    RETURN QUERY EXECUTE v_sql;
END;
$function$
;


DO $$
BEGIN
    IF to_regclass('master."rfpCategory"') IS NOT NULL
       AND to_regclass('master."rfpCategoryOption"') IS NULL
    THEN
        ALTER TABLE master."rfpCategory"
        RENAME TO "rfpCategoryOption";
    END IF;
END $$;


-- RFP list columns and eSign admin role code.
-- Does not change contract My Request, Team Request, Pending Approval, or Approved.
--
-- RFP functions (from V39):
--   * Return adds rfpName, rfpCategory, rfpType, priority, budgetType, and
--     updatedAt from the rfpSubmissions join already used for search.
--     CREATE OR REPLACE cannot change a return type, so each V39 function is dropped.
--   * Page sort is rfpSubmittedAt DESC NULLS LAST, rfpSubmissionId.
--     A row with no submitted date stays at the bottom.
--   * get_rfp_pendingrequest admin visibility is lower(roles.code) = 'admin'.
--     The delegate-of-admin branch already allows the role code.
--     The role-delegate exclusion that uses roles.name is unchanged.
--
-- eSign:
--   * Same arguments and return columns as V38.
--   * Admin visibility is lower(roles.code) = 'admin'.
--
-- Unchanged: filters, DISTINCT ON (rfpSubmissionId), "_total", page size NULL,
-- and who else can see a row. Team Request admin is already roles.code.

DROP FUNCTION IF EXISTS reports.get_rfp_myrequest(
    character varying, uuid, integer, date, date,
    character varying, numeric, character varying, character varying,
    numeric, numeric, date, date, character varying, character varying,
    integer, integer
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
    -- V40 (2026-10-22): list columns from the rfpSubmissions join.
    -- rfpName, rfpCategory, rfpType, priority, budgetType, updatedAt.
    "rfpName" character varying,
    "rfpCategory" text,
    "rfpType" text,
    "priority" text,
    "budgetType" text,
    "updatedAt" timestamp with time zone,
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
    d."rfpName",
    d."rfpCategory",
    d."rfpType",
    d."priority",
    d."budgetType",
    d."updatedAt",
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
        -- V40 (2026-10-22): same six columns, taken from the search join.
        rf."rfpName",
        rf."rfpCategory"::text,
        rf."rfpType"::text,
        rf.priority::text,
        rf."budgetType"::text,
        rf."updatedAt"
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

      -- Date update: a start date alone is no longer that exact day.
      -- Old: start alone matched rfpStartDate exactly, and a range applied
      -- only when both dates were sent.
      -- Now: each date is its own check. NULL skips that check.
      --   start -> rfpStartDate >= p_contract_start_date
      --   end   -> rfpEndDate   <= p_contract_end_date
      AND (
            p_contract_start_date IS NULL
            OR s."rfpStartDate" >= p_contract_start_date
      )
      AND (
            p_contract_end_date IS NULL
            OR s."rfpEndDate" <= p_contract_end_date
      )
      -- Date update: deadline is rfpEndDate only, not the start-date check above.
      -- NULL means no deadline filter.
      --   deadline from -> rfpEndDate >= p_deadline_from
      --   deadline to   -> rfpEndDate <= p_deadline_to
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
-- V40 (2026-10-22): page sort. DESC alone puts a null submitted date first.
-- NULLS LAST keeps a row with no rfpSubmittedAt at the bottom.
ORDER BY
    d."rfpSubmittedAt" DESC NULLS LAST,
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
    numeric, numeric, date, date, character varying, character varying,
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
    -- V40 (2026-10-22): list columns from the rfpSubmissions join.
    -- rfpName, rfpCategory, rfpType, priority, budgetType, updatedAt.
    "rfpName" character varying,
    "rfpCategory" text,
    "rfpType" text,
    "priority" text,
    "budgetType" text,
    "updatedAt" timestamp with time zone,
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
    d."rfpName",
    d."rfpCategory",
    d."rfpType",
    d."priority",
    d."budgetType",
    d."updatedAt",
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
        -- V40 (2026-10-22): same six columns, taken from the search join.
        rf."rfpName",
        rf."rfpCategory"::text,
        rf."rfpType"::text,
        rf.priority::text,
        rf."budgetType"::text,
        rf."updatedAt"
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

      -- Date update: a start date alone is no longer that exact day.
      -- Old: start alone matched rfpStartDate exactly, and a range applied
      -- only when both dates were sent.
      -- Now: each date is its own check. NULL skips that check.
      --   start -> rfpStartDate >= p_contract_start_date
      --   end   -> rfpEndDate   <= p_contract_end_date
      AND (
            p_contract_start_date IS NULL
            OR s."rfpStartDate" >= p_contract_start_date
      )
      AND (
            p_contract_end_date IS NULL
            OR s."rfpEndDate" <= p_contract_end_date
      )
      -- Date update: deadline is rfpEndDate only, not the start-date check above.
      -- NULL means no deadline filter.
      --   deadline from -> rfpEndDate >= p_deadline_from
      --   deadline to   -> rfpEndDate <= p_deadline_to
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
-- V40 (2026-10-22): page sort. DESC alone puts a null submitted date first.
-- NULLS LAST keeps a row with no rfpSubmittedAt at the bottom.
ORDER BY
    d."rfpSubmittedAt" DESC NULLS LAST,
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
-- Admin visibility is lower(roles.code) = 'admin'.
-- The delegate-of-admin branch already allows the role code.
-- A null template id still does not require a published template.
-- Organisation stays unused.
-- ----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS reports.get_rfp_pendingrequest(
    character varying, uuid, integer, date, date,
    character varying, numeric, character varying, character varying,
    numeric, numeric, date, date, character varying, character varying,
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
    -- V40 (2026-10-22): list columns from the rfpSubmissions join.
    -- rfpName, rfpCategory, rfpType, priority, budgetType, updatedAt.
    "rfpName" character varying,
    "rfpCategory" text,
    "rfpType" text,
    "priority" text,
    "budgetType" text,
    "updatedAt" timestamp with time zone,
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
    d."rfpName",
    d."rfpCategory",
    d."rfpType",
    d."priority",
    d."budgetType",
    d."updatedAt",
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
        s."recordType",
        -- V40 (2026-10-22): same six columns, taken from the search join.
        rf."rfpName",
        rf."rfpCategory"::text,
        rf."rfpType"::text,
        rf.priority::text,
        rf."budgetType"::text,
        rf."updatedAt"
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
              -- V40 (2026-10-22): admin is roles.code.
              -- roles.name left out an admin whose display name is not admin.
              AND lower(r.code) = 'admin'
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

      -- Date update: a start date alone is no longer that exact day.
      -- Old: start alone matched rfpStartDate exactly, and a range applied
      -- only when both dates were sent.
      -- Now: each date is its own check. NULL skips that check.
      --   start -> rfpStartDate >= p_contract_start_date
      --   end   -> rfpEndDate   <= p_contract_end_date
      AND (
            p_contract_start_date IS NULL
            OR s."rfpStartDate" >= p_contract_start_date
      )
      AND (
            p_contract_end_date IS NULL
            OR s."rfpEndDate" <= p_contract_end_date
      )
      -- Date update: deadline is rfpEndDate only, not the start-date check above.
      -- NULL means no deadline filter.
      --   deadline from -> rfpEndDate >= p_deadline_from
      --   deadline to   -> rfpEndDate <= p_deadline_to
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
-- V40 (2026-10-22): page sort. DESC alone puts a null submitted date first.
-- NULLS LAST keeps a row with no rfpSubmittedAt at the bottom.
ORDER BY
    d."rfpSubmittedAt" DESC NULLS LAST,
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
    numeric, numeric, date, date, character varying, character varying,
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
    -- V40 (2026-10-22): list columns from the rfpSubmissions join.
    -- rfpName, rfpCategory, rfpType, priority, budgetType, updatedAt.
    "rfpName" character varying,
    "rfpCategory" text,
    "rfpType" text,
    "priority" text,
    "budgetType" text,
    "updatedAt" timestamp with time zone,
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
    d."rfpName",
    d."rfpCategory",
    d."rfpType",
    d."priority",
    d."budgetType",
    d."updatedAt",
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
        s."recordType",
        -- V40 (2026-10-22): same six columns, taken from the search join.
        rf."rfpName",
        rf."rfpCategory"::text,
        rf."rfpType"::text,
        rf.priority::text,
        rf."budgetType"::text,
        rf."updatedAt"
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

      -- Date update: a start date alone is no longer that exact day.
      -- Old: start alone matched rfpStartDate exactly, and a range applied
      -- only when both dates were sent.
      -- Now: each date is its own check. NULL skips that check.
      --   start -> rfpStartDate >= p_contract_start_date
      --   end   -> rfpEndDate   <= p_contract_end_date
      AND (
            p_contract_start_date IS NULL
            OR s."rfpStartDate" >= p_contract_start_date
      )
      AND (
            p_contract_end_date IS NULL
            OR s."rfpEndDate" <= p_contract_end_date
      )
      -- Date update: deadline is rfpEndDate only, not the start-date check above.
      -- NULL means no deadline filter.
      --   deadline from -> rfpEndDate >= p_deadline_from
      --   deadline to   -> rfpEndDate <= p_deadline_to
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
-- V40 (2026-10-22): page sort. DESC alone puts a null submitted date first.
-- NULLS LAST keeps a row with no rfpSubmittedAt at the bottom.
ORDER BY
    d."rfpSubmittedAt" DESC NULLS LAST,
    d."rfpSubmissionId"
LIMIT p_page_size
OFFSET CASE
    WHEN p_page_size IS NULL THEN 0
    ELSE (COALESCE(p_page_number, 1) - 1) * p_page_size
END;
$function$;


-- ----------------------------------------------------------------------------
-- reports.get_esign_initiated_submissions_summary_by_email
-- Same signature and columns as V38. Admin visibility now uses roles.code.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION reports.get_esign_initiated_submissions_summary_by_email(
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
              -- V40 (2026-10-22): admin is roles.code.
              -- roles.name left out an admin whose display name is not admin.
              AND lower(r.code) = 'admin'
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
    -- Date update: a start date alone is no longer that exact day.
    -- Old: start alone matched contractStartDate exactly, and a range applied
    -- only when both dates were sent.
    -- Now: each date is its own check. NULL skips that check.
    --   start -> contractStartDate >= p_contract_start_date
    --   end   -> contractEndDate   <= p_contract_end_date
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
