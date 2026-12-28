-- Proposal Ask AI: clarification count min/max filters (DB only).
-- V38 (2026-10-28)
-- reports."proposalFormAiView" already exposes clarificationCount,
-- openClarificationCount, and answeredClarificationCount (V24).
-- This migration adds inclusive Min/Max filter keys on the current
-- reports.get_proposal_form_ai(text, jsonb, int, int, text[], text)
-- overload that matches the live view. Matching proposalAmountMin/Max.
-- Exact clarificationCount / openClarificationCount / answeredClarificationCount
-- filters stay as they were.
-- The old (jsonb, int, int) overload is dropped; it still referenced
-- evaluationDate, which the view no longer has.


-- reports."proposalFormAiView" source
-- Drop proposal overloads first so the view can be replaced cleanly.

DROP FUNCTION IF EXISTS reports.get_proposal_form_ai(jsonb, integer, integer);
DROP FUNCTION IF EXISTS reports.get_proposal_form_ai(text, jsonb, integer, integer, text[], text);
DROP VIEW IF EXISTS reports."proposalFormAiView";

CREATE OR REPLACE VIEW reports."proposalFormAiView"
AS WITH pricing_raw AS (
         SELECT DISTINCT ON (psr."proposalSubmissionId") psr."proposalSubmissionId",
            psr."valueText" AS "pricingValueText"
           FROM forms."proposalSubmissionResponses" psr
             JOIN forms."formFields" ff ON ff.id = psr."fieldId" AND ff.type = 'pricingCriteria'::text
          ORDER BY psr."proposalSubmissionId", ff."sortOrder", psr.id
        ), eval_scores_agg AS (
         SELECT pea_1.id AS "proposalEvaluationApprovalId",
            COALESCE(jsonb_agg(jsonb_build_object('criteriaName', ec."criteriaName", 'weight', pes.weight, 'score', pes.score, 'maximumScore', pes."maximumScore", 'comments', pes.comments) ORDER BY ec."criteriaName") FILTER (WHERE pes.id IS NOT NULL), '[]'::jsonb) AS "evaluationScores",
            round(COALESCE(sum(pes.score * COALESCE(pes.weight, 0::numeric) / 100.0), 0::numeric), 1) AS score
           FROM forms."proposalEvaluationApproval" pea_1
             LEFT JOIN forms."proposalEvaluationScores" pes ON pes."proposalEvaluationApprovalId" = pea_1.id AND COALESCE(pes."isActive", true)
             LEFT JOIN forms."rfpEvaluationCriteria" ec ON ec.id = pes."evaluationCriteriaId"
          WHERE COALESCE(pea_1."isActive", true)
          GROUP BY pea_1.id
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
            count(*) FILTER (WHERE pc.status::text = 'open'::text)::integer AS "openClarificationCount",
            count(*) FILTER (WHERE (pc.status::text = ANY (ARRAY['vendor responded'::text, 'closed'::text])) OR pc."vendorResponse" IS NOT NULL)::integer AS "answeredClarificationCount",
            COALESCE(jsonb_agg(jsonb_build_object('subject', pc.subject, 'question', pc.question, 'vendorResponse', pc."vendorResponse", 'status', pc.status, 'requestedBy', TRIM(BOTH FROM concat(COALESCE(req."firstName", ''::character varying), ' ', COALESCE(req."lastName", ''::character varying))), 'requestedByEmail', req.email, 'category', dc.name, 'categoryCode', dc.code, 'requestedAt', pc."requestedAt", 'respondedAt', pc."respondedAt") ORDER BY pc."requestedAt", pc.id), '[]'::jsonb) AS clarifications
           FROM forms."proposalClarifications" pc
             LEFT JOIN "userAccess"."userProfiles" req ON req.id = pc."requestedBy"
             LEFT JOIN forms."documentCategories" dc ON dc.id = pc."categoryId"
          GROUP BY pc."proposalSubmissionId"
        ), proposal_level_stats AS (
         SELECT pea_1."proposalSubmissionId",
            count(*)::integer AS "evaluationApprovalCount"
           FROM forms."proposalEvaluationApproval" pea_1
          WHERE COALESCE(pea_1."isActive", true)
          GROUP BY pea_1."proposalSubmissionId"
        ), rfp_milestone_dates AS (
         SELECT h."sourceId" AS "rfpSubmissionId",
            COALESCE(min(h."historyAt") FILTER (WHERE h."rfpStatus"::text = ANY (ARRAY['submitted'::text, 'pending approval'::text])), min(h."historyAt") FILTER (WHERE h."rfpStatus"::text = 'published'::text)) AS "rfpSubmissionDate",
            min(h."historyAt") FILTER (WHERE h."rfpStatus"::text = ANY (ARRAY['published'::text, 'open'::text])) AS "rfpPublishedAt"
           FROM forms."rfpSubmissionsHistory" h
          GROUP BY h."sourceId"
        ), rfp_approved_dates AS (
         SELECT DISTINCT ON (sa_rfp."rfpSubmissionId") sa_rfp."rfpSubmissionId",
            sa_rfp."actionAt" AS "rfpApprovedDate"
           FROM workflow."submissionApprovals" sa_rfp
          WHERE sa_rfp."rfpSubmissionId" IS NOT NULL AND COALESCE(sa_rfp."isProposalEvaluation", false) IS FALSE AND COALESCE(sa_rfp."isActive", true) IS TRUE AND COALESCE(sa_rfp."isFinalApprover", false) IS TRUE AND (sa_rfp."approvalStatus"::text = ANY (ARRAY['approved'::text, 'esign-initiated'::text]))
          ORDER BY sa_rfp."rfpSubmissionId", sa_rfp."actionAt" DESC NULLS LAST
        )
 SELECT ps.id AS "proposalSubmissionId",
    ps."proposalCode",
    ps.status::text AS "proposalStatus",
    ps."submittedDate" AS "proposalSubmissionDate",
    ps."withdrawDate",
    ps."declinedDate",
    ps."withdrawReason",
    ps."proposalAmount",
    ps.currency,
    ps."showPricingCriteria",
    ps."vendorRepresentativeName",
    ps."vendorRepresentativeEmail",
    org."organisationName" AS "vendorName",
    org."organisationCode" AS "vendorCode",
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
            WHEN pr."pricingValueText" IS NULL OR btrim(pr."pricingValueText") = ''::text THEN jsonb_build_object('rows', '[]'::jsonb, 'grandTotal', 0)
            WHEN "left"(btrim(pr."pricingValueText"), 1) = '{'::text THEN jsonb_build_object('rows', COALESCE(pr."pricingValueText"::jsonb -> 'rows'::text, '[]'::jsonb), 'grandTotal', COALESCE(( SELECT sum(COALESCE(NULLIF(elem.value ->> 'quantity'::text, ''::text), '0'::text)::numeric * COALESCE(NULLIF(elem.value ->> 'unitPrice'::text, ''::text), '0'::text)::numeric) AS sum
               FROM jsonb_array_elements(COALESCE(pr."pricingValueText"::jsonb -> 'rows'::text, '[]'::jsonb)) elem(value)), 0::numeric))
            ELSE jsonb_build_object('rows', '[]'::jsonb, 'grandTotal', 0)
        END AS "pricingCriteria",
    pea.status::text AS "evaluationStatus",
    pea.recommendation::text AS recommendation,
    pea."submittedAt" AS "evaluationSubmittedDate",
    pea."completedAt" AS "evaluationCompletedAt",
    TRIM(BOTH FROM concat(COALESCE(cur_ap."firstName", ''::character varying), ' ', COALESCE(cur_ap."lastName", ''::character varying))) AS "proposalEvaluationApproverName",
    cur_ap.email AS "proposalEvaluationApproverEmail",
    ev_dept.name AS "evaluatorDepartmentName",
    ev_dept.code AS "evaluatorDepartmentCode",
    sa."approvalStatus"::text AS "approvalStatus",
    COALESCE(sa."isProposalEvaluation", false) AS "isProposalEvaluation",
    r.name AS "roleName",
    sa."levelOrder",
    COALESCE(sa."isFinalApprover", false) AS "isFinalApprover",
    COALESCE(wl."delegationApproval", false) AS "hasDelegation",
    sa."delegateUserId" IS NOT NULL OR sa."delegateUserRootId" IS NOT NULL AS "isDelegated",
    TRIM(BOTH FROM concat(COALESCE(upd."firstName", ''::character varying), ' ', COALESCE(upd."lastName", ''::character varying))) AS "delegateUserName",
    upd.email AS "delegateUserEmail",
    pea."evaluatorID" IS NOT NULL AND sa."approvalStatus"::text = 'pending'::text AS "isCurrentApprover",
    COALESCE(esa."evaluationScores", '[]'::jsonb) AS "evaluationScores",
    COALESCE(esa.score, 0::numeric) AS score,
    COALESCE(pls."evaluationApprovalCount", 0) AS "evaluationApprovalCount",
        CASE
            WHEN sa."approvalStatus"::text = ANY (ARRAY['approved'::text, 'rejected'::text, 'referback'::text, 'esign-initiated'::text]) THEN sa."actionAt"
            ELSE NULL::timestamp with time zone
        END AS "levelCompletedDate",
    COALESCE(aw."rfpSubmissionId" IS NOT NULL, false) AS "isAwarded",
    aw."awardedDate",
    cs."formSubmissionsCode" AS "contractCode",
    "right"(COALESCE(ps."proposalCode", ''::character varying::text), 4) AS "proposalCodeEndsWith",
    COALESCE(pdoc."proposalDocumentCount", 0) AS "proposalDocumentCount",
    COALESCE(pdoc."hasProposalDocuments", false) AS "hasProposalDocuments",
    COALESCE(cc."clarificationCount", 0) AS "clarificationCount",
    COALESCE(cc."openClarificationCount", 0) AS "openClarificationCount",
    COALESCE(cc."answeredClarificationCount", 0) AS "answeredClarificationCount",
    COALESCE(cc.clarifications, '[]'::jsonb) AS clarifications,
    rf."evaluationStartDate"
   FROM forms."proposalSubmissions" ps
     LEFT JOIN forms."rfpSubmissions" rf ON rf.id = ps."rfpSubmissionId"
     LEFT JOIN master.organisations org ON org.id = ps."vendorId"
     LEFT JOIN forms."rfpVendorInvitations" inv ON inv."rfpSubmissionId" = ps."rfpSubmissionId" AND inv."vendorId" = ps."vendorId" AND COALESCE(inv."isActive", true)
     LEFT JOIN forms."formSubmissions" cs ON cs."rfpSubmissionId" = rf.id
     LEFT JOIN forms."proposalEvaluationApproval" pea ON pea."proposalSubmissionId" = ps.id AND COALESCE(pea."isActive", true)
     LEFT JOIN workflow."submissionApprovals" sa ON sa.id = pea."submissionApprovalId" AND COALESCE(sa."isProposalEvaluation", false) IS TRUE AND COALESCE(sa."isActive", true)
     LEFT JOIN workflow."workflowLevels" wl ON wl.id = sa."workflowLevelId"
     LEFT JOIN "userAccess".roles r ON r.id = sa."roleId"
     LEFT JOIN "userAccess"."userProfiles" upd ON upd.id = COALESCE(sa."delegateUserId", sa."delegateUserRootId")
     LEFT JOIN "userAccess"."userProfiles" cur_ap ON cur_ap.id = COALESCE(pea."evaluatorID", sa."delegateUserId", sa."userId")
     LEFT JOIN LATERAL ( SELECT d.id AS "departmentId",
            d.name,
            d.code
           FROM "userAccess"."userMappings" um
             JOIN "userAccess".departments d ON d.id = um."departmentId"
          WHERE um."userId" = pea."evaluatorID" AND COALESCE(um."isActive", true) AND (um."effectiveTo" IS NULL OR um."effectiveTo" >= CURRENT_DATE)
          ORDER BY um."effectiveFrom" DESC NULLS LAST
         LIMIT 1) ev_dept ON true
     LEFT JOIN eval_scores_agg esa ON esa."proposalEvaluationApprovalId" = pea.id
     LEFT JOIN pricing_raw pr ON pr."proposalSubmissionId" = ps.id
     LEFT JOIN proposal_docs pdoc ON pdoc."proposalSubmissionId" = ps.id
     LEFT JOIN clar_agg cc ON cc."proposalSubmissionId" = ps.id
     LEFT JOIN proposal_level_stats pls ON pls."proposalSubmissionId" = ps.id
     LEFT JOIN forms."rfpAwards" aw ON aw."proposalSubmissionId" = ps.id
     LEFT JOIN rfp_milestone_dates rfp_ms ON rfp_ms."rfpSubmissionId" = rf.id
     LEFT JOIN rfp_approved_dates rfp_appr ON rfp_appr."rfpSubmissionId" = rf.id
  WHERE COALESCE(ps."isActive", true) IS TRUE AND ps.status::text <> 'open'::text;


CREATE OR REPLACE FUNCTION reports.get_proposal_form_ai(p_email text, p_filters jsonb DEFAULT '{}'::jsonb, p_page integer DEFAULT 1, p_page_size integer DEFAULT 10, p_sort_columns text[] DEFAULT NULL::text[], p_sort_order text DEFAULT 'DESC'::text)
 RETURNS TABLE("totalRowCount" bigint, "proposalSubmissionId" uuid, "proposalCode" text, "proposalStatus" text, "proposalSubmissionDate" date, "withdrawDate" date, "declinedDate" date, "withdrawReason" text, "proposalAmount" numeric, currency text, "showPricingCriteria" boolean, "vendorRepresentativeName" text, "vendorRepresentativeEmail" text, "vendorName" text, "vendorCode" text, "rfpNumber" text, "rfpName" text, "vendorInvitationSent" text, "proposalEvaluationStarted" text, "invitationStatus" text, "invitationAt" timestamp with time zone, "viewedAt" timestamp with time zone, "respondedAt" timestamp with time zone, "declinedAt" timestamp with time zone, "declineReason" text, "clarificationEndDate" date, "pricingCriteria" jsonb, "evaluationStatus" text, recommendation text, "evaluationSubmittedDate" timestamp with time zone, "evaluationCompletedAt" timestamp with time zone, "proposalEvaluationApproverName" text, "proposalEvaluationApproverEmail" text, "evaluatorDepartmentName" text, "evaluatorDepartmentCode" text, "approvalStatus" text, "isProposalEvaluation" boolean, "roleName" text, "levelOrder" integer, "isFinalApprover" boolean, "hasDelegation" boolean, "isDelegated" boolean, "delegateUserName" text, "delegateUserEmail" text, "isCurrentApprover" boolean, "evaluationScores" jsonb, score numeric, "evaluationApprovalCount" integer, "levelCompletedDate" timestamp with time zone, "isAwarded" boolean, "awardedDate" timestamp with time zone, "contractCode" text, "proposalCodeEndsWith" text, "proposalDocumentCount" integer, "hasProposalDocuments" boolean, "clarificationCount" integer, "openClarificationCount" integer, "answeredClarificationCount" integer, clarifications jsonb, "evaluationStartDate" date)
 LANGUAGE plpgsql
 STABLE
AS $function$
DECLARE
    v_email text := lower(btrim(COALESCE(p_email, '')));
    v_has_access boolean := false;
    v_sql text;
    v_where text := '';
    v_key text;
    v_value jsonb;
    v_offset integer;
    v_from text;
    v_to text;
    v_pred text;
    v_sort_dir text;
    v_sort_col text;
    v_sort_i integer := 0;
    v_default_sort boolean := false;
    v_sort_cols text[];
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
            ON um."userId" = up.id
           AND COALESCE(um."isActive", true)
        INNER JOIN "userAccess".roles r
            ON r.id = um."roleId"
           AND COALESCE(r."isActive", true)
        WHERE lower(up.email) = v_email
          AND (
                lower(r.code) = 'admin'
                OR EXISTS (
                    SELECT 1
                    FROM "userAccess"."rolePermissions" rp
                    INNER JOIN "userAccess".components c
                        ON c.id = rp."componentId"
                       AND COALESCE(c."isActive", true)
                    WHERE rp."roleId" = r.id
                      AND COALESCE(rp."isActive", true)
                      AND c.code IN (
                          'view_proposals_page',
                          'view_rfp_page',
                          'view_rfp_my_request_tab',
                          'view_rfp_team_request_tab',
                          'view_rfp_approve_list_tab',
                          'view_rfp_approved_list_tab'
                      )
                )
          )
    ) INTO v_has_access;

    IF NOT COALESCE(v_has_access, false) THEN
        RAISE EXCEPTION 'permission denied';
    END IF;

    FOR v_key, v_value IN
        SELECT key, value FROM jsonb_each(COALESCE(p_filters, '{}'::jsonb))
    LOOP
        v_pred := NULL;

        IF v_key IN (
            'proposalStatus', 'currency', 'vendorInvitationSent', 'proposalEvaluationStarted',
            'invitationStatus', 'evaluationStatus', 'recommendation', 'approvalStatus',
            'roleName', 'evaluatorDepartmentCode', 'vendorCode'
        ) THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                v_pred := CASE
                    WHEN jsonb_array_length(v_value) = 0 THEN 'FALSE'
                    ELSE format(
                        'LOWER(a.%I::text) IN (SELECT LOWER(x) FROM jsonb_array_elements_text(%L::jsonb) AS x)',
                        v_key, v_value)
                END;
            ELSE
                v_pred := format('LOWER(a.%I::text) = LOWER(%L)', v_key, v_value #>> '{}');
            END IF;

        ELSIF v_key IN (
            'proposalCode', 'withdrawReason', 'vendorRepresentativeName', 'vendorRepresentativeEmail',
            'vendorName', 'rfpNumber', 'rfpName', 'declineReason',
            'proposalEvaluationApproverName', 'proposalEvaluationApproverEmail',
            'evaluatorDepartmentName', 'delegateUserName', 'delegateUserEmail', 'contractCode'
        ) THEN
            v_pred := format('a.%I::text ILIKE %L', v_key, '%' || (v_value #>> '{}') || '%');

        ELSIF v_key = 'proposalCodeEndsWith' THEN
            v_pred := format('a.%I::text ILIKE %L', v_key, '%' || (v_value #>> '{}'));

        ELSIF v_key = 'proposalSubmissionId' THEN
            IF jsonb_typeof(v_value) = 'array' THEN
                v_pred := CASE
                    WHEN jsonb_array_length(v_value) = 0 THEN 'FALSE'
                    ELSE format('a."proposalSubmissionId" IN (SELECT x::uuid FROM jsonb_array_elements_text(%L::jsonb) AS x)', v_value)
                END;
            ELSE
                v_pred := format('a."proposalSubmissionId" = %L::uuid', v_value #>> '{}');
            END IF;

        ELSIF v_key = 'proposalAmountMin' THEN
            v_pred := format('a."proposalAmount" >= %L::numeric', v_value #>> '{}');
        ELSIF v_key = 'proposalAmountMax' THEN
            v_pred := format('a."proposalAmount" <= %L::numeric', v_value #>> '{}');
        -- V38 (2026-10-28): inclusive min/max on clarification counts
        -- from proposalFormAiView.
        ELSIF v_key = 'clarificationCountMin' THEN
            v_pred := format('a."clarificationCount" >= %L::numeric', v_value #>> '{}');
        ELSIF v_key = 'clarificationCountMax' THEN
            v_pred := format('a."clarificationCount" <= %L::numeric', v_value #>> '{}');
        ELSIF v_key = 'openClarificationCountMin' THEN
            v_pred := format('a."openClarificationCount" >= %L::numeric', v_value #>> '{}');
        ELSIF v_key = 'openClarificationCountMax' THEN
            v_pred := format('a."openClarificationCount" <= %L::numeric', v_value #>> '{}');
        ELSIF v_key = 'answeredClarificationCountMin' THEN
            v_pred := format('a."answeredClarificationCount" >= %L::numeric', v_value #>> '{}');
        ELSIF v_key = 'answeredClarificationCountMax' THEN
            v_pred := format('a."answeredClarificationCount" <= %L::numeric', v_value #>> '{}');
        ELSIF v_key IN (
            'proposalAmount', 'score', 'levelOrder', 'evaluationApprovalCount',
            'proposalDocumentCount', 'clarificationCount', 'openClarificationCount', 'answeredClarificationCount'
        ) THEN
            v_pred := format('a.%I = %L::numeric', v_key, v_value #>> '{}');

        ELSIF v_key IN (
            'showPricingCriteria', 'isProposalEvaluation', 'isFinalApprover', 'hasDelegation',
            'isDelegated', 'isCurrentApprover', 'isAwarded', 'hasProposalDocuments'
        ) THEN
            v_pred := format('a.%I = %L::boolean', v_key, v_value #>> '{}');

        ELSIF v_key IN (
            'proposalSubmissionDate', 'withdrawDate', 'declinedDate',
            'clarificationEndDate', 'evaluationStartDate',
            'invitationAt', 'viewedAt', 'respondedAt', 'declinedAt',
            'evaluationSubmittedDate', 'evaluationCompletedAt',
            'levelCompletedDate', 'awardedDate'
        )
        OR v_key LIKE '%From'
        OR v_key LIKE '%To' THEN
            IF right(v_key, 4) = 'From' THEN
                v_from := NULLIF(trim(v_value #>> '{}'), '');
                v_to := NULL;
                v_key := left(v_key, length(v_key) - 4);
            ELSIF right(v_key, 2) = 'To' THEN
                v_from := NULL;
                v_to := NULLIF(trim(v_value #>> '{}'), '');
                v_key := left(v_key, length(v_key) - 2);
            ELSIF jsonb_typeof(v_value) = 'object' THEN
                v_from := NULLIF(trim(v_value->>'from'), '');
                v_to := NULLIF(trim(v_value->>'to'), '');
            ELSE
                v_from := NULLIF(trim(v_value #>> '{}'), '');
                v_to := v_from;
            END IF;

            IF v_key NOT IN (
                'proposalSubmissionDate', 'withdrawDate', 'declinedDate',
                'clarificationEndDate', 'evaluationStartDate',
                'invitationAt', 'viewedAt', 'respondedAt', 'declinedAt',
                'evaluationSubmittedDate', 'evaluationCompletedAt',
                'levelCompletedDate', 'awardedDate'
            ) THEN
                RAISE EXCEPTION 'Invalid filter column: %', v_key;
            END IF;

            v_pred := (
                SELECT string_agg(part, ' AND ')
                FROM (
                    SELECT CASE WHEN v_from IS NOT NULL
                        THEN format('a.%I::date >= %L::date', v_key, v_from) END AS part
                    UNION ALL
                    SELECT CASE WHEN v_to IS NOT NULL
                        THEN format('a.%I::date <= %L::date', v_key, v_to) END
                ) s
                WHERE part IS NOT NULL
            );
            IF v_pred IS NULL THEN
                v_pred := 'TRUE';
            END IF;
        ELSE
            RAISE EXCEPTION 'Invalid filter column: %', v_key;
        END IF;

        IF v_where <> '' THEN
            v_where := v_where || ' AND ';
        END IF;
        v_where := v_where || '(' || v_pred || ')';
    END LOOP;

    IF v_where = '' THEN
        v_where := 'TRUE';
    END IF;

    v_sort_dir := upper(btrim(COALESCE(p_sort_order, 'DESC')));
    IF v_sort_dir NOT IN ('ASC', 'DESC') THEN
        RAISE EXCEPTION 'p_sort_order must be ASC or DESC';
    END IF;

    IF p_sort_columns IS NULL OR cardinality(p_sort_columns) = 0 THEN
        v_sort_cols := ARRAY['proposalSubmissionDate'];
        v_default_sort := true;
    ELSE
        v_sort_cols := p_sort_columns;
        v_default_sort := false;
    END IF;

    FOREACH v_sort_col IN ARRAY v_sort_cols
    LOOP
        IF v_sort_col NOT IN (
            'proposalSubmissionId', 'proposalCode', 'proposalStatus', 'proposalSubmissionDate',
            'withdrawDate', 'declinedDate', 'withdrawReason', 'proposalAmount', 'currency',
            'showPricingCriteria', 'vendorRepresentativeName', 'vendorRepresentativeEmail',
            'vendorName', 'vendorCode', 'rfpNumber', 'rfpName', 'vendorInvitationSent',
            'proposalEvaluationStarted', 'invitationStatus', 'invitationAt', 'viewedAt',
            'respondedAt', 'declinedAt', 'declineReason', 'clarificationEndDate',
            'evaluationStatus', 'recommendation', 'evaluationSubmittedDate', 'evaluationCompletedAt',
            'proposalEvaluationApproverName', 'proposalEvaluationApproverEmail',
            'evaluatorDepartmentName', 'evaluatorDepartmentCode', 'approvalStatus',
            'isProposalEvaluation', 'roleName', 'levelOrder', 'isFinalApprover', 'hasDelegation',
            'isDelegated', 'delegateUserName', 'delegateUserEmail', 'isCurrentApprover',
            'score', 'evaluationApprovalCount', 'levelCompletedDate', 'isAwarded', 'awardedDate',
            'contractCode', 'proposalCodeEndsWith', 'proposalDocumentCount', 'hasProposalDocuments',
            'clarificationCount', 'openClarificationCount', 'answeredClarificationCount',
            'evaluationStartDate'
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
        v_order_final := v_order_final || format('a.%I %s NULLS LAST', v_sort_col, v_sort_dir);
    END LOOP;

    v_order_inner := 'f."proposalSubmissionId", ' || v_order_inner
        || ', f."levelOrder" NULLS LAST, f."proposalEvaluationApproverEmail" NULLS LAST';
    v_order_outer := v_order_outer || ', s."proposalSubmissionId"';

    IF v_default_sort THEN
        v_order_final := format(
            'a."proposalSubmissionDate" %s NULLS LAST, a."proposalCode", a."levelOrder" NULLS LAST, a."proposalEvaluationApproverEmail" NULLS LAST',
            v_sort_dir
        );
    ELSE
        v_order_final := v_order_final
            || ', a."proposalSubmissionId", a."levelOrder" NULLS LAST, a."proposalEvaluationApproverEmail" NULLS LAST';
    END IF;

    v_sql := format($q$
        WITH filtered AS (
            SELECT a.*
            FROM reports."proposalFormAiView" a
            WHERE %1$s
        ),
        page_ids AS (
            SELECT s."proposalSubmissionId"
            FROM (
                SELECT DISTINCT ON (f."proposalSubmissionId")
                    f."proposalSubmissionId"
                    %4$s
                FROM filtered f
                ORDER BY %5$s
            ) s
            ORDER BY %6$s
            LIMIT %2$s OFFSET %3$s
        )
        SELECT
            (SELECT count(DISTINCT f."proposalSubmissionId") FROM filtered f) AS "totalRowCount",
            a."proposalSubmissionId",
            a."proposalCode"::text,
            a."proposalStatus"::text,
            a."proposalSubmissionDate",
            a."withdrawDate",
            a."declinedDate",
            a."withdrawReason"::text,
            a."proposalAmount",
            a."currency"::text,
            a."showPricingCriteria",
            a."vendorRepresentativeName"::text,
            a."vendorRepresentativeEmail"::text,
            a."vendorName"::text,
            a."vendorCode"::text,
            a."rfpNumber"::text,
            a."rfpName"::text,
            a."vendorInvitationSent"::text,
            a."proposalEvaluationStarted"::text,
            a."invitationStatus"::text,
            a."invitationAt",
            a."viewedAt",
            a."respondedAt",
            a."declinedAt",
            a."declineReason"::text,
            a."clarificationEndDate",
            a."pricingCriteria",
            a."evaluationStatus"::text,
            a."recommendation"::text,
            a."evaluationSubmittedDate",
            a."evaluationCompletedAt",
            a."proposalEvaluationApproverName"::text,
            a."proposalEvaluationApproverEmail"::text,
            a."evaluatorDepartmentName"::text,
            a."evaluatorDepartmentCode"::text,
            a."approvalStatus"::text,
            a."isProposalEvaluation",
            a."roleName"::text,
            a."levelOrder",
            a."isFinalApprover",
            a."hasDelegation",
            a."isDelegated",
            a."delegateUserName"::text,
            a."delegateUserEmail"::text,
            a."isCurrentApprover",
            a."evaluationScores",
            a."score",
            a."evaluationApprovalCount",
            a."levelCompletedDate",
            a."isAwarded",
            a."awardedDate",
            a."contractCode"::text,
            a."proposalCodeEndsWith"::text,
            a."proposalDocumentCount",
            a."hasProposalDocuments",
            a."clarificationCount",
            a."openClarificationCount",
            a."answeredClarificationCount",
            a."clarifications",
            a."evaluationStartDate"
        FROM reports."proposalFormAiView" a
        INNER JOIN page_ids p ON p."proposalSubmissionId" = a."proposalSubmissionId"
        ORDER BY %7$s
    $q$, v_where, p_page_size, v_offset, v_select_sort, v_order_inner, v_order_outer, v_order_final);

    RETURN QUERY EXECUTE v_sql;
END;
$function$
;


DROP FUNCTION IF EXISTS reports.get_contract_form_ai(text, text[], jsonb, integer, integer, text[], text);

CREATE OR REPLACE FUNCTION reports.get_contract_form_ai(p_email text, p_tab_types text[] DEFAULT NULL::text[], p_filters jsonb DEFAULT '{}'::jsonb, p_page integer DEFAULT 1, p_page_size integer DEFAULT 10, p_sort_columns text[] DEFAULT NULL::text[], p_sort_order text DEFAULT 'DESC'::text)
 RETURNS TABLE("totalRowCount" bigint, "totalBudgetSum" numeric, "submissionId" uuid, "formSubmissionsCode" text, "formSubmissionStatus" text, title text, "formTypeCode" text, "formTypeName" text, "createdSource" text, "requestorName" text, "requestorEmail" text, "vendorName" text, "vendorCode" text, "FormSubmissionDepartmentName" text, "FormSubmissionDepartmentCode" text, "budgetValue" numeric, "budgetMin" numeric, "budgetMax" numeric, "budgetCurrency" text, "contractStartDate" date, "contractEndDate" date, "renewalWindowDays" integer, "renewalDaysLeft" integer, "canRenew" boolean, "formSubmissionCodeEndsWith" text, "contractCodeEndsWith" text, "tabType" text, "levelOrder" integer, "approverType" text, "levelDelegationApproval" boolean, "delegationApproverId" uuid, "delegationApproverEmail" text, "delegationApproverName" text, "workflowStatus" text, "roleName" text, "approverUserName" text, "approverUserEmail" text, "isFinalApprover" boolean, "groupApprovalResolution" text, "actionAt" timestamp with time zone, "approvalComments" text, "isCompleteStep" boolean, esign boolean, "witnessSign" boolean, "isDelegated" boolean, "finalApproverRoleContains" text, "currentRoleContains" text, "isCurrentApprover" boolean, "approvalLevelCountMin" integer, "approvalLevelCountMax" integer, involvement text, "subsetApprovalStatus" text, "subsetApproverEmail" text, "subsetApproverName" text, "workflowApproverEmail" text, "workflowApproverName" text, "levelForceCompletedByAdmin" boolean, "levelActionSource" text, "contractCode" text, "contractName" text, "contractRepositoryStatus" text, "inContractRepository" boolean, "parentContractCode" text, "parentContractName" text, "parentContractStatus" text, "parentSubmissionId" uuid, "hasParentContract" boolean, "linkedContracts" jsonb, "linkedContractCount" integer, "hasLinkedContracts" boolean, "aiDocumentCount" integer, "aiDocumentSummary" jsonb, msa boolean, "msaType" text, "hasSupportingDocuments" boolean, "supportingDocumentCount" integer, "counterpartySign" boolean, "formFields" jsonb, "fieldCount" integer, "formTemplateFieldCount" integer, "subsetApprovals" jsonb, "createdAt" timestamp with time zone, "updatedAt" timestamp with time zone, "isActive" boolean)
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

    IF v_allowed IS NULL OR cardinality(v_allowed) = 0 THEN
        RAISE EXCEPTION 'permission denied';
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
        RAISE EXCEPTION 'permission denied';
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
    (
        SELECT COALESCE(SUM(x."budgetValue"), 0)::numeric
        FROM (
            SELECT f2."submissionId", MAX(f2."budgetValue") AS "budgetValue"
            FROM filtered f2
            GROUP BY f2."submissionId"
        ) x
    ) AS "totalBudgetSum",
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


DROP FUNCTION IF EXISTS reports.get_rfp_form_ai(character varying, text[], jsonb, integer, integer, text[], text);

CREATE OR REPLACE FUNCTION reports.get_rfp_form_ai(p_email character varying, p_tab_types text[] DEFAULT NULL::text[], p_filters jsonb DEFAULT '{}'::jsonb, p_page integer DEFAULT 1, p_page_size integer DEFAULT 10, p_sort_columns text[] DEFAULT NULL::text[], p_sort_order text DEFAULT 'DESC'::text)
 RETURNS TABLE("totalRowCount" bigint, "totalBudgetSum" numeric, "rfpSubmissionId" uuid, "rfpNumber" text, title text, "rfpStatus" text, "rfpCategory" text, "rfpType" text, priority text, "requestorName" text, "requestorEmail" text, "RfpDepartmentName" text, "budgetType" text, "budgetValue" numeric, "budgetMin" numeric, "budgetMax" numeric, "budgetCurrency" text, "taxIncluded" boolean, "submissionStartDate" date, "submissionDeadline" date, "evaluationStartDate" date, "rfpNumberEndsWith" text, "tabType" text, "workflowSetupName" text, "workflowSetupStatus" text, "setupLevelOrder" integer, "approverType" text, "conditionMatch" text, "levelDelegationApproval" boolean, "delegationApproverId" uuid, "delegationApproverEmail" text, "delegationApproverName" text, "workflowLevelStatus" text, "roleName" text, "SubmissionApprovalDepartmentName" text, "approverUserName" text, "approverUserEmail" text, "isFinalApprover" boolean, "groupApprovalResolution" text, "actionAt" timestamp with time zone, "approvalComments" text, "isCompleteStep" boolean, esign boolean, "witnessSign" boolean, "isDelegated" boolean, "finalApproverRoleContains" text, "currentRoleContains" text, "isCurrentApprover" boolean, "approvalLevelCountMin" integer, "approvalLevelCountMax" integer, involvement text, "subsetApprovalStatus" text, "subsetApproverEmail" text, "subsetApproverName" text, "workflowApproverEmail" text, "workflowApproverName" text, "levelForceCompletedByAdmin" boolean, "levelActionSource" text, "vendorInvitations" jsonb, "proposalCount" integer, "submittedProposalCount" integer, proposals jsonb, "clarificationQuestionsCount" integer, "openClarificationCount" integer, "clarificationAnsweredCount" integer, "vendorInvitationSent" text, "proposalEvaluationStarted" text, "cancellationComments" text, "createdAt" timestamp with time zone, "updatedAt" timestamp with time zone, "isActive" boolean, "hasRfpDocuments" boolean, "documentCount" integer)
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
        RAISE EXCEPTION 'permission denied';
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
            RAISE EXCEPTION 'permission denied';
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
            (
                SELECT COALESCE(SUM(x."budgetValue"), 0)::numeric
                FROM (
                    SELECT f2."rfpSubmissionId", MAX(f2."budgetValue") AS "budgetValue"
                    FROM filtered f2
                    GROUP BY f2."rfpSubmissionId"
                ) x
            ) AS "totalBudgetSum",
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


-- Pending Approval admin check.
-- Same arguments, return columns, dates, budget range, and _total as V37.
-- Admin visibility is lower(roles.code) = 'admin'.
-- The delegate-of-admin branch already allows the role code.
-- Who else can see a pending row is unchanged.

DROP FUNCTION IF EXISTS reports.get_pending_approval_submissions_by_email(
  character varying, uuid, integer, date, date, character varying, numeric,
  character varying, character varying, numeric, numeric, integer, integer
);

CREATE OR REPLACE FUNCTION reports.get_pending_approval_submissions_by_email(
    p_email character varying,
    p_form_template_id uuid DEFAULT NULL::uuid,
    p_form_template_version integer DEFAULT NULL::integer,
    p_contract_start_date date DEFAULT NULL::date,
    p_contract_end_date date DEFAULT NULL::date,
    p_budget_currency character varying DEFAULT NULL::character varying,
    p_budget_value numeric DEFAULT NULL::numeric,
    p_organisation_name character varying DEFAULT NULL::character varying,
    p_department_name character varying DEFAULT NULL::character varying,
    -- New. NULL means do not filter on that bound.
    p_budget_min numeric DEFAULT NULL::numeric,
    p_budget_max numeric DEFAULT NULL::numeric,
    p_page_number integer DEFAULT 1,
    -- Was DEFAULT 20. NULL means return every matching row.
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
$function$;
