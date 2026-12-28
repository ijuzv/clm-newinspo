-- reports."contractFormAiView" and reports.get_contract_form_ai
-- Drop the function first: it depends on the view.

DROP FUNCTION if exists reports.get_contract_form_ai(jsonb, int4, int4);

drop view if exists reports."contractFormAiView";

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
          WHERE fa_1."sourceType" = 'form_submission'::forms.file_attachment_source_type AND fa_1."isActive" IS TRUE AND (fa_1.kind = ANY (ARRAY['document'::forms.file_attachment_kind, 'field'::forms.file_attachment_kind]))
          GROUP BY fa_1."sourceId"
        ), submission_level_stats AS (
         SELECT sa_1."submissionId",
            count(*)::integer AS "approvalLevelCount",
            array_remove(array_agg(DISTINCT r_1.name ORDER BY r_1.name) FILTER (WHERE r_1.name IS NOT NULL), NULL::character varying) AS "approvalRoles",
            array_remove(array_agg(DISTINCT r_1.name ORDER BY r_1.name) FILTER (WHERE sa_1."isFinalApprover" IS TRUE AND r_1.name IS NOT NULL), NULL::character varying) AS "finalApproverRoles"
           FROM workflow."submissionApprovals" sa_1
             LEFT JOIN "userAccess".roles r_1 ON r_1.id = sa_1."roleId"
          WHERE sa_1."submissionId" IS NOT NULL AND COALESCE(sa_1."isProposalEvaluation", false) IS FALSE AND COALESCE(sa_1."isActive", true) IS TRUE
          GROUP BY sa_1."submissionId"
        ), linked_contracts AS (
         SELECT lcd."contractDetailId",
            COALESCE(jsonb_agg(jsonb_build_object('linkedContractId', lcd.id, 'contractName', lcd."contractName", 'contractCode', lcd."contractCode", 'submissionRefId', lcd."submissionRefId", 'formSubmissionCode', lcd."formSubmissionCode", 'vendorId', lcd."vendorId", 'status', lcd.status, 'budgetValue', lcd."budgetValue", 'budgetCurrency', lcd."budgetCurrency", 'contractStartDate', lcd."contractStartDate", 'contractEndDate', lcd."contractEndDate") ORDER BY lcd."contractCode"), '[]'::jsonb) AS "linkedContracts",
            count(*)::integer AS "linkedContractCount"
           FROM contracts."linkedContractDetails" lcd
          WHERE lcd."isActive" IS TRUE
          GROUP BY lcd."contractDetailId"
        ), contract_docs AS (
         SELECT d_1."contractId",
            count(*)::integer AS "aiDocumentCount",
            bool_or(d_1.status::text = ANY (ARRAY['ready'::text, 'chunk_ready'::text])) AS "hasAiDocumentsReady",
            COALESCE(jsonb_agg(jsonb_build_object('documentId', d_1.id, 'status', d_1.status, 'totalPages', d_1."totalPages", 'totalChunks', d_1."totalChunks", 'summary', d_1.summary) ORDER BY d_1."createdAt"), '[]'::jsonb) AS "aiDocuments"
           FROM ai.documents d_1
          WHERE d_1."isActive" IS TRUE AND COALESCE(d_1."isDeleted", false) IS FALSE AND d_1."contractId" IS NOT NULL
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
        )
 SELECT fs.id AS "submissionId",
    fs."formSubmissionsCode",
    fs.status AS "formSubmissionStatus",
    COALESCE(cd."contractName", fs."contractName", ft.title) AS title,
    ft.title AS "templateTitle",
    ft."formCode" AS "templateCode",
    ft.version AS "templateVersion",
    fty.code AS "formTypeCode",
    fty.name AS "formTypeName",
    fs."createdSource",
    COALESCE(cd."requestorName", fs."requestorName", TRIM(BOTH FROM concat(COALESCE(up."firstName", ''::character varying), ' ', COALESCE(up."lastName", ''::character varying)))::character varying) AS "requestorName",
    COALESCE(cd."requestorEmail", fs."requestorEmail", up.email) AS "requestorEmail",
    COALESCE(cd_org."organisationName", org."organisationName") AS "vendorName",
    COALESCE(cd_org."organisationCode", org."organisationCode") AS "vendorCode",
    COALESCE(cd_dept.name, d.name) AS "departmentName",
    COALESCE(cd_dept.code, d.code) AS "departmentCode",
    COALESCE(cd."budgetValue", fs."budgetValue") AS "budgetValue",
    COALESCE(cd."budgetValue", fs."budgetValue") AS "budgetMin",
    COALESCE(cd."budgetValue", fs."budgetValue") AS "budgetMax",
    COALESCE(cd."budgetCurrency", fs."budgetCurrency") AS "budgetCurrency",
    COALESCE(cd."contractStartDate", fs."contractStartDate") AS "contractStartDate",
    COALESCE(cd."contractEndDate", fs."contractEndDate") AS "contractEndDate",
    "right"(COALESCE(fs."formSubmissionsCode", cd."formSubmissionCode", ''::character varying)::text, 4) AS "codeEndsWith",
        CASE
            WHEN fs.status::text = 'draft'::text THEN 'myRequest'::character varying
            WHEN fs.status::text = ANY (ARRAY['pending approval'::character varying::text, 'refer back'::character varying::text]) THEN 'pendingApproval'::character varying
            WHEN (EXISTS ( SELECT 1
               FROM workflow."submissionApprovals" x
              WHERE x."submissionId" = fs.id AND x."approvalStatus"::text = 'esign-initiated'::text)) THEN 'esignInitiated'::character varying
            WHEN fs.status::text = ANY (ARRAY['approved'::character varying::text, 'completed'::character varying::text, 'executed'::character varying::text]) THEN 'approvedRequest'::character varying
            WHEN cd.id IS NOT NULL THEN 'contractRepository'::character varying
            ELSE fs.status
        END AS "tabType",
    ws.id AS "workflowSetupId",
    ws.name AS "workflowSetupName",
    ws."versionNumber" AS "workflowSetupVersion",
    ws.status AS "workflowSetupStatus",
    ws.description AS "workflowSetupDescription",
    wl.id AS "workflowLevelId",
    sa."levelOrder",
    wl."levelOrder" AS "setupLevelOrder",
    wl."approverType",
    wl."conditionMatch",
    wl."businessLogicEnabled",
    wl."delegationApproval" AS "levelDelegationApproval",
        CASE
            WHEN sa."delegateUserId" IS NOT NULL THEN sa."delegateUserId"
            WHEN sa."delegateUserRootId" IS NOT NULL THEN sa."delegateUserRootId"
            ELSE NULL::uuid
        END AS "delegationApproverId",
    sa.id AS "approvalId",
    sa."approvalStatus" AS status,
    r.name AS "roleName",
    sa."roleId",
    sa."userId" AS "approverUserId",
    TRIM(BOTH FROM concat(COALESCE(ap."firstName", ''::character varying), ' ', COALESCE(ap."lastName", ''::character varying))) AS "approverUserName",
    ap.email AS "approverUserEmail",
    sa."isFinalApprover",
    sa."groupApprovalResolution",
    sa."actionAt",
    sa.comments AS "approvalComments",
    sa."isCompleteStep",
    COALESCE(sa."esignEnabled", wlo."esignEnabled", false) AS esign,
    COALESCE(sa."witnessEsignEnabled", wlo."witnessEsignRequired", false) AS "witnessSign",
    sa."delegateUserId" IS NOT NULL OR sa."delegateUserRootId" IS NOT NULL AS "isDelegated",
    COALESCE(wl."delegationApproval", false) AS "hasDelegation",
    COALESCE(sa."slaEnabled", wlo."slaEnabled", false) AS "slaEnabled",
    COALESCE(sa."slaEnabled", false) AND sa."approvalStatus"::text = 'pending'::text AND sa."slaExceedsAt" IS NOT NULL AND sa."slaExceedsAt" < now() AS "slaBreached",
    COALESCE(sa."slaAutoApproveEnabled", wlo."slaAutoApprove", false) AS "slaAutoApprove",
    sa."slaDuration",
    sa."slaUnit",
    sa."slaExceedsAt",
    COALESCE(sa."approveQuestionairePopup", wlo."approveQuestionnairePopup", false) OR sa."approveQuestionnaireFormTemplateId" IS NOT NULL AS "hasApproveQuestionnaire",
    COALESCE(sa."rejectQuestionnairePopup", wlo."rejectQuestionnairePopup", false) OR sa."rejectQuestionnaireFormTemplateId" IS NOT NULL AS "hasRejectQuestionnaire",
    COALESCE(sa."referbackReinitiateFlow", wlo."referbackReinitiateFlow") AS "referbackReinitiateFlow",
    COALESCE(sls."approvalRoles", ARRAY[]::character varying[]) AS "approvalRoleContains",
    COALESCE(sls."finalApproverRoles", ARRAY[]::character varying[]) AS "finalApproverRoleContains",
        CASE
            WHEN sa."approvalStatus"::text = 'pending'::text AND r.name IS NOT NULL THEN ARRAY[r.name::character varying]
            ELSE ARRAY[]::character varying[]
        END AS "currentRoleContains",
    COALESCE(sls."approvalLevelCount", 0) AS "approvalLevelCountMin",
    COALESCE(sls."approvalLevelCount", 0) AS "approvalLevelCountMax",
        CASE
            WHEN sa."delegateUserId" IS NOT NULL THEN 'delegated_approver'::text
            WHEN sa."approvalStatus"::text = 'pending'::text THEN 'pending_approver'::text
            WHEN sa."approvalStatus"::text = ANY (ARRAY['approved'::character varying::text, 'rejected'::character varying::text, 'referback'::character varying::text]) THEN 'acted_approver'::text
            ELSE 'requestor_and_workflow'::text
        END AS involvement,
    cd.id AS "contractId",
    cd."contractCode",
    cd."contractName",
    cd.status::text AS "contractRepositoryStatus",
    cd."createdAt" AS "contractCreatedAt",
    cd."updatedAt" AS "contractUpdatedAt",
    cd.id IS NOT NULL AS "inContractRepository",
    parent_cd.id AS "parentContractId",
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
    COALESCE(sig."hasSignatureRun", false) AS "hasSignatureRun",
    sig."signatureOverallStatus",
    sig."signatureProvider",
    sig."signatureEnvelopeId",
    fs."msaAttachmentId" IS NOT NULL OR fs."msaGeneratedAttachmentId" IS NOT NULL OR COALESCE(fs."msaDocumentGenerated", false) AS msa,
        CASE
            WHEN fs."msaAttachmentId" IS NOT NULL THEN 'msa_uploaded'::text
            WHEN fs."msaGeneratedAttachmentId" IS NOT NULL THEN 'msa_generated'::text
            ELSE ''::text
        END AS "msaType",
    COALESCE(sd."hasSupportingDocuments", false) AS "hasSupportingDocuments",
    COALESCE(sd."supportingDocumentCount", 0) AS "supportingDocumentCount",
    COALESCE(fs."counterPartySignRequired", false) OR fs."counterpartySignInitiatedAt" IS NOT NULL OR fs."counterpartySignCompletedAt" IS NOT NULL OR NULLIF(fs."counterpartySignStatus"::text, ''::text) IS NOT NULL AS "counterpartySign",
    COALESCE(fa."formFields", '[]'::jsonb) AS "formFields",
    fa."fieldCount",
    ( SELECT count(*)::integer AS count
           FROM forms."formFields" tff
          WHERE tff."formTemplateId" = fs."formTemplateId" AND tff."isActive" IS TRUE) AS "formTemplateFieldCount",
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('conditionId', wbc.id, 'fieldId', wbc."formTemplateFieldId", 'operatorType', wbc."operatorType", 'fieldValueText', wbc."fieldValueText", 'fieldValueFrom', wbc."fieldValueFrom", 'fieldValueTo', wbc."fieldValueTo") ORDER BY wbc.id) AS jsonb_agg
           FROM workflow."workflowBusinessConditions" wbc
          WHERE wbc."workflowLevelId" = wl.id AND wbc."isActive" IS TRUE), '[]'::jsonb) AS "levelBusinessConditions",
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('subsetId', sas.id, 'userId', sas."userId", 'userName', TRIM(BOTH FROM concat(COALESCE(sup."firstName", ''::character varying), ' ', COALESCE(sup."lastName", ''::character varying))), 'userEmail', sup.email, 'approvalStatus', sas."approvalStatus", 'actionAt', sas."actionAt", 'comments', sas.comments) ORDER BY sas."actionAt", sas.id) AS jsonb_agg
           FROM workflow."submissionApprovalsSubset" sas
             LEFT JOIN "userAccess"."userProfiles" sup ON sup.id = sas."userId"
          WHERE sas."submissionId" = fs.id AND sas."workflowLevelId" = wl.id AND COALESCE(sas."isActive", true) IS TRUE), '[]'::jsonb) AS "subsetApprovals",
    fs."createdAt",
    fs."updatedAt",
    fs."isActive"
   FROM forms."formSubmissions" fs
     JOIN forms."formTemplates" ft ON ft.id = fs."formTemplateId"
     JOIN forms."formTypes" fty ON fty.id = ft."formTypeId"
     JOIN workflow."submissionApprovals" sa ON sa."submissionId" = fs.id AND COALESCE(sa."isProposalEvaluation", false) IS FALSE AND COALESCE(sa."isActive", true) IS TRUE
     JOIN workflow."workflowLevels" wl ON wl.id = sa."workflowLevelId"
     JOIN workflow."workflowSetups" ws ON ws.id = wl."workflowSetupId"
     LEFT JOIN workflow."workflowLevelOptions" wlo ON wlo."workflowLevelId" = wl.id
     LEFT JOIN "userAccess".roles r ON r.id = sa."roleId"
     LEFT JOIN "userAccess"."userProfiles" up ON up.id = fs."createdBy"
     LEFT JOIN "userAccess"."userProfiles" ap ON ap.id = sa."userId"
     LEFT JOIN master.organisations org ON org.id = fs."vendorId"
     LEFT JOIN "userAccess".departments d ON d.id = COALESCE(sa."departmentId", fs."departmentId")
     LEFT JOIN contracts."contractDetails" cd ON cd."submissionRefId" = fs.id AND COALESCE(cd."isActive", true) IS TRUE
     LEFT JOIN contracts."contractDetails" parent_cd ON parent_cd.id = COALESCE(cd."parentContractId", fs."parentContractId")
     LEFT JOIN master.organisations cd_org ON cd_org.id = cd."vendorId"
     LEFT JOIN "userAccess".departments cd_dept ON cd_dept.id = cd."departmentId"
     LEFT JOIN linked_contracts lc ON lc."contractDetailId" = cd.id
     LEFT JOIN contract_docs cdoc ON cdoc."contractId" = cd.id
     LEFT JOIN signature_agg sig ON sig."submissionId" = fs.id
     LEFT JOIN field_agg fa ON fa."submissionId" = fs.id
     LEFT JOIN supporting_docs sd ON sd."submissionId" = fs.id
     LEFT JOIN submission_level_stats sls ON sls."submissionId" = fs.id
  WHERE fs."isActive" IS TRUE AND fs."rfpSubmissionId" IS NULL
  ORDER BY (COALESCE(cd."contractCode", fs."formSubmissionsCode")), sa."levelOrder", sa.id;


CREATE OR REPLACE FUNCTION reports.get_contract_form_ai(p_filters jsonb DEFAULT '{}'::jsonb, p_page integer DEFAULT 1, p_page_size integer DEFAULT 10)
 RETURNS TABLE("totalRowCount" bigint, "submissionId" uuid, "formSubmissionsCode" text, "formSubmissionStatus" text, title text, "templateTitle" text, "templateCode" text, "templateVersion" integer, "formTypeCode" text, "formTypeName" text, "createdSource" text, "requestorName" text, "requestorEmail" text, "vendorName" text, "vendorCode" text, "departmentName" text, "departmentCode" text, "budgetValue" numeric, "budgetMin" numeric, "budgetMax" numeric, "budgetCurrency" text, "contractStartDate" date, "contractEndDate" date, "codeEndsWith" text, "tabType" text, "workflowSetupId" uuid, "workflowSetupName" text, "workflowSetupVersion" integer, "workflowSetupStatus" text, "workflowSetupDescription" text, "workflowLevelId" uuid, "levelOrder" integer, "setupLevelOrder" integer, "approverType" text, "conditionMatch" text, "businessLogicEnabled" boolean, "levelDelegationApproval" boolean, "delegationApproverId" uuid, "approvalId" uuid, status text, "roleName" text, "roleId" uuid, "approverUserId" uuid, "approverUserName" text, "approverUserEmail" text, "isFinalApprover" boolean, "groupApprovalResolution" text, "actionAt" timestamp with time zone, "approvalComments" text, "isCompleteStep" boolean, esign boolean, "witnessSign" boolean, "isDelegated" boolean, "hasDelegation" boolean, "slaEnabled" boolean, "slaBreached" boolean, "slaAutoApprove" boolean, "slaDuration" integer, "slaUnit" text, "slaExceedsAt" timestamp with time zone, "hasApproveQuestionnaire" boolean, "hasRejectQuestionnaire" boolean, "referbackReinitiateFlow" text, "approvalRoleContains" text[], "finalApproverRoleContains" text[], "currentRoleContains" text[], "approvalLevelCountMin" integer, "approvalLevelCountMax" integer, involvement text, "contractId" uuid, "contractCode" text, "contractName" text, "contractRepositoryStatus" text, "contractCreatedAt" timestamp with time zone, "contractUpdatedAt" timestamp with time zone, "inContractRepository" boolean, "parentContractId" uuid, "parentContractCode" text, "parentContractName" text, "parentContractStatus" text, "parentSubmissionId" uuid, "hasParentContract" boolean, "linkedContracts" jsonb, "linkedContractCount" integer, "hasLinkedContracts" boolean, "aiDocumentCount" integer, "hasAiDocumentsReady" boolean, "aiDocuments" jsonb, "hasSignatureRun" boolean, "signatureOverallStatus" text, "signatureProvider" text, "signatureEnvelopeId" text, msa boolean, "msaType" text, "hasSupportingDocuments" boolean, "supportingDocumentCount" integer, "counterpartySign" boolean, "formFields" jsonb, "fieldCount" integer, "formTemplateFieldCount" integer, "levelBusinessConditions" jsonb, "subsetApprovals" jsonb, "createdAt" timestamp with time zone, "updatedAt" timestamp with time zone, "isActive" boolean)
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
    v_filter_a2 text;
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
            'submissionId',
            'formSubmissionsCode',
            'formSubmissionStatus',
            'title',
            'templateTitle',
            'templateCode',
            'templateVersion',
            'formTypeCode',
            'formTypeName',
            'createdSource',
            'requestorName',
            'requestorEmail',
            'vendorName',
            'vendorCode',
            'departmentName',
            'departmentCode',
            'budgetValue',
            'budgetMin',
            'budgetMax',
            'budgetCurrency',
            'contractStartDate',
            'contractEndDate',
            'codeEndsWith',
            'tabType',
            'workflowSetupId',
            'workflowSetupName',
            'workflowSetupVersion',
            'workflowSetupStatus',
            'workflowLevelId',
            'levelOrder',
            'setupLevelOrder',
            'approverType',
            'conditionMatch',
            'businessLogicEnabled',
            'levelDelegationApproval',
            'delegationApproverId',
            'approvalId',
            'status',
            'roleName',
            'roleId',
            'approverUserId',
            'approverUserName',
            'approverUserEmail',
            'isFinalApprover',
            'groupApprovalResolution',
            'isCompleteStep',
            'esign',
            'witnessSign',
            'isDelegated',
            'hasDelegation',
            'slaEnabled',
            'slaBreached',
            'slaAutoApprove',
            'slaDuration',
            'slaUnit',
            'hasApproveQuestionnaire',
            'hasRejectQuestionnaire',
            'referbackReinitiateFlow',
            'approvalLevelCountMin',
            'approvalLevelCountMax',
            'involvement',
            'contractId',
            'contractCode',
            'contractName',
            'contractRepositoryStatus',
            'inContractRepository',
            'parentContractId',
            'parentContractCode',
            'parentContractName',
            'parentContractStatus',
            'parentSubmissionId',
            'hasParentContract',
            'linkedContractCount',
            'hasLinkedContracts',
            'aiDocumentCount',
            'hasAiDocumentsReady',
            'hasSignatureRun',
            'signatureOverallStatus',
            'signatureProvider',
            'signatureEnvelopeId',
            'msa',
            'msaType',
            'hasSupportingDocuments',
            'supportingDocumentCount',
            'counterpartySign',
            'fieldCount',
            'formTemplateFieldCount',
            'isActive'
        ) THEN
            RAISE EXCEPTION 'Invalid filter column: %', v_key;
        END IF;

        IF v_where <> '' THEN
            v_where := v_where || ' AND ';
        END IF;

        IF v_value = 'null'::jsonb THEN
            v_where := v_where || format('a.%I IS NULL', v_key);

        ELSIF jsonb_typeof(v_value) = 'boolean' THEN
            v_where := v_where || format('a.%I = %s', v_key, v_value::text);

        ELSIF jsonb_typeof(v_value) = 'number' THEN
            v_where := v_where || format('a.%I = %s', v_key, v_value::text);

        ELSE
            v_where := v_where || format('a.%I::text = %L', v_key, v_value #>> '{}');
        END IF;
    END LOOP;

    v_filter_a  := CASE WHEN v_where <> '' THEN ' WHERE ' || v_where ELSE '' END;
    v_filter_a2 := CASE WHEN v_where <> '' THEN ' WHERE ' || replace(v_where, 'a.', 'a2.') ELSE '' END;

    v_sql := format(
$q$
        SELECT
            (
                SELECT COUNT(DISTINCT a2."submissionId")::bigint
                FROM reports."contractFormAiView" a2
                %s
            ) AS "totalRowCount",

            a."submissionId",
            a."formSubmissionsCode"::text,
            a."formSubmissionStatus"::text,
            a.title::text,
            a."templateTitle"::text,
            a."templateCode"::text,
            a."templateVersion"::integer,
            a."formTypeCode"::text,
            a."formTypeName"::text,
            a."createdSource"::text,
            a."requestorName"::text,
            a."requestorEmail"::text,
            a."vendorName"::text,
            a."vendorCode"::text,
            a."departmentName"::text,
            a."departmentCode"::text,
            a."budgetValue"::numeric,
            a."budgetMin"::numeric,
            a."budgetMax"::numeric,
            a."budgetCurrency"::text,
            a."contractStartDate"::date,
            a."contractEndDate"::date,
            a."codeEndsWith"::text,
            a."tabType"::text,

            a."workflowSetupId",
            a."workflowSetupName"::text,
            a."workflowSetupVersion"::integer,
            a."workflowSetupStatus"::text,
            a."workflowSetupDescription"::text,

            a."workflowLevelId",
            a."levelOrder"::integer,
            a."setupLevelOrder"::integer,
            a."approverType"::text,
            a."conditionMatch"::text,
            a."businessLogicEnabled"::boolean,
            a."levelDelegationApproval"::boolean,
            a."delegationApproverId",
            a."approvalId",
            a.status::text,
            a."roleName"::text,
            a."roleId",
            a."approverUserId",
            a."approverUserName"::text,
            a."approverUserEmail"::text,
            a."isFinalApprover"::boolean,
            a."groupApprovalResolution"::text,
            a."actionAt"::timestamptz,
            a."approvalComments"::text,
            a."isCompleteStep"::boolean,
            a.esign::boolean,
            a."witnessSign"::boolean,
            a."isDelegated"::boolean,
            a."hasDelegation"::boolean,
            a."slaEnabled"::boolean,
            a."slaBreached"::boolean,
            a."slaAutoApprove"::boolean,
            a."slaDuration"::integer,
            a."slaUnit"::text,
            a."slaExceedsAt"::timestamptz,
            a."hasApproveQuestionnaire"::boolean,
            a."hasRejectQuestionnaire"::boolean,
            a."referbackReinitiateFlow"::text,
            a."approvalRoleContains"::text[],
            a."finalApproverRoleContains"::text[],
            a."currentRoleContains"::text[],
            a."approvalLevelCountMin"::integer,
            a."approvalLevelCountMax"::integer,
            a.involvement::text,

            a."contractId",
            a."contractCode"::text,
            a."contractName"::text,
            a."contractRepositoryStatus"::text,
            a."contractCreatedAt"::timestamptz,
            a."contractUpdatedAt"::timestamptz,
            a."inContractRepository"::boolean,
            a."parentContractId",
            a."parentContractCode"::text,
            a."parentContractName"::text,
            a."parentContractStatus"::text,
            a."parentSubmissionId",
            a."hasParentContract"::boolean,
            a."linkedContracts"::jsonb,
            a."linkedContractCount"::integer,
            a."hasLinkedContracts"::boolean,
            a."aiDocumentCount"::integer,
            a."hasAiDocumentsReady"::boolean,
            a."aiDocuments"::jsonb,
            a."hasSignatureRun"::boolean,
            a."signatureOverallStatus"::text,
            a."signatureProvider"::text,
            a."signatureEnvelopeId"::text,

            a.msa::boolean,
            a."msaType"::text,
            a."hasSupportingDocuments"::boolean,
            a."supportingDocumentCount"::integer,
            a."counterpartySign"::boolean,
            a."formFields"::jsonb,
            a."fieldCount"::integer,
            a."formTemplateFieldCount"::integer,
            a."levelBusinessConditions"::jsonb,
            a."subsetApprovals"::jsonb,
            a."createdAt"::timestamptz,
            a."updatedAt"::timestamptz,
            a."isActive"::boolean
        FROM reports."contractFormAiView" a
        %s
        ORDER BY a."submissionId", a."levelOrder", a."approvalId"
        LIMIT %s OFFSET %s
$q$,
        v_filter_a2,
        v_filter_a,
        p_page_size,
        v_offset
    );

    RETURN QUERY EXECUTE v_sql;
END;
$function$
;

-- Seed hourly tenant capacity reconcile job (S3 Submissions usage + seats).
-- Actual schedule is EventBridge rate(1 hour) on client API Lambda; this row is UI metadata.

INSERT INTO admin."cronJobs"
(
    "jobName",
    description,
    "scheduleFrequency",
    "scheduleUnit",
    "isActive"
)
SELECT
    'tenant-capacity-reconcile',
    'Reconcile user seats and S3 Submissions storage usage into tenant capacity caches.',
    'hours'::admin.schedule_frequency,
    1,
    TRUE
WHERE NOT EXISTS (
    SELECT 1
    FROM admin."cronJobs" c
    WHERE c."jobName" = 'tenant-capacity-reconcile'
);

-- DROP FUNCTION forms.get_rfp_submission_activity_history(uuid);

CREATE OR REPLACE FUNCTION forms.get_rfp_submission_activity_history(p_submission_id uuid)
 RETURNS TABLE(submissionid uuid, status character varying, "userName" character varying, "userEmail" character varying, activity_on timestamp with time zone, "Department" character varying, "Role" character varying, comments text, "SortOrder" integer)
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
            NULL::text AS comments,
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
            comments,
            2 AS "SortOrder"
        FROM workflow.get_rfp_submission_approval_history(p_submission_id)
        WHERE status IS NOT NULL
        AND "isProposalEvaluation" IS FALSE

        UNION ALL

        -- Submission History
        SELECT
            "sourceId" AS submissionid,
            status,
            case 
            when status in ('published','vendor initiated','vendor proposals submitted')
            then 'System / Requestor' else "userName" end as "userName",
            case 
            when status in ('published','vendor initiated','vendor proposals submitted')
            then 'System / Requestor' else "userEmail" end as "userEmail",
            "updatedAt" AS activity_on,
            case 
            when status in ('published','vendor initiated','vendor proposals submitted')
            then ' ' else "Department" end "Department",
            "Role",
            NULL::text AS comments,
            3 AS "SortOrder"
        FROM (
            SELECT
                a.*,
                ROW_NUMBER() OVER (
                    PARTITION BY "sourceId", status
                    ORDER BY "updatedAt" DESC
                ) AS rn
            FROM forms.get_rfp_submission_audit_history(p_submission_id) a
            WHERE status NOT IN (
                'initiated',
                'awarded',
                'rejected',
                'cancelled',
                'under evaluation'
            )
        ) a
        WHERE rn = 1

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
            comments,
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
            NULL::text AS comments,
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

drop view if exists reports."contractFormAiView";

-- reports."contractFormAiView" source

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
          WHERE fa_1."sourceType" = 'form_submission'::forms.file_attachment_source_type AND fa_1."isActive" IS TRUE AND (fa_1.kind = ANY (ARRAY['document'::forms.file_attachment_kind, 'field'::forms.file_attachment_kind]))
          GROUP BY fa_1."sourceId"
        ), submission_level_stats AS (
         SELECT sa_1."submissionId",
            count(*)::integer AS "approvalLevelCount",
            array_remove(array_agg(DISTINCT r_1.name ORDER BY r_1.name) FILTER (WHERE r_1.name IS NOT NULL), NULL::character varying) AS "approvalRoles",
            array_remove(array_agg(DISTINCT r_1.name ORDER BY r_1.name) FILTER (WHERE sa_1."isFinalApprover" IS TRUE AND r_1.name IS NOT NULL), NULL::character varying) AS "finalApproverRoles"
           FROM workflow."submissionApprovals" sa_1
             LEFT JOIN "userAccess".roles r_1 ON r_1.id = sa_1."roleId"
          WHERE sa_1."submissionId" IS NOT NULL AND COALESCE(sa_1."isProposalEvaluation", false) IS FALSE AND COALESCE(sa_1."isActive", true) IS TRUE
          GROUP BY sa_1."submissionId"
        ), linked_contracts AS (
         SELECT lcd."contractDetailId",
            COALESCE(jsonb_agg(jsonb_build_object('linkedContractId', lcd.id, 'contractName', lcd."contractName", 'contractCode', lcd."contractCode", 'submissionRefId', lcd."submissionRefId", 'formSubmissionCode', lcd."formSubmissionCode", 'vendorId', lcd."vendorId", 'status', lcd.status, 'budgetValue', lcd."budgetValue", 'budgetCurrency', lcd."budgetCurrency", 'contractStartDate', lcd."contractStartDate", 'contractEndDate', lcd."contractEndDate") ORDER BY lcd."contractCode"), '[]'::jsonb) AS "linkedContracts",
            count(*)::integer AS "linkedContractCount"
           FROM contracts."linkedContractDetails" lcd
          WHERE lcd."isActive" IS TRUE
          GROUP BY lcd."contractDetailId"
        ), contract_docs AS (
         SELECT d_1."contractId",
            count(*)::integer AS "aiDocumentCount",
            bool_or(d_1.status::text = ANY (ARRAY['ready'::text, 'chunk_ready'::text])) AS "hasAiDocumentsReady",
            COALESCE(jsonb_agg(jsonb_build_object('documentId', d_1.id, 'status', d_1.status, 'totalPages', d_1."totalPages", 'totalChunks', d_1."totalChunks", 'summary', d_1.summary) ORDER BY d_1."createdAt"), '[]'::jsonb) AS "aiDocuments"
           FROM ai.documents d_1
          WHERE d_1."isActive" IS TRUE AND COALESCE(d_1."isDeleted", false) IS FALSE AND d_1."contractId" IS NOT NULL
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
          WHERE t."isActive" IS TRUE AND t."triggerType"::text = 'contract_renewal'::text AND t.action::text = 'show_renewal_button'::text AND t."entityType"::text = 'contract'::text AND t."offsetDirection" = 'before'::admin.trigger_offset_direction
          ORDER BY t."updatedAt" DESC
         LIMIT 1
        )
 SELECT fs.id AS "submissionId",
    fs."formSubmissionsCode",
    fs.status AS "formSubmissionStatus",
    COALESCE(cd."contractName", fs."contractName", ft.title) AS title,
    ft.title AS "templateTitle",
    ft."formCode" AS "templateCode",
    ft.version AS "templateVersion",
    fty.code AS "formTypeCode",
    fty.name AS "formTypeName",
    fs."createdSource",
    COALESCE(cd."requestorName", fs."requestorName", TRIM(BOTH FROM concat(COALESCE(up."firstName", ''::character varying), ' ', COALESCE(up."lastName", ''::character varying)))::character varying) AS "requestorName",
    COALESCE(cd."requestorEmail", fs."requestorEmail", up.email) AS "requestorEmail",
    COALESCE(cd_org."organisationName", org."organisationName") AS "vendorName",
    COALESCE(cd_org."organisationCode", org."organisationCode") AS "vendorCode",
    cd_dept.id AS "FormSubmissionDepartmentId",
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
            ELSE CURRENT_DATE >= (COALESCE(cd."contractEndDate", fs."contractEndDate") - rt."offsetDays") AND CURRENT_DATE <= COALESCE(cd."contractEndDate", fs."contractEndDate")
        END AS "canRenew",
    "right"(COALESCE(fs."formSubmissionsCode", cd."formSubmissionCode", ''::character varying)::text, 4) AS "formSubmissionCodeEndsWith",
    "right"(COALESCE(cd."contractCode", cd."contractCode", ''::character varying)::text, 4) AS "contractCodeEndsWith",
        CASE
            WHEN fs.status::text = 'draft'::text THEN 'myRequest'::character varying
            WHEN fs.status::text = ANY (ARRAY['pending approval'::character varying::text, 'refer back'::character varying::text]) THEN 'pendingApproval'::character varying
            WHEN (EXISTS ( SELECT 1
               FROM workflow."submissionApprovals" x
              WHERE x."submissionId" = fs.id AND x."approvalStatus"::text = 'esign-initiated'::text)) THEN 'esignInitiated'::character varying
            WHEN fs.status::text = ANY (ARRAY['approved'::character varying::text, 'completed'::character varying::text, 'executed'::character varying::text]) THEN 'approvedRequest'::character varying
            WHEN cd.id IS NOT NULL THEN 'contractRepository'::character varying
            ELSE fs.status
        END AS "tabType",
    ws.id AS "workflowSetupId",
    ws.name AS "workflowSetupName",
    ws."versionNumber" AS "workflowSetupVersion",
    ws.status AS "workflowSetupStatus",
    ws.description AS "workflowSetupDescription",
    wl.id AS "workflowLevelId",
    sa."levelOrder",
    wl."levelOrder" AS "setupLevelOrder",
    wl."approverType",
    wl."conditionMatch",
    wl."businessLogicEnabled",
    wl."delegationApproval" AS "levelDelegationApproval",
        CASE
            WHEN sa."delegateUserId" IS NOT NULL THEN sa."delegateUserId"
            WHEN sa."delegateUserRootId" IS NOT NULL THEN sa."delegateUserRootId"
            ELSE NULL::uuid
        END AS "delegationApproverId",
    upd.email AS "delegationApproverEmail",
    sa.id AS "approvalId",
    sa."approvalStatus" AS status,
    r.name AS "roleName",
    sa."roleId",
    d.id AS "SubmissionApprovalDepartmentId",
    d.name AS "SubmissionApprovalDepartmentName",
    d.code AS "SubmissionApprovalDepartmentCode",
    sa."userId" AS "approverUserId",
    TRIM(BOTH FROM concat(COALESCE(ap."firstName", ''::character varying), ' ', COALESCE(ap."lastName", ''::character varying))) AS "approverUserName",
    ap.email AS "approverUserEmail",
    sa."isFinalApprover",
    sa."groupApprovalResolution",
    sa."actionAt",
    sa.comments AS "approvalComments",
    sa."isCompleteStep",
    COALESCE(sa."esignEnabled", wlo."esignEnabled", false) AS esign,
    COALESCE(sa."witnessEsignEnabled", wlo."witnessEsignRequired", false) AS "witnessSign",
    sa."delegateUserId" IS NOT NULL OR sa."delegateUserRootId" IS NOT NULL AS "isDelegated",
    COALESCE(wl."delegationApproval", false) AS "hasDelegation",
    COALESCE(sa."slaEnabled", wlo."slaEnabled", false) AS "slaEnabled",
    COALESCE(sa."slaEnabled", false) AND sa."approvalStatus"::text = 'pending'::text AND sa."slaExceedsAt" IS NOT NULL AND sa."slaExceedsAt" < now() AS "slaBreached",
    COALESCE(sa."slaAutoApproveEnabled", wlo."slaAutoApprove", false) AS "slaAutoApprove",
    sa."slaDuration",
    sa."slaUnit",
    sa."slaExceedsAt",
    COALESCE(sa."approveQuestionairePopup", wlo."approveQuestionnairePopup", false) OR sa."approveQuestionnaireFormTemplateId" IS NOT NULL AS "hasApproveQuestionnaire",
    COALESCE(sa."rejectQuestionnairePopup", wlo."rejectQuestionnairePopup", false) OR sa."rejectQuestionnaireFormTemplateId" IS NOT NULL AS "hasRejectQuestionnaire",
    COALESCE(sa."referbackReinitiateFlow", wlo."referbackReinitiateFlow") AS "referbackReinitiateFlow",
    COALESCE(sls."approvalRoles", ARRAY[]::character varying[]) AS "approvalRoleContains",
    COALESCE(sls."finalApproverRoles", ARRAY[]::character varying[]) AS "finalApproverRoleContains",
        CASE
            WHEN sa."approvalStatus"::text = 'pending'::text AND r.name IS NOT NULL THEN ARRAY[r.name::character varying]
            ELSE ARRAY[]::character varying[]
        END AS "currentRoleContains",
    COALESCE(sls."approvalLevelCount", 0) AS "approvalLevelCountMin",
    COALESCE(sls."approvalLevelCount", 0) AS "approvalLevelCountMax",
        CASE
            WHEN sa."delegateUserId" IS NOT NULL THEN 'delegated_approver'::text
            WHEN sa."approvalStatus"::text = 'pending'::text THEN 'pending_approver'::text
            WHEN sa."approvalStatus"::text = ANY (ARRAY['approved'::character varying::text, 'rejected'::character varying::text, 'referback'::character varying::text]) THEN 'acted_approver'::text
            ELSE 'requestor_and_workflow'::text
        END AS involvement,
    sas."approvalStatus" AS "subsetApprovalStatus",
    ups.email AS "subsetApproverEmail",
    cd.id AS "contractId",
    cd."contractCode",
    cd."contractName",
    cd.status::text AS "contractRepositoryStatus",
    cd."createdAt" AS "contractCreatedAt",
    cd."updatedAt" AS "contractUpdatedAt",
    cd.id IS NOT NULL AS "inContractRepository",
    parent_cd.id AS "parentContractId",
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
    COALESCE(sig."hasSignatureRun", false) AS "hasSignatureRun",
    sig."signatureOverallStatus",
    sig."signatureProvider",
    sig."signatureEnvelopeId",
    fs."msaAttachmentId" IS NOT NULL OR fs."msaGeneratedAttachmentId" IS NOT NULL OR COALESCE(fs."msaDocumentGenerated", false) AS msa,
        CASE
            WHEN fs."msaAttachmentId" IS NOT NULL THEN 'msa_uploaded'::text
            WHEN fs."msaGeneratedAttachmentId" IS NOT NULL THEN 'msa_generated'::text
            ELSE ''::text
        END AS "msaType",
    COALESCE(sd."hasSupportingDocuments", false) AS "hasSupportingDocuments",
    COALESCE(sd."supportingDocumentCount", 0) AS "supportingDocumentCount",
    COALESCE(fs."counterPartySignRequired", false) OR fs."counterpartySignInitiatedAt" IS NOT NULL OR fs."counterpartySignCompletedAt" IS NOT NULL OR NULLIF(fs."counterpartySignStatus"::text, ''::text) IS NOT NULL AS "counterpartySign",
    COALESCE(fa."formFields", '[]'::jsonb) AS "formFields",
    fa."fieldCount",
    ( SELECT count(*)::integer AS count
           FROM forms."formFields" tff
          WHERE tff."formTemplateId" = fs."formTemplateId" AND tff."isActive" IS TRUE) AS "formTemplateFieldCount",
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('conditionId', wbc.id, 'fieldId', wbc."formTemplateFieldId", 'operatorType', wbc."operatorType", 'fieldValueText', wbc."fieldValueText", 'fieldValueFrom', wbc."fieldValueFrom", 'fieldValueTo', wbc."fieldValueTo") ORDER BY wbc.id) AS jsonb_agg
           FROM workflow."workflowBusinessConditions" wbc
          WHERE wbc."workflowLevelId" = wl.id AND wbc."isActive" IS TRUE), '[]'::jsonb) AS "levelBusinessConditions",
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('subsetId', sas_1.id, 'userId', sas_1."userId", 'userName', TRIM(BOTH FROM concat(COALESCE(sup."firstName", ''::character varying), ' ', COALESCE(sup."lastName", ''::character varying))), 'userEmail', sup.email, 'approvalStatus', sas_1."approvalStatus", 'actionAt', sas_1."actionAt", 'comments', sas_1.comments) ORDER BY sas_1."actionAt", sas_1.id) AS jsonb_agg
           FROM workflow."submissionApprovalsSubset" sas_1
             LEFT JOIN "userAccess"."userProfiles" sup ON sup.id = sas_1."userId"
          WHERE sas_1."submissionId" = fs.id AND sas_1."workflowLevelId" = wl.id AND COALESCE(sas_1."isActive", true) IS TRUE), '[]'::jsonb) AS "subsetApprovals",
    fs."createdAt",
    fs."updatedAt",
    fs."isActive"
   FROM forms."formSubmissions" fs
     JOIN forms."formTemplates" ft ON ft.id = fs."formTemplateId"
     JOIN forms."formTypes" fty ON fty.id = ft."formTypeId"
     LEFT JOIN workflow."submissionApprovals" sa ON sa."submissionId" = fs.id AND COALESCE(sa."isProposalEvaluation", false) IS FALSE AND COALESCE(sa."isActive", true) IS TRUE
     LEFT JOIN workflow."submissionApprovalsSubset" sas ON sas."submissionId" = sa."submissionId" AND sas."workflowLevelId" = sa."workflowLevelId" AND COALESCE(sas."isActive", true) IS TRUE AND COALESCE(sas."isProposalEvaluation", false) IS FALSE
     LEFT JOIN workflow."workflowLevels" wl ON wl.id = sa."workflowLevelId"
     LEFT JOIN workflow."workflowSetups" ws ON ws.id = wl."workflowSetupId"
     LEFT JOIN workflow."workflowLevelOptions" wlo ON wlo."workflowLevelId" = wl.id
     LEFT JOIN "userAccess".roles r ON r.id = sa."roleId"
     LEFT JOIN "userAccess"."userProfiles" up ON up.id = fs."createdBy"
     LEFT JOIN "userAccess"."userProfiles" ap ON ap.id = sa."userId"
     LEFT JOIN "userAccess"."userProfiles" upd ON upd.id = COALESCE(sa."delegateUserId", sa."delegateUserRootId")
     LEFT JOIN "userAccess"."userProfiles" ups ON ups.id = sas."userId"
     LEFT JOIN master.organisations org ON org.id = fs."vendorId"
     LEFT JOIN "userAccess".departments d ON d.id = sa."departmentId"
     LEFT JOIN contracts."contractDetails" cd ON cd."submissionRefId" = fs.id AND COALESCE(cd."isActive", true) IS TRUE
     LEFT JOIN contracts."contractDetails" parent_cd ON parent_cd.id = COALESCE(cd."parentContractId", fs."parentContractId")
     LEFT JOIN master.organisations cd_org ON cd_org.id = cd."vendorId"
     LEFT JOIN "userAccess".departments cd_dept ON cd_dept.id = cd."departmentId"
     LEFT JOIN linked_contracts lc ON lc."contractDetailId" = cd.id
     LEFT JOIN contract_docs cdoc ON cdoc."contractId" = cd.id
     LEFT JOIN signature_agg sig ON sig."submissionId" = fs.id
     LEFT JOIN field_agg fa ON fa."submissionId" = fs.id
     LEFT JOIN supporting_docs sd ON sd."submissionId" = fs.id
     LEFT JOIN submission_level_stats sls ON sls."submissionId" = fs.id
     LEFT JOIN renewal_trigger rt ON true
  WHERE fs."isActive" IS TRUE
  ORDER BY (COALESCE(cd."contractCode", fs."formSubmissionsCode")), sa."levelOrder", sa.id;



DROP FUNCTION reports.get_contract_form_ai(jsonb, int4, int4);

CREATE OR REPLACE FUNCTION reports.get_contract_form_ai(p_filters jsonb DEFAULT '{}'::jsonb, p_page integer DEFAULT 1, p_page_size integer DEFAULT 10)
 RETURNS TABLE("totalRowCount" bigint, "submissionId" uuid, "formSubmissionsCode" text, "formSubmissionStatus" text, title text, "templateTitle" text, "templateCode" text, "templateVersion" integer, "formTypeCode" text, "formTypeName" text, "createdSource" text, "requestorName" text, "requestorEmail" text, "vendorName" text, "vendorCode" text, "FormSubmissionDepartmentId" uuid, "FormSubmissionDepartmentName" text, "FormSubmissionDepartmentCode" text, "budgetValue" numeric, "budgetMin" numeric, "budgetMax" numeric, "budgetCurrency" text, "contractStartDate" date, "contractEndDate" date, "renewalWindowDays" integer, "renewalDaysLeft" integer, "canRenew" boolean, "formSubmissionCodeEndsWith" text, "contractCodeEndsWith" text, "tabType" text, "workflowSetupId" uuid, "workflowSetupName" text, "workflowSetupVersion" integer, "workflowSetupStatus" text, "workflowSetupDescription" text, "workflowLevelId" uuid, "levelOrder" integer, "setupLevelOrder" integer, "approverType" text, "conditionMatch" text, "businessLogicEnabled" boolean, "levelDelegationApproval" boolean, "delegationApproverId" uuid, "delegationApproverEmail" text, "approvalId" uuid, status text, "roleName" text, "roleId" uuid, "SubmissionApprovalDepartmentId" uuid, "SubmissionApprovalDepartmentName" text, "SubmissionApprovalDepartmentCode" text, "approverUserId" uuid, "approverUserName" text, "approverUserEmail" text, "isFinalApprover" boolean, "groupApprovalResolution" text, "actionAt" timestamp with time zone, "approvalComments" text, "isCompleteStep" boolean, esign boolean, "witnessSign" boolean, "isDelegated" boolean, "hasDelegation" boolean, "slaEnabled" boolean, "slaBreached" boolean, "slaAutoApprove" boolean, "slaDuration" integer, "slaUnit" text, "slaExceedsAt" timestamp with time zone, "hasApproveQuestionnaire" boolean, "hasRejectQuestionnaire" boolean, "referbackReinitiateFlow" text, "approvalRoleContains" text[], "finalApproverRoleContains" text[], "currentRoleContains" text[], "approvalLevelCountMin" integer, "approvalLevelCountMax" integer, involvement text, "subsetApprovalStatus" text, "subsetApproverEmail" text, "contractId" uuid, "contractCode" text, "contractName" text, "contractRepositoryStatus" text, "contractCreatedAt" timestamp with time zone, "contractUpdatedAt" timestamp with time zone, "inContractRepository" boolean, "parentContractId" uuid, "parentContractCode" text, "parentContractName" text, "parentContractStatus" text, "parentSubmissionId" uuid, "hasParentContract" boolean, "linkedContracts" jsonb, "linkedContractCount" integer, "hasLinkedContracts" boolean, "aiDocumentCount" integer, "hasAiDocumentsReady" boolean, "aiDocuments" jsonb, "hasSignatureRun" boolean, "signatureOverallStatus" text, "signatureProvider" text, "signatureEnvelopeId" text, msa boolean, "msaType" text, "hasSupportingDocuments" boolean, "supportingDocumentCount" integer, "counterpartySign" boolean, "formFields" jsonb, "fieldCount" integer, "formTemplateFieldCount" integer, "levelBusinessConditions" jsonb, "subsetApprovals" jsonb, "createdAt" timestamp with time zone, "updatedAt" timestamp with time zone, "isActive" boolean)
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
    v_filter_a2 text;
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
            'submissionId',
            'formSubmissionsCode',
            'formSubmissionStatus',
            'title',
            'templateTitle',
            'templateCode',
            'templateVersion',
            'formTypeCode',
            'formTypeName',
            'createdSource',
            'requestorName',
            'requestorEmail',
            'vendorName',
            'vendorCode',
            'FormSubmissionDepartmentId',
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
            'workflowSetupId',
            'workflowSetupName',
            'workflowSetupVersion',
            'workflowSetupStatus',
            'workflowLevelId',
            'levelOrder',
            'setupLevelOrder',
            'approverType',
            'conditionMatch',
            'businessLogicEnabled',
            'levelDelegationApproval',
            'delegationApproverId',
            'delegationApproverEmail',
            'approvalId',
            'status',
            'roleName',
            'roleId',
            'SubmissionApprovalDepartmentId',
            'SubmissionApprovalDepartmentName',
            'SubmissionApprovalDepartmentCode',
            'approverUserId',
            'approverUserName',
            'approverUserEmail',
            'isFinalApprover',
            'groupApprovalResolution',
            'isCompleteStep',
            'esign',
            'witnessSign',
            'isDelegated',
            'hasDelegation',
            'slaEnabled',
            'slaBreached',
            'slaAutoApprove',
            'slaDuration',
            'slaUnit',
            'hasApproveQuestionnaire',
            'hasRejectQuestionnaire',
            'referbackReinitiateFlow',
            'approvalLevelCountMin',
            'approvalLevelCountMax',
            'involvement',
            'subsetApprovalStatus',
            'subsetApproverEmail',
            'contractId',
            'contractCode',
            'contractName',
            'contractRepositoryStatus',
            'inContractRepository',
            'parentContractId',
            'parentContractCode',
            'parentContractName',
            'parentContractStatus',
            'parentSubmissionId',
            'hasParentContract',
            'linkedContractCount',
            'hasLinkedContracts',
            'aiDocumentCount',
            'hasAiDocumentsReady',
            'hasSignatureRun',
            'signatureOverallStatus',
            'signatureProvider',
            'signatureEnvelopeId',
            'msa',
            'msaType',
            'hasSupportingDocuments',
            'supportingDocumentCount',
            'counterpartySign',
			'formField',
            'fieldCount',
            'formTemplateFieldCount',
            'isActive'
        ) THEN
            RAISE EXCEPTION 'Invalid filter column: %', v_key;
        END IF;

        IF v_where <> '' THEN
            v_where := v_where || ' AND ';
        END IF;

        IF v_value = 'null'::jsonb THEN
            v_where := v_where || format('a.%I IS NULL', v_key);

        ELSIF v_key IN (
            'FormSubmissionDepartmentId',
            'SubmissionApprovalDepartmentId',
            'roleId'
        ) THEN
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

        ELSIF v_key IN (
            'contractCodeEndsWith',
            'formSubmissionCodeEndsWith'
        ) THEN
            v_where := v_where || format(
                'a.%I ILIKE %L',
                v_key,
                '%' || (v_value #>> '{}')
            );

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

    v_filter_a  := CASE WHEN v_where <> '' THEN ' WHERE ' || v_where ELSE '' END;
    v_filter_a2 := CASE WHEN v_where <> '' THEN ' WHERE ' || replace(v_where, 'a.', 'a2.') ELSE '' END;

    v_sql := format(
$q$
        SELECT
            (
                SELECT COUNT(DISTINCT a2."submissionId")::bigint
                FROM reports."contractFormAiView" a2
                %s
            ) AS "totalRowCount",

            a."submissionId",
            a."formSubmissionsCode"::text,
            a."formSubmissionStatus"::text,
            a.title::text,
            a."templateTitle"::text,
            a."templateCode"::text,
            a."templateVersion"::integer,
            a."formTypeCode"::text,
            a."formTypeName"::text,
            a."createdSource"::text,
            a."requestorName"::text,
            a."requestorEmail"::text,
            a."vendorName"::text,
            a."vendorCode"::text,
            a."FormSubmissionDepartmentId",
            a."FormSubmissionDepartmentName"::text,
            a."FormSubmissionDepartmentCode"::text,
            a."budgetValue"::numeric,
            a."budgetMin"::numeric,
            a."budgetMax"::numeric,
            a."budgetCurrency"::text,
            a."contractStartDate"::date,
            a."contractEndDate"::date,
            a."renewalWindowDays"::integer,
            a."renewalDaysLeft"::integer,
            a."canRenew"::boolean,
            a."formSubmissionCodeEndsWith"::text,
            a."contractCodeEndsWith"::text,
            a."tabType"::text,

            a."workflowSetupId",
            a."workflowSetupName"::text,
            a."workflowSetupVersion"::integer,
            a."workflowSetupStatus"::text,
            a."workflowSetupDescription"::text,

            a."workflowLevelId",
            a."levelOrder"::integer,
            a."setupLevelOrder"::integer,
            a."approverType"::text,
            a."conditionMatch"::text,
            a."businessLogicEnabled"::boolean,
            a."levelDelegationApproval"::boolean,
            a."delegationApproverId",
            a."delegationApproverEmail"::text,
            a."approvalId",
            a.status::text,
            a."roleName"::text,
            a."roleId",
            a."SubmissionApprovalDepartmentId",
            a."SubmissionApprovalDepartmentName"::text,
            a."SubmissionApprovalDepartmentCode"::text,
            a."approverUserId",
            a."approverUserName"::text,
            a."approverUserEmail"::text,
            a."isFinalApprover"::boolean,
            a."groupApprovalResolution"::text,
            a."actionAt"::timestamptz,
            a."approvalComments"::text,
            a."isCompleteStep"::boolean,
            a.esign::boolean,
            a."witnessSign"::boolean,
            a."isDelegated"::boolean,
            a."hasDelegation"::boolean,
            a."slaEnabled"::boolean,
            a."slaBreached"::boolean,
            a."slaAutoApprove"::boolean,
            a."slaDuration"::integer,
            a."slaUnit"::text,
            a."slaExceedsAt"::timestamptz,
            a."hasApproveQuestionnaire"::boolean,
            a."hasRejectQuestionnaire"::boolean,
            a."referbackReinitiateFlow"::text,
            a."approvalRoleContains"::text[],
            a."finalApproverRoleContains"::text[],
            a."currentRoleContains"::text[],
            a."approvalLevelCountMin"::integer,
            a."approvalLevelCountMax"::integer,
            a.involvement::text,
            a."subsetApprovalStatus"::text,
            a."subsetApproverEmail"::text,

            a."contractId",
            a."contractCode"::text,
            a."contractName"::text,
            a."contractRepositoryStatus"::text,
            a."contractCreatedAt"::timestamptz,
            a."contractUpdatedAt"::timestamptz,
            a."inContractRepository"::boolean,
            a."parentContractId",
            a."parentContractCode"::text,
            a."parentContractName"::text,
            a."parentContractStatus"::text,
            a."parentSubmissionId",
            a."hasParentContract"::boolean,
            a."linkedContracts"::jsonb,
            a."linkedContractCount"::integer,
            a."hasLinkedContracts"::boolean,
            a."aiDocumentCount"::integer,
            a."hasAiDocumentsReady"::boolean,
            a."aiDocuments"::jsonb,
            a."hasSignatureRun"::boolean,
            a."signatureOverallStatus"::text,
            a."signatureProvider"::text,
            a."signatureEnvelopeId"::text,

            a.msa::boolean,
            a."msaType"::text,
            a."hasSupportingDocuments"::boolean,
            a."supportingDocumentCount"::integer,
            a."counterpartySign"::boolean,
            a."formFields"::jsonb,
            a."fieldCount"::integer,
            a."formTemplateFieldCount"::integer,
            a."levelBusinessConditions"::jsonb,
            a."subsetApprovals"::jsonb,
            a."createdAt"::timestamptz,
            a."updatedAt"::timestamptz,
            a."isActive"::boolean
        FROM reports."contractFormAiView" a
        %s
        ORDER BY a."submissionId", a."levelOrder", a."approvalId"
        LIMIT %s OFFSET %s
$q$,
        v_filter_a2,
        v_filter_a,
        p_page_size,
        v_offset
    );

    RETURN QUERY EXECUTE v_sql;
END;
$function$
;



-- DROP FUNCTION forms.get_rfp_submission_activity_history(uuid);

CREATE OR REPLACE FUNCTION forms.get_rfp_submission_activity_history(p_submission_id uuid)
 RETURNS TABLE(submissionid uuid, status character varying, "userName" character varying, "userEmail" character varying, activity_on timestamp with time zone, "Department" character varying, "Role" character varying, comments text, "SortOrder" integer)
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
            NULL::text AS comments,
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
            comments,
            2 AS "SortOrder"
        FROM workflow.get_rfp_submission_approval_history(p_submission_id)
        WHERE status IS NOT NULL
        AND "isProposalEvaluation" IS FALSE

        UNION ALL

        -- Submission History
        SELECT
            "sourceId" AS submissionid,
            status,
            case 
            when status in ('published','vendor initiated','vendor proposals submitted')
            then 'System / Requestor' else "userName" end as "userName",
            case 
            when status in ('published','vendor initiated','vendor proposals submitted')
            then 'System / Requestor' else "userEmail" end as "userEmail",
            "updatedAt" AS activity_on,
            case 
            when status in ('published','vendor initiated','vendor proposals submitted')
            then ' ' else "Department" end "Department",
            "Role",
            NULL::text AS comments,
            3 AS "SortOrder"
        FROM (
            SELECT
                a.*,
                ROW_NUMBER() OVER (
                    PARTITION BY "sourceId", status
                    ORDER BY "updatedAt" DESC
                ) AS rn
            FROM forms.get_rfp_submission_audit_history(p_submission_id) a
            WHERE status NOT IN (
                'initiated',
                'awarded',
                'rejected',
                'cancelled',
                'under evaluation'
            )
        ) a
        WHERE rn = 1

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
            comments,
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
            NULL::text AS comments,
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

-- ==========================================================
-- RFP SLA notification templates
-- (rfp_auto_approved, rfp_escalated)
-- Mirrors contract auto_approved / escalated. Contract codes stay unchanged.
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
    'RFP Auto Approved',
    'rfp_auto_approved',
    'Sent when an RFP publish-approval level is automatically approved because the SLA expired.',
    '"{{rfp_name}}", "{{rfp_number}}", "{{submitted_date}}", "{{auto_approval_date}}", "{{action_link}}"',
    TRUE
),
(
    'RFP Escalated',
    'rfp_escalated',
    'Sent to the reporting manager when an RFP publish-approval level is escalated because the SLA expired.',
    '"{{rfp_name}}", "{{rfp_number}}", "{{approver_name}}", "{{submitted_date}}", "{{expiration_date}}", "{{action_link}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

UPDATE notifications."notificationTemplateTypes" ntt
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE m.code = 'rfp_management'
  AND ntt.code IN ('rfp_auto_approved', 'rfp_escalated');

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
        'rfp_auto_approved',
        'RFP Auto-Approved Default Template',
        'RFP Auto-Approved – {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear User,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">The approval period for RFP {{rfp_name}} ({{rfp_number}}) has expired, and no action was taken by the assigned approver within the configured timeline.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">As per the organization's approval policy, the RFP has been automatically approved by the system.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Submitted Date: {{submitted_date}}</span></div><div><span style="font-size: 14px;">Auto Approval Date: {{auto_approval_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can view the RFP using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'rfp_escalated',
        'RFP Escalation Default Template',
        'RFP Approval Escalated – {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear Manager,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">The approval period for RFP {{rfp_name}} ({{rfp_number}}) has expired, and the assigned approver did not take any action within the configured timeframe.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">As per the organization's escalation policy, this RFP has now been escalated to you for review.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Original Approver: {{approver_name}}</span></div><div><span style="font-size: 14px;">Submitted Date: {{submitted_date}}</span></div><div><span style="font-size: 14px;">Expiration Date: {{expiration_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please review the RFP using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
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

-- Slim proposalFormAiView / get_proposal_form_ai: drop columns that already exist on rfpFormAiView.

DROP FUNCTION IF EXISTS reports.get_proposal_form_ai(jsonb, int4, int4);
DROP VIEW IF EXISTS reports."proposalFormAiView";

CREATE OR REPLACE VIEW reports."proposalFormAiView"
AS WITH pricing_raw AS (
         SELECT DISTINCT ON (psr."proposalSubmissionId")
            psr."proposalSubmissionId",
            psr."valueText" AS "pricingValueText"
           FROM forms."proposalSubmissionResponses" psr
             JOIN forms."formFields" ff ON ff.id = psr."fieldId" AND ff.type = 'pricingCriteria'::text
          ORDER BY psr."proposalSubmissionId", ff."sortOrder", psr.id
        ), eval_scores_agg AS (
         SELECT pea.id AS "proposalEvaluationApprovalId",
            COALESCE(jsonb_agg(jsonb_build_object('criteriaName', ec."criteriaName", 'weight', pes.weight, 'score', pes.score, 'maximumScore', pes."maximumScore", 'comments', pes.comments) ORDER BY ec."criteriaName") FILTER (WHERE pes.id IS NOT NULL), '[]'::jsonb) AS "evaluationScores",
            ROUND(COALESCE(sum((pes.score * COALESCE(pes.weight, 0::numeric)) / 100.0), 0::numeric), 1) AS score
           FROM forms."proposalEvaluationApproval" pea
             LEFT JOIN forms."proposalEvaluationScores" pes ON pes."proposalEvaluationApprovalId" = pea.id AND COALESCE(pes."isActive", true)
             LEFT JOIN forms."rfpEvaluationCriteria" ec ON ec.id = pes."evaluationCriteriaId"
          WHERE COALESCE(pea."isActive", true)
          GROUP BY pea.id
        ), proposal_docs AS (
         SELECT pd."proposalSubmissionId",
            count(*)::integer AS "proposalDocumentCount",
            true AS "hasProposalDocuments"
           FROM forms."proposalDocuments" pd
          WHERE COALESCE(pd."isActive", true)
          GROUP BY pd."proposalSubmissionId"
        ), clar_agg AS (
         SELECT pc."proposalSubmissionId",
            count(*)::integer AS "clarificationCount",
            count(*) FILTER (WHERE pc.status = 'open'::text)::integer AS "openClarificationCount",
            count(*) FILTER (WHERE pc.status = ANY (ARRAY['vendor responded'::text, 'closed'::text]) OR pc."vendorResponse" IS NOT NULL)::integer AS "answeredClarificationCount",
            COALESCE(jsonb_agg(jsonb_build_object(
                'subject', pc.subject,
                'question', pc.question,
                'vendorResponse', pc."vendorResponse",
                'status', pc.status,
                'requestedBy', TRIM(BOTH FROM concat(COALESCE(req."firstName", ''::character varying), ' ', COALESCE(req."lastName", ''::character varying))),
                'requestedByEmail', req.email,
                'category', dc.name,
                'categoryCode', dc.code,
                'requestedAt', pc."requestedAt",
                'respondedAt', pc."respondedAt"
            ) ORDER BY pc."requestedAt", pc.id), '[]'::jsonb) AS clarifications
           FROM forms."proposalClarifications" pc
             LEFT JOIN "userAccess"."userProfiles" req ON req.id = pc."requestedBy"
             LEFT JOIN forms."documentCategories" dc ON dc.id = pc."categoryId"
          GROUP BY pc."proposalSubmissionId"
        ), proposal_level_stats AS (
         SELECT pea."proposalSubmissionId",
            count(*)::integer AS "evaluationApprovalCount"
           FROM forms."proposalEvaluationApproval" pea
          WHERE COALESCE(pea."isActive", true)
          GROUP BY pea."proposalSubmissionId"
        )
 SELECT ps.id AS "proposalSubmissionId",
    ps."proposalCode",
    ps.status::text AS "proposalStatus",
    ps."withdrawDate",
    ps."declinedDate",
    ps."withdrawReason",
    ps."proposalAmount",
    ps.currency,
    ps."showPricingCriteria",
    ps."vendorRepresentativeName",
    ps."vendorRepresentativeEmail",
    ps."vendorId",
    org."organisationName" AS "vendorName",
    org."organisationCode" AS "vendorCode",
    rf.id AS "rfpSubmissionId",
    rf."rfpNumber",
    rf."rfpName",
    rf."vendorInvitationSent"::text AS "vendorInvitationSent",
    rf."proposalEvaluationStarted"::text AS "proposalEvaluationStarted",
    inv.status::text AS "invitationStatus",
    inv."invitationAt",
    inv."viewedAt",
    inv."respondedAt",
    inv."declinedAt",
    inv."declineReason",
    inv."clarificationEndDate",
    CASE
        WHEN COALESCE(ps."showPricingCriteria", true) IS NOT TRUE THEN '{}'::jsonb
        WHEN pr."pricingValueText" IS NULL OR btrim(pr."pricingValueText") = '' THEN jsonb_build_object('rows', '[]'::jsonb, 'grandTotal', 0)
        WHEN left(btrim(pr."pricingValueText"), 1) = '{' THEN
            jsonb_build_object(
                'rows', COALESCE((pr."pricingValueText")::jsonb -> 'rows', '[]'::jsonb),
                'grandTotal', COALESCE((
                    SELECT sum(
                        COALESCE(NULLIF(elem->>'quantity', ''), '0')::numeric
                        * COALESCE(NULLIF(elem->>'unitPrice', ''), '0')::numeric
                    )
                    FROM jsonb_array_elements(COALESCE((pr."pricingValueText")::jsonb -> 'rows', '[]'::jsonb)) elem
                ), 0::numeric)
            )
        ELSE jsonb_build_object('rows', '[]'::jsonb, 'grandTotal', 0)
    END AS "pricingCriteria",
    pea.status::text AS "evaluationStatus",
    pea.recommendation::text AS recommendation,
    pea."evaluationDate",
    pea."submittedAt" AS "evaluationSubmittedAt",
    pea."completedAt" AS "evaluationCompletedAt",
    COALESCE(pea."evaluatorID", sa."delegateUserId", sa."userId") AS "currentApproverId",
    TRIM(BOTH FROM concat(COALESCE(cur_ap."firstName", ''::character varying), ' ', COALESCE(cur_ap."lastName", ''::character varying))) AS "proposalEvaluationApproverName",
    cur_ap.email AS "proposalEvaluationApproverEmail",
    ev_dept."departmentId" AS "evaluatorDepartmentId",
    ev_dept.name AS "evaluatorDepartmentName",
    ev_dept.code AS "evaluatorDepartmentCode",
    sa."approvalStatus"::text AS "approvalStatus",
    COALESCE(sa."isProposalEvaluation", false) AS "isProposalEvaluation",
    r.name AS "roleName",
    sa."levelOrder",
    wl."levelOrder" AS "setupLevelOrder",
    COALESCE(sa."isFinalApprover", false) AS "isFinalApprover",
    COALESCE(wl."delegationApproval", false) AS "hasDelegation",
    (sa."delegateUserId" IS NOT NULL OR sa."delegateUserRootId" IS NOT NULL) AS "isDelegated",
    TRIM(BOTH FROM concat(COALESCE(upd."firstName", ''::character varying), ' ', COALESCE(upd."lastName", ''::character varying))) AS "delegateUserName",
    upd.email AS "delegateUserEmail",
    (pea."evaluatorID" IS NOT NULL AND sa."approvalStatus"::text = 'pending'::text) AS "isCurrentApprover",
    COALESCE(esa."evaluationScores", '[]'::jsonb) AS "evaluationScores",
    COALESCE(esa.score, 0::numeric) AS score,
    COALESCE(pls."evaluationApprovalCount", 0) AS "evaluationApprovalCount",
    COALESCE(aw."rfpSubmissionId" IS NOT NULL, false) AS "isAwarded",
    aw."awardedDate",
    cs.id AS "contractSubmissionId",
    cs."formSubmissionsCode" AS "contractCode",
    "right"(COALESCE(ps."proposalCode", ''::character varying)::text, 4) AS "proposalCodeEndsWith",
    COALESCE(pdoc."proposalDocumentCount", 0) AS "proposalDocumentCount",
    COALESCE(pdoc."hasProposalDocuments", false) AS "hasProposalDocuments",
    COALESCE(cc."clarificationCount", 0) AS "clarificationCount",
    COALESCE(cc."openClarificationCount", 0) AS "openClarificationCount",
    COALESCE(cc."answeredClarificationCount", 0) AS "answeredClarificationCount",
    COALESCE(cc.clarifications, '[]'::jsonb) AS clarifications
   FROM forms."proposalSubmissions" ps
     LEFT JOIN forms."rfpSubmissions" rf ON rf.id = ps."rfpSubmissionId"
     LEFT JOIN master.organisations org ON org.id = ps."vendorId"
     LEFT JOIN forms."rfpVendorInvitations" inv
       ON inv."rfpSubmissionId" = ps."rfpSubmissionId"
      AND inv."vendorId" = ps."vendorId"
      AND COALESCE(inv."isActive", true)
     LEFT JOIN forms."formSubmissions" cs ON cs."rfpSubmissionId" = rf.id
     LEFT JOIN forms."proposalEvaluationApproval" pea ON pea."proposalSubmissionId" = ps.id AND COALESCE(pea."isActive", true)
     LEFT JOIN workflow."submissionApprovals" sa ON sa.id = pea."submissionApprovalId" AND COALESCE(sa."isProposalEvaluation", false) IS TRUE AND COALESCE(sa."isActive", true)
     LEFT JOIN workflow."workflowLevels" wl ON wl.id = sa."workflowLevelId"
     LEFT JOIN "userAccess".roles r ON r.id = sa."roleId"
     LEFT JOIN "userAccess"."userProfiles" upd ON upd.id = COALESCE(sa."delegateUserId", sa."delegateUserRootId")
     LEFT JOIN "userAccess"."userProfiles" cur_ap ON cur_ap.id = COALESCE(pea."evaluatorID", sa."delegateUserId", sa."userId")
     LEFT JOIN LATERAL (
         SELECT d.id AS "departmentId",
            d.name,
            d.code
           FROM "userAccess"."userMappings" um
             JOIN "userAccess".departments d ON d.id = um."departmentId"
          WHERE um."userId" = pea."evaluatorID"
            AND COALESCE(um."isActive", true)
            AND (um."effectiveTo" IS NULL OR um."effectiveTo" >= CURRENT_DATE)
          ORDER BY um."effectiveFrom" DESC NULLS LAST
          LIMIT 1
     ) ev_dept ON true
     LEFT JOIN eval_scores_agg esa ON esa."proposalEvaluationApprovalId" = pea.id
     LEFT JOIN pricing_raw pr ON pr."proposalSubmissionId" = ps.id
     LEFT JOIN proposal_docs pdoc ON pdoc."proposalSubmissionId" = ps.id
     LEFT JOIN clar_agg cc ON cc."proposalSubmissionId" = ps.id
     LEFT JOIN proposal_level_stats pls ON pls."proposalSubmissionId" = ps.id
     LEFT JOIN forms."rfpAwards" aw ON aw."proposalSubmissionId" = ps.id
  WHERE COALESCE(ps."isActive", true) IS TRUE
    AND ps.status::text <> 'open';

-- Paginate get_proposal_form_ai on distinct proposalSubmissionId (one row per proposal).

DROP FUNCTION IF EXISTS reports.get_proposal_form_ai(jsonb, int4, int4);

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
    COALESCE(vc."clarificationAnsweredCount", 0) AS "clarificationAnsweredCount"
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
  WHERE COALESCE(rfp."isActive", true) IS TRUE
  ORDER BY rfp."rfpNumber", sa."levelOrder", sa.id, slot."isAdminForceRow", slot."subsetApprovalId";

-- DROP FUNCTION reports.get_rfp_form_ai(jsonb, int4, int4);

CREATE OR REPLACE FUNCTION reports.get_rfp_form_ai(p_filters jsonb DEFAULT '{}'::jsonb, p_page integer DEFAULT 1, p_page_size integer DEFAULT 10)
 RETURNS TABLE("totalRowCount" bigint, "rfpSubmissionId" uuid, "rfpNumber" text, title text, "rfpStatus" text, "rfpCategory" text, "rfpType" text, priority text, "requestorName" text, "requestorEmail" text, "RfpDepartmentName" text, "budgetType" text, "budgetValue" numeric, "budgetMin" numeric, "budgetMax" numeric, "budgetCurrency" text, "taxIncluded" boolean, "submissionStartDate" date, "submissionDeadline" date, "evaluationStartDate" date, "rfpNumberEndsWith" text, "tabType" text, "workflowSetupName" text, "workflowSetupStatus" text, "setupLevelOrder" integer, "approverType" text, "conditionMatch" text, "levelDelegationApproval" boolean, "delegationApproverId" uuid, "delegationApproverEmail" text, "delegationApproverName" text, "workflowLevelStatus" text, "roleName" text, "SubmissionApprovalDepartmentName" text, "approverUserName" text, "approverUserEmail" text, "isFinalApprover" boolean, "groupApprovalResolution" text, "actionAt" timestamp with time zone, "approvalComments" text, "isCompleteStep" boolean, esign boolean, "witnessSign" boolean, "isDelegated" boolean, "finalApproverRoleContains" text, "currentRoleContains" text, "approvalLevelCountMin" integer, "approvalLevelCountMax" integer, involvement text, "subsetApprovalStatus" text, "subsetApproverEmail" text, "subsetApproverName" text, "workflowApproverEmail" text, "workflowApproverName" text, "levelForceCompletedByAdmin" boolean, "levelActionSource" text, "vendorInvitations" jsonb, "proposalCount" integer, "submittedProposalCount" integer, proposals jsonb, "clarificationQuestionsCount" integer, "clarificationAnsweredCount" integer, "vendorInvitationSent" text, "proposalEvaluationStarted" text, "cancellationComments" text, "createdAt" timestamp with time zone, "updatedAt" timestamp with time zone, "isActive" boolean)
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

        ELSIF v_key IN (
            'requestorName',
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
            f."clarificationAnsweredCount"::integer,
            f."vendorInvitationSent"::text,
            f."proposalEvaluationStarted"::text,
            f."cancellationComments"::text,
            f."createdAt"::timestamptz,
            f."updatedAt"::timestamptz,
            f."isActive"::boolean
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
$function$
;