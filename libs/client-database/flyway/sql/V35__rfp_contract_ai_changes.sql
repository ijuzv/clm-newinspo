

-- ==========================================================
-- Admin list bypass: match roles.code (not roles.name)
--
-- UI/API treat Admin via role.code = 'admin'. List SQL still
-- used lower(roles.name) = 'admin', so renamed display names
-- broke Team Request (and RFP Team Request) visibility while
-- the tab still appeared for true admins.
-- ==========================================================

-- Contract Team Requests
CREATE OR REPLACE FUNCTION reports.get_team_request_submissions_summary_by_email(
    p_email character varying,
    p_form_template_id uuid DEFAULT NULL::uuid,
    p_form_template_version integer DEFAULT NULL::integer,
    p_contract_start_date date DEFAULT NULL::date,
    p_contract_end_date date DEFAULT NULL::date,
    p_budget_currency character varying DEFAULT NULL::character varying,
    p_budget_value numeric DEFAULT NULL::numeric,
    p_organisation_name character varying DEFAULT NULL::character varying,
    p_department_name character varying DEFAULT NULL::character varying,
    p_page_number integer DEFAULT 1,
    p_page_size integer DEFAULT 20
)
RETURNS SETOF reports."myRequestsSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $function$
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
$function$;


-- RFP Team Requests (same admin bypass fix)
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


-- reports."rfpFormAiView" source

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
    COALESCE(vc."clarificationQuestionsCount", 0) - COALESCE(vc."clarificationAnsweredCount", 0) AS "openClarificationCount",
    COALESCE(vc."clarificationAnsweredCount", 0) AS "clarificationAnsweredCount",
        CASE
            WHEN rfpd."documentCount" > 0 THEN true
            ELSE false
        END AS "hasRfpDocuments",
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
     LEFT JOIN ( SELECT "rfpDocuments"."rfpSubmissionId",
            count(*) AS "documentCount"
           FROM forms."rfpDocuments"
          GROUP BY "rfpDocuments"."rfpSubmissionId") rfpd ON rfpd."rfpSubmissionId" = rfp.id
WHERE COALESCE(rfp."isActive", true) IS TRUE
ORDER BY rfp."createdAt" DESC NULLS LAST,
         rfp."rfpNumber",
         sa."levelOrder",
         sa.id,
         slot."isAdminForceRow",
         slot."subsetApprovalId";

-- PostgreSQL
DROP FUNCTION IF EXISTS reports.get_rfp_form_ai(jsonb, integer, integer);
DROP FUNCTION IF EXISTS reports.get_rfp_form_ai(character varying, text[], jsonb, integer, integer);

CREATE OR REPLACE FUNCTION reports.get_rfp_form_ai(
    p_email      character varying,
    p_tab_types  text[] DEFAULT NULL,
    p_filters    jsonb DEFAULT '{}'::jsonb,
    p_page       integer DEFAULT 1,
    p_page_size  integer DEFAULT 10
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

    -------------------------------------------------------------------------
    -- Tabs allowed by rolePermissions / components
    -------------------------------------------------------------------------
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

    -------------------------------------------------------------------------
    -- Build RFP-level vs level-match predicates
    -------------------------------------------------------------------------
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

    /* Flat date From/To -> RFP level */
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

    /* actionAt From/To -> level match (level-specific timestamp) */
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

    /* Budget + count ranges -> RFP level */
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

    -------------------------------------------------------------------------
    -- match_ids: level filters qualify RFP; filtered returns ALL levels
    -------------------------------------------------------------------------
    v_sql := format(
$q$
        WITH tab_ids AS (
            %s
        ),
        match_ids AS (
            SELECT DISTINCT a."rfpSubmissionId"
            FROM reports."rfpFormAiView" a
            INNER JOIN tab_ids t ON t."rfpSubmissionId" = a."rfpSubmissionId"
            WHERE TRUE
            %s
            %s
        ),
        filtered AS (
            SELECT a.*
            FROM reports."rfpFormAiView" a
            INNER JOIN match_ids m ON m."rfpSubmissionId" = a."rfpSubmissionId"
        ),
        distinct_rfps AS (
            SELECT DISTINCT ON (f."rfpSubmissionId")
                f."rfpSubmissionId",
                f."rfpNumber"
            FROM filtered f
            ORDER BY f."rfpSubmissionId", f."rfpNumber"
        ),
        page_ids AS (
            SELECT d."rfpSubmissionId"
            FROM distinct_rfps d
            ORDER BY d."rfpNumber", d."rfpSubmissionId"
            LIMIT %s OFFSET %s
        )
        SELECT
            (SELECT COUNT(*)::bigint FROM distinct_rfps) AS "totalRowCount",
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
        ORDER BY f."createdAt" DESC NULLS LAST,
         f."rfpNumber",
         f."setupLevelOrder",
         f."actionAt",
         f."subsetApproverEmail"
$q$,
        v_id_sql,
        v_rfp_preds,
        v_level_preds,
        p_page_size,
        v_offset
    );

    RETURN QUERY EXECUTE v_sql;
END;
$function$;


DROP VIEW IF EXISTS reports."contractFormAiView";

CREATE OR REPLACE VIEW reports."contractFormAiView"
AS WITH field_agg AS (
         SELECT fsr."submissionId",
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
           FROM forms."formSubmissionResponses" fsr
             JOIN forms."formFields" ff ON ff.id = fsr."fieldId"
             LEFT JOIN forms."formFieldInputOptions" opt ON opt.id = fsr."optionValueRef"
          GROUP BY fsr."submissionId"
        ), supporting_docs AS (
         SELECT fa_1."sourceId" AS "submissionId",
            true AS "hasSupportingDocuments",
            count(*)::integer AS "supportingDocumentCount"
           FROM forms."fileAttachments" fa_1
          WHERE fa_1."sourceType" = 'form_submission'::forms.file_attachment_source_type
            AND fa_1."isActive" IS TRUE
            AND (fa_1.kind = ANY (ARRAY['document'::forms.file_attachment_kind, 'field'::forms.file_attachment_kind]))
          GROUP BY fa_1."sourceId"
        ), submission_level_stats AS (
         SELECT sa_1."submissionId",
            count(*)::integer AS "approvalLevelCount",
            array_remove(array_agg(DISTINCT r_1.name ORDER BY r_1.name) FILTER (WHERE r_1.name IS NOT NULL), NULL::character varying) AS "approvalRoles",
            (array_agg(DISTINCT r_1.name ORDER BY r_1.name) FILTER (WHERE sa_1."isFinalApprover" IS TRUE AND r_1.name IS NOT NULL))[1]::text AS "finalApproverRole"
           FROM workflow."submissionApprovals" sa_1
             LEFT JOIN "userAccess".roles r_1 ON r_1.id = sa_1."roleId"
          WHERE sa_1."submissionId" IS NOT NULL
            AND COALESCE(sa_1."isProposalEvaluation", false) IS FALSE
            AND COALESCE(sa_1."isActive", true) IS TRUE
          GROUP BY sa_1."submissionId"
        ), linked_contracts AS (
         SELECT lcd."contractDetailId",
            COALESCE(jsonb_agg(jsonb_build_object(
                'linkedContractId', lcd.id,
                'contractName', lcd."contractName",
                'contractCode', lcd."contractCode",
                'submissionRefId', lcd."submissionRefId",
                'formSubmissionCode', lcd."formSubmissionCode",
                'vendorId', lcd."vendorId",
                'status', lcd.status,
                'budgetValue', lcd."budgetValue",
                'budgetCurrency', lcd."budgetCurrency",
                'contractStartDate', lcd."contractStartDate",
                'contractEndDate', lcd."contractEndDate"
            ) ORDER BY lcd."contractCode"), '[]'::jsonb) AS "linkedContracts",
            count(*)::integer AS "linkedContractCount"
           FROM contracts."linkedContractDetails" lcd
          WHERE lcd."isActive" IS TRUE
          GROUP BY lcd."contractDetailId"
        ), contract_docs AS (
         SELECT d_1."contractId",
            count(*)::integer AS "aiDocumentCount",
            bool_or(d_1.status::text = ANY (ARRAY['ready'::text, 'chunk_ready'::text])) AS "hasAiDocumentsReady",
            COALESCE(jsonb_agg(jsonb_build_object(
                'documentId', d_1.id,
                'status', d_1.status,
                'totalPages', d_1."totalPages",
                'totalChunks', d_1."totalChunks",
                'summary', d_1.summary
            ) ORDER BY d_1."createdAt"), '[]'::jsonb) AS "aiDocuments"
           FROM ai.documents d_1
          WHERE d_1."isActive" IS TRUE
            AND COALESCE(d_1."isDeleted", false) IS FALSE
            AND d_1."contractId" IS NOT NULL
          GROUP BY d_1."contractId"
        ), signature_agg AS (
         SELECT cs."contractSubmissionId" AS "submissionId",
            bool_or(cs."isCurrent" IS TRUE) AS "hasSignatureRun",
            max(cs."overallStatus") FILTER (WHERE cs."isCurrent" IS TRUE) AS "signatureOverallStatus",
            max(cs.provider) FILTER (WHERE cs."isCurrent" IS TRUE) AS "signatureProvider",
            max(cs."envelopeId") FILTER (WHERE cs."isCurrent" IS TRUE) AS "signatureEnvelopeId"
           FROM signature."contractSignatures" cs
          WHERE cs."contractSubmissionId" IS NOT NULL
          GROUP BY cs."contractSubmissionId"
        ), renewal_trigger AS (
         SELECT t."offsetDays"
           FROM admin."scheduledTriggers" t
          WHERE t."isActive" IS TRUE
            AND t."triggerType"::text = 'contract_renewal'::text
            AND t.action::text = 'show_renewal_button'::text
            AND t."entityType"::text = 'contract'::text
            AND t."offsetDirection" = 'before'::admin.trigger_offset_direction
          ORDER BY t."updatedAt" DESC
         LIMIT 1
        )
 SELECT fs.id AS "submissionId",
    fs."formSubmissionsCode",
    fs.status AS "formSubmissionStatus",
    COALESCE(cd."contractName", fs."contractName", ft.title) AS title,
    fty.code AS "formTypeCode",
    fty.name AS "formTypeName",
    fs."createdSource",
    COALESCE(cd."requestorName", fs."requestorName", TRIM(BOTH FROM concat(COALESCE(up."firstName", ''::character varying), ' ', COALESCE(up."lastName", ''::character varying)))::character varying) AS "requestorName",
    COALESCE(cd."requestorEmail", fs."requestorEmail", up.email) AS "requestorEmail",
    COALESCE(cd_org."organisationName", org."organisationName") AS "vendorName",
    COALESCE(cd_org."organisationCode", org."organisationCode") AS "vendorCode",
    cd_dept.name AS "FormSubmissionDepartmentName",
    cd_dept.code AS "FormSubmissionDepartmentCode",
    COALESCE(cd."budgetValue", fs."budgetValue") AS "budgetValue",
    COALESCE(cd."budgetValue", fs."budgetValue") AS "budgetMin",
    COALESCE(cd."budgetValue", fs."budgetValue") AS "budgetMax",
    COALESCE(cd."budgetCurrency", fs."budgetCurrency") AS "budgetCurrency",
    COALESCE(cd."contractStartDate", fs."contractStartDate") AS "contractStartDate",
    COALESCE(cd."contractEndDate", fs."contractEndDate") AS "contractEndDate",
    rt."offsetDays" AS "renewalWindowDays",
        CASE
            WHEN COALESCE(cd."contractEndDate", fs."contractEndDate") IS NULL THEN NULL::integer
            ELSE COALESCE(cd."contractEndDate", fs."contractEndDate") - CURRENT_DATE
        END AS "renewalDaysLeft",
        CASE
            WHEN COALESCE(cd."contractEndDate", fs."contractEndDate") IS NULL THEN false
            WHEN rt."offsetDays" IS NULL THEN true
            ELSE CURRENT_DATE >= (COALESCE(cd."contractEndDate", fs."contractEndDate") - rt."offsetDays")
             AND CURRENT_DATE <= COALESCE(cd."contractEndDate", fs."contractEndDate")
        END AS "canRenew",
    "right"(COALESCE(fs."formSubmissionsCode", cd."formSubmissionCode", ''::character varying)::text, 4) AS "formSubmissionCodeEndsWith",
    "right"(COALESCE(cd."contractCode", ''::character varying)::text, 4) AS "contractCodeEndsWith",
        CASE
            WHEN fs.status::text = 'draft'::text THEN 'myRequest'::character varying
            WHEN fs.status::text = ANY (ARRAY['pending approval'::character varying::text, 'refer back'::character varying::text]) THEN 'pendingApproval'::character varying
            WHEN (EXISTS (
                SELECT 1
                  FROM workflow."submissionApprovals" x
                 WHERE x."submissionId" = fs.id
                   AND x."approvalStatus"::text = 'esign-initiated'::text
            )) THEN 'esignInitiated'::character varying
            WHEN fs.status::text = ANY (ARRAY['approved'::character varying::text, 'completed'::character varying::text, 'executed'::character varying::text]) THEN 'approvedRequest'::character varying
            WHEN cd.id IS NOT NULL THEN 'contractRepository'::character varying
            ELSE fs.status
        END AS "tabType",
    ws.name AS "workflowSetupName",
    ws."versionNumber" AS "workflowSetupVersion",
    sa."levelOrder",
    wl."levelOrder" AS "setupLevelOrder",
    wl."approverType",
    wl."conditionMatch",
    wl."businessLogicEnabled",
    wl."delegationApproval" AS "levelDelegationApproval",
    COALESCE(sa."delegateUserId", sa."delegateUserRootId") AS "delegationApproverId",
    upd.email AS "delegationApproverEmail",
    TRIM(BOTH FROM concat(COALESCE(upd."firstName", ''::character varying), ' ', COALESCE(upd."lastName", ''::character varying))) AS "delegationApproverName",
    sa."approvalStatus" AS "workflowStatus",
    r.name AS "roleName",
    d.name AS "SubmissionApprovalDepartmentName",
    d.code AS "SubmissionApprovalDepartmentCode",
        CASE
            WHEN COALESCE(sa."delegateUserId", sa."delegateUserRootId") IS NOT NULL
                THEN TRIM(BOTH FROM concat(COALESCE(upd."firstName", ''::character varying), ' ', COALESCE(upd."lastName", ''::character varying)))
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
    sa."delegateUserId" IS NOT NULL
        OR sa."delegateUserRootId" IS NOT NULL
        OR slot."subsetDelegateUserId" IS NOT NULL AS "isDelegated",
    COALESCE(wl."delegationApproval", false) AS "hasDelegation",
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
            WHEN slot."subsetDelegateUserId" IS NOT NULL
              OR sa."delegateUserId" IS NOT NULL
              OR sa."delegateUserRootId" IS NOT NULL THEN 'delegated_approver'::text
            WHEN sa."approvalStatus"::text = 'pending'::text THEN 'pending_approver'::text
            WHEN sa."approvalStatus"::text = ANY (ARRAY['approved'::text, 'rejected'::text, 'referback'::text]) THEN 'acted_approver'::text
            ELSE 'requestor_and_workflow'::text
        END AS involvement,
    slot."subsetApprovalStatus",
        CASE
            WHEN slot."subsetDelegateUserId" IS NULL THEN ups.email
            ELSE upsd.email
        END AS "subsetApproverEmail",
        CASE
            WHEN slot."subsetDelegateUserId" IS NULL
                THEN TRIM(BOTH FROM concat(COALESCE(ups."firstName", ''::character varying), ' ', COALESCE(ups."lastName", ''::character varying)))
            ELSE TRIM(BOTH FROM concat(COALESCE(upsd."firstName", ''::character varying), ' ', COALESCE(upsd."lastName", ''::character varying)))
        END AS "subsetApproverName",
        CASE
            WHEN slot."isAdminForceRow" THEN COALESCE(upd.email, ap.email)
            WHEN slot."subsetDelegateUserId" IS NOT NULL THEN upsd.email
            WHEN COALESCE(sa."delegateUserId", sa."delegateUserRootId") IS NOT NULL THEN COALESCE(upd.email, ap.email)
            ELSE COALESCE(ups.email, ap.email)
        END AS "workflowApproverEmail",
        CASE
            WHEN slot."isAdminForceRow" THEN COALESCE(
                NULLIF(TRIM(BOTH FROM concat(COALESCE(upd."firstName", ''::character varying), ' ', COALESCE(upd."lastName", ''::character varying))), ''::text),
                TRIM(BOTH FROM concat(COALESCE(ap."firstName", ''::character varying), ' ', COALESCE(ap."lastName", ''::character varying)))
            )
            WHEN slot."subsetDelegateUserId" IS NOT NULL
                THEN TRIM(BOTH FROM concat(COALESCE(upsd."firstName", ''::character varying), ' ', COALESCE(upsd."lastName", ''::character varying)))
            WHEN COALESCE(sa."delegateUserId", sa."delegateUserRootId") IS NOT NULL THEN COALESCE(
                NULLIF(TRIM(BOTH FROM concat(COALESCE(upd."firstName", ''::character varying), ' ', COALESCE(upd."lastName", ''::character varying))), ''::text),
                TRIM(BOTH FROM concat(COALESCE(ap."firstName", ''::character varying), ' ', COALESCE(ap."lastName", ''::character varying)))
            )
            ELSE COALESCE(
                NULLIF(TRIM(BOTH FROM concat(COALESCE(ups."firstName", ''::character varying), ' ', COALESCE(ups."lastName", ''::character varying))), ''::text),
                TRIM(BOTH FROM concat(COALESCE(ap."firstName", ''::character varying), ' ', COALESCE(ap."lastName", ''::character varying)))
            )
        END AS "workflowApproverName",
    COALESCE(slot."isAdminForceRow", false) AS "levelForceCompletedByAdmin",
        CASE
            WHEN slot."isAdminForceRow" THEN 'admin_force_complete'::text
            WHEN sa."groupApprovalResolution"::text = ANY (ARRAY['majority'::text, 'everyone'::text]) THEN 'subset_quorum'::text
            WHEN sa."groupApprovalResolution"::text = 'anyone'::text THEN 'anyone'::text
            ELSE 'single'::text
        END AS "levelActionSource",
    cd."contractCode",
    cd."contractName",
    cd.status::text AS "contractRepositoryStatus",
    cd.id IS NOT NULL AS "inContractRepository",
    parent_cd."contractCode" AS "parentContractCode",
    parent_cd."contractName" AS "parentContractName",
    parent_cd.status::text AS "parentContractStatus",
    parent_cd."submissionRefId" AS "parentSubmissionId",
    cd."parentContractId" IS NOT NULL OR fs."parentContractId" IS NOT NULL AS "hasParentContract",
    COALESCE(lc."linkedContracts", '[]'::jsonb) AS "linkedContracts",
    COALESCE(lc."linkedContractCount", 0) AS "linkedContractCount",
    COALESCE(lc."linkedContractCount", 0) > 0 AS "hasLinkedContracts",
    COALESCE(cdoc."aiDocumentCount", 0) AS "aiDocumentCount",
    COALESCE(cdoc."hasAiDocumentsReady", false) AS "hasAiDocumentsReady",
    COALESCE(cdoc."aiDocuments", '[]'::jsonb) AS "aiDocuments",
    fs."msaAttachmentId" IS NOT NULL
        OR fs."msaGeneratedAttachmentId" IS NOT NULL
        OR COALESCE(fs."msaDocumentGenerated", false) AS msa,
        CASE
            WHEN fs."msaAttachmentId" IS NOT NULL THEN 'msa_uploaded'::text
            WHEN fs."msaGeneratedAttachmentId" IS NOT NULL THEN 'msa_generated'::text
            ELSE ''::text
        END AS "msaType",
    COALESCE(sd."hasSupportingDocuments", false) AS "hasSupportingDocuments",
    COALESCE(sd."supportingDocumentCount", 0) AS "supportingDocumentCount",
    COALESCE(fs."counterPartySignRequired", false)
        OR fs."counterpartySignInitiatedAt" IS NOT NULL
        OR fs."counterpartySignCompletedAt" IS NOT NULL
        OR NULLIF(fs."counterpartySignStatus"::text, ''::text) IS NOT NULL AS "counterpartySign",
    COALESCE(fa."formFields", '[]'::jsonb) AS "formFields",
    fa."fieldCount",
    ( SELECT count(*)::integer AS count
           FROM forms."formFields" tff
          WHERE tff."formTemplateId" = fs."formTemplateId"
            AND tff."isActive" IS TRUE) AS "formTemplateFieldCount",
    COALESCE(( SELECT jsonb_agg(jsonb_build_object(
                'subsetId', sas_1.id,
                'userId', sas_1."userId",
                'userName', TRIM(BOTH FROM concat(COALESCE(sup."firstName", ''::character varying), ' ', COALESCE(sup."lastName", ''::character varying))),
                'userEmail', sup.email,
                'delegateUserId', sas_1."delegateUserId",
                'approvalStatus', sas_1."approvalStatus",
                'actionAt', sas_1."actionAt",
                'comments', sas_1.comments
            ) ORDER BY sas_1."actionAt", sas_1.id)
           FROM workflow."submissionApprovalsSubset" sas_1
             LEFT JOIN "userAccess"."userProfiles" sup ON sup.id = sas_1."userId"
          WHERE sas_1."submissionId" = fs.id
            AND sas_1."workflowLevelId" = wl.id
            AND COALESCE(sas_1."isActive", true) IS TRUE), '[]'::jsonb) AS "subsetApprovals",
    fs."createdAt",
    fs."updatedAt",
    fs."isActive"
   FROM forms."formSubmissions" fs
     JOIN forms."formTemplates" ft ON ft.id = fs."formTemplateId"
     JOIN forms."formTypes" fty ON fty.id = ft."formTypeId"
     LEFT JOIN workflow."submissionApprovals" sa
       ON sa."submissionId" = fs.id
      AND COALESCE(sa."isProposalEvaluation", false) IS FALSE
      AND COALESCE(sa."isActive", true) IS TRUE
     LEFT JOIN workflow."workflowLevels" wl ON wl.id = sa."workflowLevelId"
     LEFT JOIN workflow."workflowSetups" ws ON ws.id = wl."workflowSetupId"
     LEFT JOIN workflow."workflowLevelOptions" wlo ON wlo."workflowLevelId" = wl.id
     LEFT JOIN "userAccess".roles r ON r.id = sa."roleId"
     LEFT JOIN "userAccess"."userProfiles" up ON up.id = fs."createdBy"
     LEFT JOIN "userAccess"."userProfiles" ap ON ap.id = sa."userId"
     LEFT JOIN "userAccess"."userProfiles" upd ON upd.id = COALESCE(sa."delegateUserId", sa."delegateUserRootId")
     LEFT JOIN LATERAL (
         SELECT
            sas.id AS "subsetApprovalId",
            sas."approvalStatus" AS "subsetApprovalStatus",
            sas."userId" AS "subsetUserId",
            sas."delegateUserId" AS "subsetDelegateUserId",
            false AS "isAdminForceRow"
           FROM workflow."submissionApprovalsSubset" sas
          WHERE sas."submissionId" = sa."submissionId"
            AND sas."workflowLevelId" = sa."workflowLevelId"
            AND COALESCE(sas."isActive", true) IS TRUE
            AND COALESCE(sas."isProposalEvaluation", false) IS FALSE
        UNION ALL
         SELECT
            NULL::uuid,
            NULL::character varying,
            NULL::uuid,
            NULL::uuid,
            true
          WHERE sa.id IS NOT NULL
            AND (sa."groupApprovalResolution"::text = ANY (ARRAY['majority'::text, 'everyone'::text]))
            AND (sa."approvalStatus"::text = ANY (ARRAY['approved'::text, 'esign-initiated'::text]))
            AND sa."userId" IS NOT NULL
            AND NOT (EXISTS (
                SELECT 1
                  FROM workflow."submissionApprovalsSubset" x
                 WHERE x."submissionId" = sa."submissionId"
                   AND x."workflowLevelId" = sa."workflowLevelId"
                   AND x."userId" = sa."userId"
                   AND COALESCE(x."isActive", true) IS TRUE
                   AND COALESCE(x."isProposalEvaluation", false) IS FALSE
                   AND (x."approvalStatus"::text = ANY (ARRAY['approved'::text, 'esign-initiated'::text]))
            ))
     ) slot ON true
     LEFT JOIN "userAccess"."userProfiles" ups ON ups.id = slot."subsetUserId"
     LEFT JOIN "userAccess"."userProfiles" upsd ON upsd.id = slot."subsetDelegateUserId"
     LEFT JOIN master.organisations org ON org.id = fs."vendorId"
     LEFT JOIN "userAccess".departments d ON d.id = sa."departmentId"
     LEFT JOIN contracts."contractDetails" cd
       ON cd."submissionRefId" = fs.id
      AND COALESCE(cd."isActive", true) IS TRUE
     LEFT JOIN contracts."contractDetails" parent_cd
       ON parent_cd.id = COALESCE(cd."parentContractId", fs."parentContractId")
     LEFT JOIN master.organisations cd_org ON cd_org.id = cd."vendorId"
     LEFT JOIN "userAccess".departments cd_dept ON cd_dept.id = fs."departmentId"
     LEFT JOIN linked_contracts lc ON lc."contractDetailId" = cd.id
     LEFT JOIN contract_docs cdoc ON cdoc."contractId" = cd.id
     LEFT JOIN signature_agg sig ON sig."submissionId" = fs.id
     LEFT JOIN field_agg fa ON fa."submissionId" = fs.id
     LEFT JOIN supporting_docs sd ON sd."submissionId" = fs.id
     LEFT JOIN submission_level_stats sls ON sls."submissionId" = fs.id
     LEFT JOIN renewal_trigger rt ON true
  WHERE fs."isActive" IS TRUE
  ORDER BY fs."createdAt" DESC NULLS LAST,
           COALESCE(cd."contractCode", fs."formSubmissionsCode"),
           sa."levelOrder",
           sa.id,
           slot."isAdminForceRow",
           slot."subsetApprovalId";




DROP VIEW IF EXISTS reports."contractFormAiView";

CREATE VIEW reports."contractFormAiView"
AS WITH field_agg AS (
         SELECT fsr."submissionId",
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
           FROM forms."formSubmissionResponses" fsr
             JOIN forms."formFields" ff ON ff.id = fsr."fieldId"
             LEFT JOIN forms."formFieldInputOptions" opt ON opt.id = fsr."optionValueRef"
          GROUP BY fsr."submissionId"
        ), supporting_docs AS (
         SELECT fa_1."sourceId" AS "submissionId",
            true AS "hasSupportingDocuments",
            count(*)::integer AS "supportingDocumentCount"
           FROM forms."fileAttachments" fa_1
          WHERE fa_1."sourceType" = 'form_submission'::forms.file_attachment_source_type
            AND fa_1."isActive" IS TRUE
            AND (fa_1.kind = ANY (ARRAY['document'::forms.file_attachment_kind, 'field'::forms.file_attachment_kind]))
          GROUP BY fa_1."sourceId"
        ), submission_level_stats AS (
         SELECT sa_1."submissionId",
            count(*)::integer AS "approvalLevelCount",
            array_remove(array_agg(DISTINCT r_1.name ORDER BY r_1.name) FILTER (WHERE r_1.name IS NOT NULL), NULL::character varying) AS "approvalRoles",
            (array_agg(DISTINCT r_1.name ORDER BY r_1.name) FILTER (WHERE sa_1."isFinalApprover" IS TRUE AND r_1.name IS NOT NULL))[1]::text AS "finalApproverRole"
           FROM workflow."submissionApprovals" sa_1
             LEFT JOIN "userAccess".roles r_1 ON r_1.id = sa_1."roleId"
          WHERE sa_1."submissionId" IS NOT NULL
            AND COALESCE(sa_1."isProposalEvaluation", false) IS FALSE
            AND COALESCE(sa_1."isActive", true) IS TRUE
          GROUP BY sa_1."submissionId"
        ), linked_contracts AS (
         SELECT lcd."contractDetailId",
            COALESCE(jsonb_agg(jsonb_build_object(
                'linkedContractId', lcd.id,
                'contractName', lcd."contractName",
                'contractCode', lcd."contractCode",
                'submissionRefId', lcd."submissionRefId",
                'formSubmissionCode', lcd."formSubmissionCode",
                'vendorId', lcd."vendorId",
                'status', lcd.status,
                'budgetValue', lcd."budgetValue",
                'budgetCurrency', lcd."budgetCurrency",
                'contractStartDate', lcd."contractStartDate",
                'contractEndDate', lcd."contractEndDate"
            ) ORDER BY lcd."contractCode"), '[]'::jsonb) AS "linkedContracts",
            count(*)::integer AS "linkedContractCount"
           FROM contracts."linkedContractDetails" lcd
          WHERE lcd."isActive" IS TRUE
          GROUP BY lcd."contractDetailId"
        ), contract_docs AS (
         SELECT d_1."contractId",
            count(*)::integer AS "aiDocumentCount",
            COALESCE(jsonb_agg(jsonb_build_object(
                'filename', COALESCE(fa_doc."originalFileName", fa_doc."fileKey"),
                'summary', d_1.summary
            ) ORDER BY d_1."createdAt"), '[]'::jsonb) AS "aiDocumentSummary"
           FROM ai.documents d_1
             LEFT JOIN forms."fileAttachments" fa_doc ON fa_doc.id = d_1."fileAttachmentId"
          WHERE d_1."isActive" IS TRUE
            AND COALESCE(d_1."isDeleted", false) IS FALSE
            AND d_1."contractId" IS NOT NULL
          GROUP BY d_1."contractId"
        ), signature_agg AS (
         SELECT cs."contractSubmissionId" AS "submissionId",
            bool_or(cs."isCurrent" IS TRUE) AS "hasSignatureRun",
            max(cs."overallStatus") FILTER (WHERE cs."isCurrent" IS TRUE) AS "signatureOverallStatus",
            max(cs.provider) FILTER (WHERE cs."isCurrent" IS TRUE) AS "signatureProvider",
            max(cs."envelopeId") FILTER (WHERE cs."isCurrent" IS TRUE) AS "signatureEnvelopeId"
           FROM signature."contractSignatures" cs
          WHERE cs."contractSubmissionId" IS NOT NULL
          GROUP BY cs."contractSubmissionId"
        ), renewal_trigger AS (
         SELECT t."offsetDays"
           FROM admin."scheduledTriggers" t
          WHERE t."isActive" IS TRUE
            AND t."triggerType"::text = 'contract_renewal'::text
            AND t.action::text = 'show_renewal_button'::text
            AND t."entityType"::text = 'contract'::text
            AND t."offsetDirection" = 'before'::admin.trigger_offset_direction
          ORDER BY t."updatedAt" DESC
         LIMIT 1
        )
 SELECT fs.id AS "submissionId",
    fs."formSubmissionsCode",
    fs.status AS "formSubmissionStatus",
    COALESCE(cd."contractName", fs."contractName", ft.title) AS title,
    fty.code AS "formTypeCode",
    fty.name AS "formTypeName",
    fs."createdSource",
    COALESCE(cd."requestorName", fs."requestorName", TRIM(BOTH FROM concat(COALESCE(up."firstName", ''::character varying), ' ', COALESCE(up."lastName", ''::character varying)))::character varying) AS "requestorName",
    COALESCE(cd."requestorEmail", fs."requestorEmail", up.email) AS "requestorEmail",
    COALESCE(cd_org."organisationName", org."organisationName") AS "vendorName",
    COALESCE(cd_org."organisationCode", org."organisationCode") AS "vendorCode",
    cd_dept.name AS "FormSubmissionDepartmentName",
    cd_dept.code AS "FormSubmissionDepartmentCode",
    COALESCE(cd."budgetValue", fs."budgetValue") AS "budgetValue",
    COALESCE(cd."budgetValue", fs."budgetValue") AS "budgetMin",
    COALESCE(cd."budgetValue", fs."budgetValue") AS "budgetMax",
    COALESCE(cd."budgetCurrency", fs."budgetCurrency") AS "budgetCurrency",
    COALESCE(cd."contractStartDate", fs."contractStartDate") AS "contractStartDate",
    COALESCE(cd."contractEndDate", fs."contractEndDate") AS "contractEndDate",
    rt."offsetDays" AS "renewalWindowDays",
        CASE
            WHEN COALESCE(cd."contractEndDate", fs."contractEndDate") IS NULL THEN NULL::integer
            ELSE COALESCE(cd."contractEndDate", fs."contractEndDate") - CURRENT_DATE
        END AS "renewalDaysLeft",
        CASE
            WHEN COALESCE(cd."contractEndDate", fs."contractEndDate") IS NULL THEN false
            WHEN rt."offsetDays" IS NULL THEN true
            ELSE CURRENT_DATE >= (COALESCE(cd."contractEndDate", fs."contractEndDate") - rt."offsetDays")
             AND CURRENT_DATE <= COALESCE(cd."contractEndDate", fs."contractEndDate")
        END AS "canRenew",
    "right"(COALESCE(fs."formSubmissionsCode", cd."formSubmissionCode", ''::character varying)::text, 4) AS "formSubmissionCodeEndsWith",
    "right"(COALESCE(cd."contractCode", ''::character varying)::text, 4) AS "contractCodeEndsWith",
        CASE
            WHEN fs.status::text = 'draft'::text THEN 'myRequest'::character varying
            WHEN fs.status::text = ANY (ARRAY['pending approval'::character varying::text, 'refer back'::character varying::text]) THEN 'pendingApproval'::character varying
            WHEN (EXISTS (
                SELECT 1
                  FROM workflow."submissionApprovals" x
                 WHERE x."submissionId" = fs.id
                   AND x."approvalStatus"::text = 'esign-initiated'::text
            )) THEN 'esignInitiated'::character varying
            WHEN fs.status::text = ANY (ARRAY['approved'::character varying::text, 'completed'::character varying::text, 'executed'::character varying::text]) THEN 'approvedRequest'::character varying
            WHEN cd.id IS NOT NULL THEN 'contractRepository'::character varying
            ELSE fs.status
        END AS "tabType",
    sa."levelOrder",
    wl."approverType",
    wl."delegationApproval" AS "levelDelegationApproval",
        CASE
            WHEN slot."subsetApprovalId" IS NOT NULL THEN slot."subsetDelegateUserId"
            ELSE COALESCE(sa."delegateUserId", sa."delegateUserRootId")
        END AS "delegationApproverId",
        CASE
            WHEN slot."subsetApprovalId" IS NOT NULL THEN upsd.email
            ELSE upd.email
        END AS "delegationApproverEmail",
        CASE
            WHEN slot."subsetApprovalId" IS NOT NULL
                THEN NULLIF(TRIM(BOTH FROM concat(COALESCE(upsd."firstName", ''::character varying), ' ', COALESCE(upsd."lastName", ''::character varying))), ''::text)
            ELSE NULLIF(TRIM(BOTH FROM concat(COALESCE(upd."firstName", ''::character varying), ' ', COALESCE(upd."lastName", ''::character varying))), ''::text)
        END AS "delegationApproverName",
    COALESCE(slot."subsetApprovalStatus", sa."approvalStatus") AS "workflowStatus",
    r.name AS "roleName",
        CASE
            WHEN slot."subsetDelegateUserId" IS NOT NULL
                THEN TRIM(BOTH FROM concat(COALESCE(upsd."firstName", ''::character varying), ' ', COALESCE(upsd."lastName", ''::character varying)))
            WHEN slot."subsetApprovalId" IS NOT NULL
                THEN TRIM(BOTH FROM concat(COALESCE(ups."firstName", ''::character varying), ' ', COALESCE(ups."lastName", ''::character varying)))
            WHEN COALESCE(sa."delegateUserId", sa."delegateUserRootId") IS NOT NULL
                THEN TRIM(BOTH FROM concat(COALESCE(upd."firstName", ''::character varying), ' ', COALESCE(upd."lastName", ''::character varying)))
            ELSE TRIM(BOTH FROM concat(COALESCE(ap."firstName", ''::character varying), ' ', COALESCE(ap."lastName", ''::character varying)))
        END AS "approverUserName",
        CASE
            WHEN slot."subsetDelegateUserId" IS NOT NULL THEN upsd.email
            WHEN slot."subsetApprovalId" IS NOT NULL THEN ups.email
            WHEN COALESCE(sa."delegateUserId", sa."delegateUserRootId") IS NOT NULL THEN upd.email
            ELSE ap.email
        END AS "approverUserEmail",
    sa."isFinalApprover",
    sa."groupApprovalResolution",
        CASE
            WHEN slot."subsetApprovalId" IS NOT NULL THEN slot."subsetActionAt"
            ELSE sa."actionAt"
        END AS "actionAt",
        CASE
            WHEN slot."subsetApprovalId" IS NOT NULL THEN slot."subsetComments"
            ELSE sa.comments
        END AS "approvalComments",
        CASE
            WHEN slot."subsetApprovalId" IS NOT NULL THEN slot."subsetIsCompleteStep"
            ELSE sa."isCompleteStep"
        END AS "isCompleteStep",
    COALESCE(sa."esignEnabled", wlo."esignEnabled", false) AS esign,
    COALESCE(sa."witnessEsignEnabled", wlo."witnessEsignRequired", false) AS "witnessSign",
        CASE
            WHEN COALESCE(slot."isAdminForceRow", false) THEN false
            WHEN slot."subsetApprovalId" IS NOT NULL THEN slot."subsetDelegateUserId" IS NOT NULL
            ELSE COALESCE(sa."delegateUserId", sa."delegateUserRootId") IS NOT NULL
        END AS "isDelegated",
    sls."finalApproverRole" AS "finalApproverRoleContains",
        CASE
            WHEN slot."subsetApprovalId" IS NOT NULL AND slot."subsetApprovalStatus"::text = 'pending'::text THEN r.name::text
            WHEN slot."subsetApprovalId" IS NULL
                AND NOT COALESCE(slot."isAdminForceRow", false)
                AND sa."approvalStatus"::text = 'pending'::text THEN r.name::text
            ELSE NULL::text
        END AS "currentRoleContains",
        CASE
            WHEN slot."subsetApprovalId" IS NOT NULL AND slot."subsetApprovalStatus"::text = 'pending'::text THEN true
            WHEN slot."subsetApprovalId" IS NULL
                AND NOT COALESCE(slot."isAdminForceRow", false)
                AND sa."approvalStatus"::text = 'pending'::text THEN true
            ELSE false
        END AS "isCurrentApprover",
    COALESCE(sls."approvalLevelCount", 0) AS "approvalLevelCountMin",
    COALESCE(sls."approvalLevelCount", 0) AS "approvalLevelCountMax",
        CASE
            WHEN slot."isAdminForceRow" THEN 'admin_force_complete'::text
            WHEN slot."subsetApprovalId" IS NOT NULL AND slot."subsetDelegateUserId" IS NOT NULL THEN 'delegated_approver'::text
            WHEN slot."subsetApprovalId" IS NULL
                AND COALESCE(sa."delegateUserId", sa."delegateUserRootId") IS NOT NULL THEN 'delegated_approver'::text
            WHEN COALESCE(slot."subsetApprovalStatus", sa."approvalStatus")::text = 'pending'::text THEN 'pending_approver'::text
            WHEN COALESCE(slot."subsetApprovalStatus", sa."approvalStatus")::text = ANY (ARRAY['approved'::text, 'rejected'::text, 'referback'::text]) THEN 'acted_approver'::text
            ELSE 'requestor_and_workflow'::text
        END AS involvement,
    slot."subsetApprovalStatus",
        CASE
            WHEN slot."subsetDelegateUserId" IS NULL THEN ups.email
            ELSE upsd.email
        END AS "subsetApproverEmail",
        CASE
            WHEN slot."subsetDelegateUserId" IS NULL
                THEN TRIM(BOTH FROM concat(COALESCE(ups."firstName", ''::character varying), ' ', COALESCE(ups."lastName", ''::character varying)))
            ELSE TRIM(BOTH FROM concat(COALESCE(upsd."firstName", ''::character varying), ' ', COALESCE(upsd."lastName", ''::character varying)))
        END AS "subsetApproverName",
        CASE
            WHEN slot."isAdminForceRow" THEN COALESCE(upd.email, ap.email)
            WHEN slot."subsetDelegateUserId" IS NOT NULL THEN upsd.email
            WHEN slot."subsetApprovalId" IS NOT NULL THEN ups.email
            WHEN COALESCE(sa."delegateUserId", sa."delegateUserRootId") IS NOT NULL THEN COALESCE(upd.email, ap.email)
            ELSE COALESCE(ups.email, ap.email)
        END AS "workflowApproverEmail",
        CASE
            WHEN slot."isAdminForceRow" THEN COALESCE(
                NULLIF(TRIM(BOTH FROM concat(COALESCE(upd."firstName", ''::character varying), ' ', COALESCE(upd."lastName", ''::character varying))), ''::text),
                TRIM(BOTH FROM concat(COALESCE(ap."firstName", ''::character varying), ' ', COALESCE(ap."lastName", ''::character varying)))
            )
            WHEN slot."subsetDelegateUserId" IS NOT NULL
                THEN TRIM(BOTH FROM concat(COALESCE(upsd."firstName", ''::character varying), ' ', COALESCE(upsd."lastName", ''::character varying)))
            WHEN slot."subsetApprovalId" IS NOT NULL
                THEN TRIM(BOTH FROM concat(COALESCE(ups."firstName", ''::character varying), ' ', COALESCE(ups."lastName", ''::character varying)))
            WHEN COALESCE(sa."delegateUserId", sa."delegateUserRootId") IS NOT NULL THEN COALESCE(
                NULLIF(TRIM(BOTH FROM concat(COALESCE(upd."firstName", ''::character varying), ' ', COALESCE(upd."lastName", ''::character varying))), ''::text),
                TRIM(BOTH FROM concat(COALESCE(ap."firstName", ''::character varying), ' ', COALESCE(ap."lastName", ''::character varying)))
            )
            ELSE COALESCE(
                NULLIF(TRIM(BOTH FROM concat(COALESCE(ups."firstName", ''::character varying), ' ', COALESCE(ups."lastName", ''::character varying))), ''::text),
                TRIM(BOTH FROM concat(COALESCE(ap."firstName", ''::character varying), ' ', COALESCE(ap."lastName", ''::character varying)))
            )
        END AS "workflowApproverName",
    COALESCE(slot."isAdminForceRow", false) AS "levelForceCompletedByAdmin",
        CASE
            WHEN slot."isAdminForceRow" THEN 'admin_force_complete'::text
            WHEN sa."groupApprovalResolution"::text = ANY (ARRAY['majority'::text, 'everyone'::text]) THEN 'subset_quorum'::text
            WHEN sa."groupApprovalResolution"::text = 'anyone'::text THEN 'anyone'::text
            ELSE 'single'::text
        END AS "levelActionSource",
    cd."contractCode",
    cd."contractName",
    cd.status::text AS "contractRepositoryStatus",
    cd.id IS NOT NULL AS "inContractRepository",
    parent_cd."contractCode" AS "parentContractCode",
    parent_cd."contractName" AS "parentContractName",
    parent_cd.status::text AS "parentContractStatus",
    parent_cd."submissionRefId" AS "parentSubmissionId",
    cd."parentContractId" IS NOT NULL OR fs."parentContractId" IS NOT NULL AS "hasParentContract",
    COALESCE(lc."linkedContracts", '[]'::jsonb) AS "linkedContracts",
    COALESCE(lc."linkedContractCount", 0) AS "linkedContractCount",
    COALESCE(lc."linkedContractCount", 0) > 0 AS "hasLinkedContracts",
    COALESCE(cdoc."aiDocumentCount", 0) AS "aiDocumentCount",
    COALESCE(cdoc."aiDocumentSummary", '[]'::jsonb) AS "aiDocumentSummary",
    fs."msaAttachmentId" IS NOT NULL
        OR fs."msaGeneratedAttachmentId" IS NOT NULL
        OR COALESCE(fs."msaDocumentGenerated", false) AS msa,
        CASE
            WHEN fs."msaAttachmentId" IS NOT NULL THEN 'msa_uploaded'::text
            WHEN fs."msaGeneratedAttachmentId" IS NOT NULL THEN 'msa_generated'::text
            ELSE ''::text
        END AS "msaType",
    COALESCE(sd."hasSupportingDocuments", false) AS "hasSupportingDocuments",
    COALESCE(sd."supportingDocumentCount", 0) AS "supportingDocumentCount",
    COALESCE(fs."counterPartySignRequired", false)
        OR fs."counterpartySignInitiatedAt" IS NOT NULL
        OR fs."counterpartySignCompletedAt" IS NOT NULL
        OR NULLIF(fs."counterpartySignStatus"::text, ''::text) IS NOT NULL AS "counterpartySign",
    COALESCE(fa."formFields", '[]'::jsonb) AS "formFields",
    fa."fieldCount",
    ( SELECT count(*)::integer AS count
           FROM forms."formFields" tff
          WHERE tff."formTemplateId" = fs."formTemplateId"
            AND tff."isActive" IS TRUE) AS "formTemplateFieldCount",
    COALESCE(( SELECT jsonb_agg(jsonb_build_object(
                'subsetId', sas_1.id,
                'userId', sas_1."userId",
                'userName', TRIM(BOTH FROM concat(COALESCE(sup."firstName", ''::character varying), ' ', COALESCE(sup."lastName", ''::character varying))),
                'userEmail', sup.email,
                'delegateUserId', sas_1."delegateUserId",
                'approvalStatus', sas_1."approvalStatus",
                'actionAt', sas_1."actionAt",
                'comments', sas_1.comments
            ) ORDER BY sas_1."actionAt", sas_1.id)
           FROM workflow."submissionApprovalsSubset" sas_1
             LEFT JOIN "userAccess"."userProfiles" sup ON sup.id = sas_1."userId"
          WHERE sas_1."submissionId" = fs.id
            AND sas_1."workflowLevelId" = wl.id
            AND COALESCE(sas_1."isActive", true) IS TRUE), '[]'::jsonb) AS "subsetApprovals",
    fs."createdAt",
    fs."updatedAt",
    fs."isActive"
   FROM forms."formSubmissions" fs
     JOIN forms."formTemplates" ft ON ft.id = fs."formTemplateId"
     JOIN forms."formTypes" fty ON fty.id = ft."formTypeId"
     LEFT JOIN workflow."submissionApprovals" sa
       ON sa."submissionId" = fs.id
      AND COALESCE(sa."isProposalEvaluation", false) IS FALSE
      AND COALESCE(sa."isActive", true) IS TRUE
     LEFT JOIN workflow."workflowLevels" wl ON wl.id = sa."workflowLevelId"
     LEFT JOIN workflow."workflowSetups" ws ON ws.id = wl."workflowSetupId"
     LEFT JOIN workflow."workflowLevelOptions" wlo ON wlo."workflowLevelId" = wl.id
     LEFT JOIN "userAccess".roles r ON r.id = sa."roleId"
     LEFT JOIN "userAccess"."userProfiles" up ON up.id = fs."createdBy"
     LEFT JOIN "userAccess"."userProfiles" ap ON ap.id = sa."userId"
     LEFT JOIN "userAccess"."userProfiles" upd ON upd.id = COALESCE(sa."delegateUserId", sa."delegateUserRootId")
     LEFT JOIN LATERAL (
         SELECT
            sas.id AS "subsetApprovalId",
            sas."approvalStatus" AS "subsetApprovalStatus",
            sas."userId" AS "subsetUserId",
            sas."delegateUserId" AS "subsetDelegateUserId",
            sas."actionAt" AS "subsetActionAt",
            sas.comments AS "subsetComments",
            sas."isCompleteStep" AS "subsetIsCompleteStep",
            false AS "isAdminForceRow"
           FROM workflow."submissionApprovalsSubset" sas
          WHERE sas."submissionId" = sa."submissionId"
            AND sas."workflowLevelId" = sa."workflowLevelId"
            AND COALESCE(sas."isActive", true) IS TRUE
            AND COALESCE(sas."isProposalEvaluation", false) IS FALSE
        UNION ALL
         SELECT
            NULL::uuid,
            NULL::character varying,
            NULL::uuid,
            NULL::uuid,
            NULL::timestamp with time zone,
            NULL::text,
            NULL::boolean,
            true
          WHERE sa.id IS NOT NULL
            AND (sa."groupApprovalResolution"::text = ANY (ARRAY['majority'::text, 'everyone'::text]))
            AND (sa."approvalStatus"::text = ANY (ARRAY['approved'::text, 'esign-initiated'::text]))
            AND sa."userId" IS NOT NULL
            AND NOT (EXISTS (
                SELECT 1
                  FROM workflow."submissionApprovalsSubset" x
                 WHERE x."submissionId" = sa."submissionId"
                   AND x."workflowLevelId" = sa."workflowLevelId"
                   AND x."userId" = sa."userId"
                   AND COALESCE(x."isActive", true) IS TRUE
                   AND COALESCE(x."isProposalEvaluation", false) IS FALSE
                   AND (x."approvalStatus"::text = ANY (ARRAY['approved'::text, 'esign-initiated'::text]))
            ))
     ) slot ON true
     LEFT JOIN "userAccess"."userProfiles" ups ON ups.id = slot."subsetUserId"
     LEFT JOIN "userAccess"."userProfiles" upsd ON upsd.id = slot."subsetDelegateUserId"
     LEFT JOIN master.organisations org ON org.id = fs."vendorId"
     LEFT JOIN "userAccess".departments d ON d.id = sa."departmentId"
     LEFT JOIN contracts."contractDetails" cd
       ON cd."submissionRefId" = fs.id
      AND COALESCE(cd."isActive", true) IS TRUE
     LEFT JOIN contracts."contractDetails" parent_cd
       ON parent_cd.id = COALESCE(cd."parentContractId", fs."parentContractId")
     LEFT JOIN master.organisations cd_org ON cd_org.id = cd."vendorId"
     LEFT JOIN "userAccess".departments cd_dept ON cd_dept.id = fs."departmentId"
     LEFT JOIN linked_contracts lc ON lc."contractDetailId" = cd.id
     LEFT JOIN contract_docs cdoc ON cdoc."contractId" = cd.id
     LEFT JOIN signature_agg sig ON sig."submissionId" = fs.id
     LEFT JOIN field_agg fa ON fa."submissionId" = fs.id
     LEFT JOIN supporting_docs sd ON sd."submissionId" = fs.id
     LEFT JOIN submission_level_stats sls ON sls."submissionId" = fs.id
     LEFT JOIN renewal_trigger rt ON true
  WHERE fs."isActive" IS TRUE
  ORDER BY fs."createdAt" DESC NULLS LAST,
           COALESCE(cd."contractCode", fs."formSubmissionsCode"),
           sa."levelOrder",
           sa.id,
           slot."isAdminForceRow",
           slot."subsetApprovalId";


DROP FUNCTION IF EXISTS reports.get_contract_form_ai(jsonb, integer, integer);
DROP FUNCTION IF EXISTS reports.get_contract_form_ai(text, text[], jsonb, integer, integer);

CREATE OR REPLACE FUNCTION reports.get_contract_form_ai(
    p_email text,
    p_tab_types text[] DEFAULT NULL::text[],
    p_filters jsonb DEFAULT '{}'::jsonb,
    p_page integer DEFAULT 1,
    p_page_size integer DEFAULT 10
)
RETURNS TABLE(
    "totalRowCount" bigint,
    "submissionId" uuid,
    "formSubmissionsCode" text,
    "formSubmissionStatus" text,
    title text,
    "formTypeCode" text,
    "formTypeName" text,
    "createdSource" text,
    "requestorName" text,
    "requestorEmail" text,
    "vendorName" text,
    "vendorCode" text,
    "FormSubmissionDepartmentName" text,
    "FormSubmissionDepartmentCode" text,
    "budgetValue" numeric,
    "budgetMin" numeric,
    "budgetMax" numeric,
    "budgetCurrency" text,
    "contractStartDate" date,
    "contractEndDate" date,
    "renewalWindowDays" integer,
    "renewalDaysLeft" integer,
    "canRenew" boolean,
    "formSubmissionCodeEndsWith" text,
    "contractCodeEndsWith" text,
    "tabType" text,
    "levelOrder" integer,
    "approverType" text,
    "levelDelegationApproval" boolean,
    "delegationApproverId" uuid,
    "delegationApproverEmail" text,
    "delegationApproverName" text,
    "workflowStatus" text,
    "roleName" text,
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
    "contractCode" text,
    "contractName" text,
    "contractRepositoryStatus" text,
    "inContractRepository" boolean,
    "parentContractCode" text,
    "parentContractName" text,
    "parentContractStatus" text,
    "parentSubmissionId" uuid,
    "hasParentContract" boolean,
    "linkedContracts" jsonb,
    "linkedContractCount" integer,
    "hasLinkedContracts" boolean,
    "aiDocumentCount" integer,
    "aiDocumentSummary" jsonb,
    msa boolean,
    "msaType" text,
    "hasSupportingDocuments" boolean,
    "supportingDocumentCount" integer,
    "counterpartySign" boolean,
    "formFields" jsonb,
    "fieldCount" integer,
    "formTemplateFieldCount" integer,
    "subsetApprovals" jsonb,
    "createdAt" timestamp with time zone,
    "updatedAt" timestamp with time zone,
    "isActive" boolean
)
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
            f."submissionId",
            f."createdAt"
        FROM filtered f
        ORDER BY f."submissionId", f."createdAt" DESC NULLS LAST
    ) s
    ORDER BY s."createdAt" DESC NULLS LAST, s."submissionId"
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
ORDER BY f."createdAt" DESC NULLS LAST,
         COALESCE(f."contractCode", f."formSubmissionsCode"),
         f."levelOrder",
         f."subsetApproverEmail" NULLS LAST
$q$,
        v_scope_ids,
        v_filter_a,
        p_page_size,
        v_offset
    );

    RETURN QUERY EXECUTE v_sql;
END;
$function$;


-- ==========================================================
-- RFP categories
-- ==========================================================
CREATE TABLE IF NOT EXISTS master."rfpCategory"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    name VARCHAR(150) NOT NULL,
    code VARCHAR(50) NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_rfp_category_code UNIQUE (code)
);
CREATE INDEX IF NOT EXISTS idx_rfp_category_name
    ON master."rfpCategory" (name);
CREATE INDEX IF NOT EXISTS idx_rfp_category_active
    ON master."rfpCategory" ("isActive");
INSERT INTO master."rfpCategory" (name, code)
VALUES
    ('IT & Software', 'it_software'),
    ('IT Hardware', 'it_hardware'),
    ('Cloud & Infrastructure', 'cloud_infrastructure'),
    ('Professional Services', 'professional_services'),
    ('Consulting Services', 'consulting_services'),
    ('Marketing & Advertising', 'marketing_advertising'),
    ('Staffing & Recruitment', 'staffing_recruitment'),
    ('Facilities & Maintenance', 'facilities_maintenance'),
    ('Construction', 'construction'),
    ('Equipment & Machinery', 'equipment_machinery'),
    ('Logistics & Transportation', 'logistics_transportation'),
    ('Security Services', 'security_services'),
    ('Legal Services', 'legal_services'),
    ('Finance & Accounting', 'finance_accounting'),
    ('Training & Education', 'training_education'),
    ('Other', 'other')
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    "isActive" = TRUE,
    "updatedAt" = NOW();
-- ==========================================================
-- Organisation ↔ RFP category
-- ==========================================================
CREATE TABLE IF NOT EXISTS master."organisationCategory"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "organisationId" UUID NOT NULL,
    "rfpCategoryId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT fk_organisation_category_organisation
        FOREIGN KEY ("organisationId")
        REFERENCES master.organisations (id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_organisation_category_rfp_category
        FOREIGN KEY ("rfpCategoryId")
        REFERENCES master."rfpCategory" (id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT uq_organisation_category
        UNIQUE ("organisationId", "rfpCategoryId")
);
CREATE INDEX IF NOT EXISTS idx_organisation_category_organisation
    ON master."organisationCategory" ("organisationId");
CREATE INDEX IF NOT EXISTS idx_organisation_category_rfp_category
    ON master."organisationCategory" ("rfpCategoryId");
CREATE INDEX IF NOT EXISTS idx_organisation_category_active
    ON master."organisationCategory" ("isActive");
ALTER TABLE forms."rfpSubmissions"
    ADD COLUMN IF NOT EXISTS "rfpCategoryId" UUID;
ALTER TABLE forms."rfpSubmissions"
    ADD CONSTRAINT fk_rfp_submissions_rfp_categoryid
        FOREIGN KEY ("rfpCategoryId")
        REFERENCES master."rfpCategory" (id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_rfp_submissions_rfp_category_id
    ON forms."rfpSubmissions" ("rfpCategoryId");
ALTER TABLE master."rfpCategory"
    ADD COLUMN IF NOT EXISTS "createdBy" UUID,
    ADD COLUMN IF NOT EXISTS "updatedBy" UUID;
ALTER TABLE master."rfpCategory"
    ADD CONSTRAINT fk_rfp_categories_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles" (id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT;
ALTER TABLE master."rfpCategory"
    ADD CONSTRAINT fk_rfp_categories_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles" (id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT;
ALTER TABLE master."organisationCategory"
    ADD COLUMN IF NOT EXISTS "createdBy" UUID,
    ADD COLUMN IF NOT EXISTS "updatedBy" UUID;
ALTER TABLE master."organisationCategory"
    ADD CONSTRAINT fk_organisation_categories_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles" (id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT;
ALTER TABLE master."organisationCategory"
    ADD CONSTRAINT fk_organisation_categories_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles" (id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT;