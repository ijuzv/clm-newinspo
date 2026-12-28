-- V20__rfp_comments_history.sql-- Theme: Clarification close, cancellation, history-- Original Flyway range: V128 through V135 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V128__rename_clarification_end_date_to_closed_at.sql  (Flyway V128)
--------------------------------------------------------------------------------

-- Drop old clarificationEndDate column from proposalClarifications (closedAt already exists)
ALTER TABLE forms."proposalClarifications"
DROP COLUMN IF EXISTS "clarificationEndDate";

--------------------------------------------------------------------------------
-- ORIGINAL: V129__rfp_cancellation_comments.sql  (Flyway V129)
--------------------------------------------------------------------------------

-- Persist cancel reason on the RFP (POST /rfp/:id/cancel).

ALTER TABLE forms."rfpSubmissions"
    ADD COLUMN IF NOT EXISTS "cancellationComments" TEXT;

COMMENT ON COLUMN forms."rfpSubmissions"."cancellationComments"
    IS 'Reason entered when the RFP is cancelled';

ALTER TABLE forms."rfpSubmissionsHistory"
    ADD COLUMN IF NOT EXISTS "cancellationComments" TEXT;

CREATE OR REPLACE FUNCTION forms.fn_rfp_submissions_history()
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

    INSERT INTO forms."rfpSubmissionsHistory"
    (
        "sourceId", "actionType", "historyAt",
        "rfpName", "rfpNumber", "rfpCategory", "rfpType", priority,
        description, "scopeOfWork", "businessRequirements",
        "expectedDeliverables", "requiredServices", "expectedOutcomes",
        "requesterName", "requesterEmail", department,
        "submissionStartDate", "submissionDeadline", "evaluationStartDate",
        "budgetType", "maximumBudget", currency, "taxIncluded",
        "rfpStatus", "evaluationComments", "cancellationComments",
        "isEvaluationCriteriaEnabled",
        "rfpTemplateId", "proposalTemplateId", "evaluationTemplateId",
        "isActive", "isWorkflowApprovalMapped",
        "createdBy", "updatedBy", "createdAt", "updatedAt",
        "userName", "userEmail"
    )
    VALUES
    (
        NEW.id, TG_OP, NOW(),
        NEW."rfpName", NEW."rfpNumber", NEW."rfpCategory", NEW."rfpType", NEW.priority,
        NEW.description, NEW."scopeOfWork", NEW."businessRequirements",
        NEW."expectedDeliverables", NEW."requiredServices", NEW."expectedOutcomes",
        NEW."requesterName", NEW."requesterEmail", NEW.department,
        NEW."submissionStartDate", NEW."submissionDeadline", NEW."evaluationStartDate",
        NEW."budgetType", NEW."maximumBudget", NEW.currency, NEW."taxIncluded",
        NEW."rfpStatus", NEW."evaluationComments", NEW."cancellationComments",
        NEW."isEvaluationCriteriaEnabled",
        NEW."rfpTemplateId", NEW."proposalTemplateId", NEW."evaluationTemplateId",
        NEW."isActive", NEW."isWorkflowApprovalMapped",
        NEW."createdBy", NEW."updatedBy", NEW."createdAt", NEW."updatedAt",
        v_name, v_email
    );

    RETURN NEW;
END;
$function$;

--------------------------------------------------------------------------------
-- ORIGINAL: V130__workflow_approval_bug_fix.sql  (Flyway V130)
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
              AND a."submissionId" =p_submission_id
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
              AND a."submissionId" =p_submission_id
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
              AND a."submissionId" =p_submission_id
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
    d.prev_status IS NOT NULL
    AND d.status = d.prev_status
    AND d."sourceType" = d.prev_source_type
    AND d."workflowLevelId" IS NOT DISTINCT FROM d.prev_workflow_level
    AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
)
AND NOT
(
    d.prev_status IS NOT NULL
    AND d.status = 'approved'
    AND d.prev_status = 'esign-completed'
)
AND NOT
(
    d.prev_status IS NOT NULL
    AND d.status = 'approved'
    AND d.prev_status = 'approved'
    AND d."sourceType" = 'approval'
    AND d.prev_source_type = 'subset'
    AND d."workflowLevelId" IS NOT DISTINCT FROM d.prev_workflow_level
)
ORDER BY
    d."updatedAt",
    d."sourceId";
$function$;


-- DROP FUNCTION forms.get_rfp_submission_activity_history(uuid);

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
        'under evaluation',
		'published',
		'no proposals received'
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
        '' as "userName",
        '' as "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        '' as "Role",
        3 AS "SortOrder"
    FROM forms.get_rfp_submission_audit_history(p_submission_id)
    WHERE status NOT IN (
		'initiated',
		're initiated',
        'awarded',
        'rejected',
        'cancelled',
        'under evaluation'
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

  -- Timeline of RFP publish + proposal-evaluation approvals.
  -- history  = one row per action (rank 1 per source/status/time)
  -- deduped  = LAG vs previous row in the same evaluation flag
  -- Final WHERE never hides a row whose LAG is NULL (first event in that partition).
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
            CASE
                WHEN x."delegateUserId" IS NOT NULL
                    THEN concat(x."userName", ' onbehalf ', x."onbehalfName")
                WHEN x."isCompleteStep" IS TRUE
                    THEN concat(x."userName", ' Acted As Admin')
                ELSE x."userName"
            END AS "userName",
            CASE
                WHEN x."delegateUserId" IS NOT NULL
                    THEN concat(x."userEmail", ' onbehalf ', x."onbehalfEmail")
                ELSE x."userEmail"
            END AS "userEmail",
            x."updatedAt",
            x."Department",
            CASE
                WHEN x.status IN ('witness esign-initiated', 'witness esign-completed')
                    THEN 'Witness'
                WHEN x."delegateUserId" IS NOT NULL
                    THEN 'Delegated'
                ELSE x."Role"
            END AS "Role",
            x."Vendor",
            x.comments,
            x."esignInitiatedAt",
            x."esignCompletedAt",
            x."witnessSignInitiatedAt",
            x."witnessSignCompletedAt",
            x."witnessName",
            x."witnessEmail",
            -- Same source can appear in more than one UNION arm (e.g. status mapping).
            -- Keep a single row per source + status + timestamp.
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
            -- Parent approval — non-eSign (approved / rejected / referback)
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
                         AND a."esignCompletedAt" IS NOT NULL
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
                up.email AS "onbehalfEmail",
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
            LEFT JOIN "userAccess"."userProfiles" up
                ON up.id = a."userId"
            WHERE a."sourceType" = 'approval'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."rfpSubmissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NULL
              AND a."actionAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Parent approval — eSign (timestamp comes from esign / witness columns)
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
                         AND a."esignCompletedAt" IS NOT NULL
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
                         AND a."esignCompletedAt" IS NOT NULL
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
                up.email AS "onbehalfEmail",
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
            LEFT JOIN "userAccess"."userProfiles" up
                ON up.id = a."userId"
            WHERE a."sourceType" = 'approval'
              AND a."approvalStatus" IN ('esign-initiated', 'approved')
              AND a."rfpSubmissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Majority subset — non-eSign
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
                         AND a."esignCompletedAt" IS NOT NULL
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
                up.email AS "onbehalfEmail",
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
            LEFT JOIN "userAccess"."userProfiles" up
                ON up.id = a."userId"
            WHERE a."sourceType" = 'subset'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."rfpSubmissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NULL
              AND a."actionAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Majority subset — eSign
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
                         AND a."esignCompletedAt" IS NOT NULL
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
                         AND a."esignCompletedAt" IS NOT NULL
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
                up.email AS "onbehalfEmail",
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
            LEFT JOIN "userAccess"."userProfiles" up
                ON up.id = a."userId"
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
    -- prev_* is NULL for the first row of each isProposalEvaluation partition.
    -- Never treat that NULL as a duplicate / e-sign / majority match
    -- (SQL: NULL = 'approved' is UNKNOWN; WHERE NOT UNKNOWN drops the row).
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
        -- Publish (false) and proposal-evaluation (true) are separate timelines.
        -- Do not let a publish event become LAG for an evaluation event.
        PARTITION BY h."isProposalEvaluation"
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
    -- Consecutive duplicate: same person, same source type, same level, same status.
    -- prev_status IS NOT NULL keeps the first row of each partition.
    d.prev_status IS NOT NULL
    AND d.status = d.prev_status
    AND d."sourceType" = d.prev_source_type
    AND d."workflowLevelId" IS NOT DISTINCT FROM d.prev_workflow_level
    AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
)
AND NOT
(
    -- After esign-completed the live row often flips to approved at the same moment.
    -- Hide that follow-up approved. Skip when prev is NULL (first row is not e-sign).
    d.prev_status IS NOT NULL
    AND d.status = 'approved'
    AND d.prev_status = 'esign-completed'
)
AND NOT
(
    -- Majority: last subset vote auto-completes the parent approval milliseconds later.
    -- Hide parent approved after subset approved on the same level.
    -- Do not require same userEmail (last voter may not be the parent slot).
    d.prev_status IS NOT NULL
    AND d.status = 'approved'
    AND d.prev_status = 'approved'
    AND d."sourceType" = 'approval'
    AND d.prev_source_type = 'subset'
    AND d."workflowLevelId" IS NOT DISTINCT FROM d.prev_workflow_level
)
ORDER BY
    d."updatedAt",
    d."sourceId";

$function$;

--------------------------------------------------------------------------------
-- ORIGINAL: V131__rfp_vendor_notification_templates.sql  (Flyway V131)
--------------------------------------------------------------------------------

-- ==========================================================
-- RFP lifecycle + clarification notification templates
-- (rfp_published, vendor_reminder, proposal_submission_closed,
--  vendor_submission_closed, evaluator_clarification_requested,
--  clarification_raised, clarification_responded,
--  evaluator_clarification_responded)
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
    'RFP Published',
    'rfp_published',
    'Sent to the requestor when an RFP is published (approved or bypass workflow).',
    '"{{user_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{published_date}}", "{{action_link}}"',
    TRUE
),
(
    'Vendor Reminder',
    'vendor_reminder',
    'Sent to invited vendors two days before the submission deadline when they have not submitted.',
    '"{{recipient_name}}", "{{rfp_name}}", "{{submission_deadline}}", "{{action_link}}"',
    TRUE
),
(
    'Proposal Submission Closed',
    'proposal_submission_closed',
    'Sent to the requestor when the submission deadline passes with at least one proposal received.',
    '"{{user_name}}", "{{rfp_name}}", "{{proposals_received}}", "{{invited_vendors}}", "{{submission_deadline}}", "{{action_link}}"',
    TRUE
),
(
    'Vendor Submission Closed',
    'vendor_submission_closed',
    'Sent to vendors who did not submit before the deadline.',
    '"{{recipient_name}}", "{{rfp_name}}", "{{submission_deadline}}", "{{action_link}}"',
    TRUE
),
(
    'Evaluator Clarification Requested',
    'evaluator_clarification_requested',
    'Sent to the vendor when an evaluator requests clarification during proposal evaluation.',
    '"{{user_name}}", "{{rfp_name}}", "{{clarification_subject}}", "{{response_deadline}}", "{{action_link}}"',
    TRUE
),
(
    'Clarification Raised',
    'clarification_raised',
    'Sent to the requestor when a vendor raises a clarification during the open RFP phase.',
    '"{{user_name}}", "{{rfp_name}}", "{{clarification_subject}}", "{{action_link}}"',
    TRUE
),
(
    'Clarification Responded',
    'clarification_responded',
    'Sent when a clarification question receives a response during the open RFP phase.',
    '"{{user_name}}", "{{rfp_name}}", "{{clarification_subject}}", "{{action_link}}"',
    TRUE
),
(
    'Evaluator Clarification Responded',
    'evaluator_clarification_responded',
    'Sent to the evaluator when a vendor responds to an evaluation clarification request.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{clarification_subject}}", "{{action_link}}"',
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
        'rfp_published',
        'RFP Published Default Template',
        'RFP Published - {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your RFP has been published and is ready for vendor invitations on the start date.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">RFP: {{rfp_name}}</span></div><div><span style="font-size: 14px;">RFP Number: {{rfp_number}}</span></div><div><span style="font-size: 14px;">Published Date: {{published_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can view the RFP using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'vendor_reminder',
        'Vendor Reminder Default Template',
        'Reminder: Submit your proposal for {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{recipient_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">This is a reminder that the submission deadline for {{rfp_name}} is approaching.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Submission Deadline: {{submission_deadline}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please submit your proposal before the deadline using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'proposal_submission_closed',
        'Proposal Submission Closed Default Template',
        'Proposal submissions closed - {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">The submission deadline for {{rfp_name}} has passed.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Proposals received: {{proposals_received}} of {{invited_vendors}} invited vendors</span></div><div><span style="font-size: 14px;">Submission Deadline: {{submission_deadline}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Evaluation will now begin. You can view the RFP using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'vendor_submission_closed',
        'Vendor Submission Closed Default Template',
        'Submission closed - {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{recipient_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">The submission deadline for {{rfp_name}} has passed and you can no longer submit a proposal.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Submission Deadline: {{submission_deadline}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'evaluator_clarification_requested',
        'Evaluator Clarification Requested Default Template',
        'Clarification requested - {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">An evaluator has requested clarification for your proposal on {{rfp_name}}.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Subject: {{clarification_subject}}</span></div><div><span style="font-size: 14px;">Response Deadline: {{response_deadline}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please respond using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'clarification_raised',
        'Clarification Raised Default Template',
        'New clarification - {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">A vendor has raised a clarification on {{rfp_name}}.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Subject: {{clarification_subject}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please review and respond using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'clarification_responded',
        'Clarification Responded Default Template',
        'Clarification answered - {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your clarification on {{rfp_name}} has been answered.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Subject: {{clarification_subject}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can view the response using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'evaluator_clarification_responded',
        'Evaluator Clarification Responded Default Template',
        'Clarification response received - {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{vendor_name}} has responded to your clarification request on {{rfp_name}}.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Subject: {{clarification_subject}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can review the response using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    )
) AS s(code, name, subject, message)
JOIN notifications."notificationTemplateTypes" t ON t.code = s.code
WHERE NOT EXISTS (
    SELECT 1
    FROM notifications."notificationTemplates" nt
    WHERE nt."templateTypeId" = t.id AND nt."isDefault" = TRUE
);

--------------------------------------------------------------------------------
-- ORIGINAL: V132__notification_template_update.sql  (Flyway V132)
--------------------------------------------------------------------------------

ALTER TABLE notifications."notificationTemplateTypes"
ADD COLUMN IF NOT EXISTS "moduleId" UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_notification_template_types_module'
    ) THEN
        ALTER TABLE notifications."notificationTemplateTypes"
        ADD CONSTRAINT fk_notification_template_types_module
        FOREIGN KEY ("moduleId")
        REFERENCES "userAccess".modules(id);
    END IF;
END $$;

-- ==========================================================
-- Backfill moduleId by notification template type code
-- ==========================================================

UPDATE notifications."notificationTemplateTypes" ntt
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE m.code = 'vendor_management'
  AND ntt.code IN (
    'vendor_onboard',
    'vendor_clarification',
    'vendor_invite',
    'vendor_invited',
    'vendor_reminder',
    'vendor_invitation_expired',
    'vendor_submission_closed'
  );

UPDATE notifications."notificationTemplateTypes" ntt
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE m.code = 'proposals'
  AND ntt.code IN (
    'proposal_submitted',
    'proposal_resubmitted',
    'proposal_submission_closed',
    'proposal_not_selected',
    'proposal_withdrawn',
    'proposal_awarded',
    'proposal_declined'
  );

UPDATE notifications."notificationTemplateTypes" ntt
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE m.code = 'contracts'
  AND ntt.code IN (
    'approved',
    'rejected',
    'completed',
    'pending',
    'escalated',
    'referback',
    'esign_invite',
    'esign_declined',
    'esign_trigger',
    'delegate_user_enabled_always',
    'delegate_user_enabled_until',
    'delegate_user_disabled',
    'executed',
    'auto_approved'
  );

UPDATE notifications."notificationTemplateTypes" ntt
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE m.code = 'user_management'
  AND ntt.code = 'welcome';

UPDATE notifications."notificationTemplateTypes" ntt
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE m.code = 'rfp_management'
  AND ntt.code IN (
    'rfp_no_proposals',
    'rfp_deadline_extended',
    'rfp_approved',
    'rfp_submitted',
    'rfp_published',
    'clarification_raised',
    'clarification_responded',
    'evaluator_clarification_requested',
    'evaluator_clarification_responded',
    'evaluation_assigned',
    'evaluation_completed',
    'evaluation_refer_back',
    'final_approval_assigned',
    'rfp_refer_back',
    'rfp_rejected',
    'rfp_cancelled',
    'rfp_pending',
    'evaluation_pending',
    'contract_creation_required',
    'contract_created',
    'esign_expired',
    'contract_creation_required'
  );

--------------------------------------------------------------------------------
-- ORIGINAL: V133__approval_history_fun_notificationtemplate_update.sql  (Flyway V133)
--------------------------------------------------------------------------------

-- Description:
-- Adds indexes to improve SLA processing performance for pending approvals
-- and improves AI chat history query performance.

CREATE INDEX IF NOT EXISTS idx_submission_approvals_sla_exceeds_pending
ON workflow."submissionApprovals" ("slaExceedsAt")
WHERE "approvalStatus" = 'pending';

CREATE INDEX IF NOT EXISTS idx_submission_approvals_subset_sla_exceeds_pending
ON workflow."submissionApprovalsSubset" ("slaExceedsAt")
WHERE "approvalStatus" = 'pending';

CREATE INDEX IF NOT EXISTS idx_chat_threads_user_archived_pinned_created
ON ai."chatThreads"
    ("userId", "isArchived", "isPinned", "createdAt");

-- DROP FUNCTION forms.get_rfp_submission_audit_history(uuid);

CREATE OR REPLACE FUNCTION forms.get_rfp_submission_audit_history(p_source_id uuid)
 RETURNS TABLE("sourceId" uuid, status character varying, "userName" character varying, "userEmail" character varying, "updatedAt" timestamp without time zone, "Department" character varying, "Role" character varying)
 LANGUAGE sql
AS $function$

WITH history AS
(
    SELECT
        a."sourceId",

       case  
           -- Any prior refer back, then pending approval (usually after a new submitted)
            WHEN a."rfpStatus"::varchar = 'pending approval'
             AND BOOL_OR(a."rfpStatus"::varchar = 'refer back') OVER
                 (
                     PARTITION BY a."sourceId"
                     ORDER BY a."updatedAt", a.id
                     ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
                 )
            THEN 'reinitiated'
            
            
            WHEN LAG(a."rfpStatus"::varchar) OVER
            (
                PARTITION BY a."sourceId"
                ORDER BY a."updatedAt"
            ) IN ('draft','submitted')
             AND a."rfpStatus"::varchar = 'pending approval'
            THEN 'initiated'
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

$function$
;



-- DROP FUNCTION forms.get_rfp_submission_activity_history(uuid);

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
        2 AS "SortOrder"
    FROM workflow.get_rfp_submission_approval_history(p_submission_id)
    WHERE status IS NOT NULL
      AND "isProposalEvaluation" IS FALSE

    UNION ALL

    -- Submission History
    SELECT
        "sourceId" AS submissionid,
        status,
        '' as "userName",
        '' as "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        '' as "Role",
        3 AS "SortOrder"
    FROM forms.get_rfp_submission_audit_history(p_submission_id)
    WHERE status NOT IN (
        'initiated',
        'awarded',
        'rejected',
        'cancelled',
        'under evaluation'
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

$function$
;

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
              AND a."submissionId" =p_submission_id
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
              AND a."submissionId" =p_submission_id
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
              AND a."submissionId" =p_submission_id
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
    d.prev_status IS NOT NULL
    AND d.status = d.prev_status
    AND d."sourceType" = d.prev_source_type
    AND d."workflowLevelId" IS NOT DISTINCT FROM d.prev_workflow_level
    AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
)
AND NOT
(
    d.prev_status IS NOT NULL
    AND d.status = 'approved'
    AND d.prev_status = 'esign-completed'
)
AND NOT
(
    d.prev_status IS NOT NULL
    AND d.status = 'approved'
    AND d.prev_status = 'approved'
    AND d."sourceType" = 'approval'
    AND d.prev_source_type = 'subset'
    AND d."workflowLevelId" IS NOT DISTINCT FROM d.prev_workflow_level
	AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
)
ORDER BY
    d."updatedAt",
    d."sourceId";
$function$
;


-- V__ Remove obsolete notification template types and templates
-- Description: Removes deprecated notification template types and their associated templates.
--              Deletes child records from notificationTemplates before deleting
--              the corresponding records from notificationTemplateTypes.

DELETE FROM notifications."notificationTemplates" nt
USING notifications."notificationTemplateTypes" ntt
WHERE nt."templateTypeId" = ntt.id
  AND ntt.code IN (
    'rfp_approved',
    'vendor_invited',
    'vendor_invitation_expired',
    'vendor_clarification',
    'proposal_resubmitted',
    'evaluation_assigned',
    'evaluation_completed',
    'evaluation_refer_back',
    'final_approval_assigned',
    'contract_created'
  );


DELETE FROM notifications."notificationTemplateTypes"
WHERE code IN (
    'rfp_approved',
    'vendor_invited',
    'vendor_invitation_expired',
    'vendor_clarification',
    'proposal_resubmitted',
    'evaluation_assigned',
    'evaluation_completed',
    'evaluation_refer_back',
    'final_approval_assigned',
    'contract_created'
);

--------------------------------------------------------------------------------
-- ORIGINAL: V134__evaluation_final_award_escalation_template.sql  (Flyway V134)
--------------------------------------------------------------------------------

-- ==========================================================
-- Final award escalation notification template
-- (evaluation_final_award_escalation)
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
    'Evaluation Final Award Escalation',
    'evaluation_final_award_escalation',
    'Sent to final eval approvers when a tenant admin manually escalates award selection.',
    '"{{rfp_name}}", "{{rfp_number}}", "{{action_link}}", "{{message}}", "{{escalation_reason}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{rfp_name}}", "{{rfp_number}}", "{{action_link}}", "{{message}}", "{{escalation_reason}}"'
WHERE code = 'evaluation_final_award_escalation';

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
        'evaluation_final_award_escalation',
        'Evaluation Final Award Escalation Default Template',
        'Final Award Escalation — {{rfp_name}}',
        $html$<div><span style="font-size: 14px;">Dear Approver,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Final award selection for RFP {{rfp_name}} ({{rfp_number}}) has been escalated for your attention.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{escalation_reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please review and take action using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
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

--------------------------------------------------------------------------------
-- ORIGINAL: V135__rfp_proposal_history_changes.sql  (Flyway V135)
--------------------------------------------------------------------------------

-- DROP FUNCTION workflow.get_rfp_submission_approval_history(uuid);

CREATE OR REPLACE FUNCTION workflow.get_rfp_submission_approval_history(p_submission_id uuid)
 RETURNS TABLE("sourceId" uuid, status character varying, "userName" character varying, "userEmail" character varying, "updatedAt" timestamp with time zone, "Department" character varying, "Role" character varying, "Vendor" character varying, comments text, "workflowLevelId" uuid, "isProposalEvaluation" boolean)
 LANGUAGE sql
 STABLE
AS $function$

  -- Timeline of RFP publish + proposal-evaluation approvals.
  -- history  = one row per action (rank 1 per source/status/time)
  -- deduped  = LAG vs previous row in the same evaluation flag
  -- Final WHERE never hides a row whose LAG is NULL (first event in that partition).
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
            CASE
                WHEN x."delegateUserId" IS NOT NULL
                    THEN concat(x."userName", ' onbehalf ', x."onbehalfName")
                WHEN x."isCompleteStep" IS TRUE
                    THEN concat(x."userName", ' Acted As Admin')
                ELSE x."userName"
            END AS "userName",
            CASE
                WHEN x."delegateUserId" IS NOT NULL
                    THEN concat(x."userEmail", ' onbehalf ', x."onbehalfEmail")
                ELSE x."userEmail"
            END AS "userEmail",
            x."updatedAt",
            x."Department",
            CASE
                WHEN x.status IN ('witness esign-initiated', 'witness esign-completed')
                    THEN 'Witness'
                WHEN x."delegateUserId" IS NOT NULL
                    THEN 'Delegated'
                ELSE x."Role"
            END AS "Role",
            x."Vendor",
            x.comments,
            x."esignInitiatedAt",
            x."esignCompletedAt",
            x."witnessSignInitiatedAt",
            x."witnessSignCompletedAt",
            x."witnessName",
            x."witnessEmail",
            -- Same source can appear in more than one UNION arm (e.g. status mapping).
            -- Keep a single row per source + status + timestamp.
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
            -- Parent approval — non-eSign (approved / rejected / referback)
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
                         AND a."esignCompletedAt" IS NOT NULL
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
                up.email AS "onbehalfEmail",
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
            LEFT JOIN "userAccess"."userProfiles" up
                ON up.id = a."userId"
            WHERE a."sourceType" = 'approval'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."rfpSubmissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NULL
              AND a."actionAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Parent approval — eSign (timestamp comes from esign / witness columns)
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
                         AND a."esignCompletedAt" IS NOT NULL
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
                         AND a."esignCompletedAt" IS NOT NULL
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
                up.email AS "onbehalfEmail",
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
            LEFT JOIN "userAccess"."userProfiles" up
                ON up.id = a."userId"
            WHERE a."sourceType" = 'approval'
              AND a."approvalStatus" IN ('esign-initiated', 'approved')
              AND a."rfpSubmissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Majority subset — non-eSign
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
                         AND a."esignCompletedAt" IS NOT NULL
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
                up.email AS "onbehalfEmail",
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
            LEFT JOIN "userAccess"."userProfiles" up
                ON up.id = a."userId"
            WHERE a."sourceType" = 'subset'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."rfpSubmissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NULL
              AND a."actionAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Majority subset — eSign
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
                         AND a."esignCompletedAt" IS NOT NULL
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
                         AND a."esignCompletedAt" IS NOT NULL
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
                up.email AS "onbehalfEmail",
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
            LEFT JOIN "userAccess"."userProfiles" up
                ON up.id = a."userId"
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
    -- prev_* is NULL for the first row of each isProposalEvaluation partition.
    -- Never treat that NULL as a duplicate / e-sign / majority match
    -- (SQL: NULL = 'approved' is UNKNOWN; WHERE NOT UNKNOWN drops the row).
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
        LAG(h."sourceType") OVER wnd AS prev_source_type,
		LAG(h."updatedAt") OVER wnd AS prev_updated_at
    FROM history h
    WINDOW wnd AS
    (
        -- Publish (false) and proposal-evaluation (true) are separate timelines.
        -- Do not let a publish event become LAG for an evaluation event.
        PARTITION BY h."isProposalEvaluation"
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
    d.prev_status IS NOT NULL
    AND d.status = d.prev_status
    AND d."sourceType" = d.prev_source_type
    AND d."workflowLevelId" IS NOT DISTINCT FROM d.prev_workflow_level
    AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
    AND NOT
    (
        d."sourceType" = 'approval'
        AND d.status = 'referback'
        AND d."updatedAt" IS DISTINCT FROM d.prev_updated_at
    )
)
AND NOT
(
    d.prev_status IS NOT NULL
    AND d.status = 'approved'
    AND d.prev_status = 'esign-completed'
)
AND NOT
(
    d.prev_status IS NOT NULL
    AND d.status = 'approved'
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
              AND a."submissionId" =p_submission_id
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
              AND a."submissionId" =p_submission_id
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
              AND a."submissionId" =p_submission_id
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
        LAG(h."sourceType") OVER wnd AS prev_source_type,
		LAG(h."updatedAt") OVER wnd AS prev_updated_at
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
    d.prev_status IS NOT NULL
    AND d.status = d.prev_status
    AND d."sourceType" = d.prev_source_type
    AND d."workflowLevelId" IS NOT DISTINCT FROM d.prev_workflow_level
    AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
    AND NOT
    (
        d."sourceType" = 'approval'
        AND d.status = 'referback'
        AND d."updatedAt" IS DISTINCT FROM d.prev_updated_at
    )
)
AND NOT
(
    d.prev_status IS NOT NULL
    AND d.status = 'approved'
    AND d.prev_status = 'esign-completed'
)
AND NOT
(
    d.prev_status IS NOT NULL
    AND d.status = 'approved'
    AND d.prev_status = 'approved'
    AND d."sourceType" = 'approval'
    AND d.prev_source_type = 'subset'
    AND d."workflowLevelId" IS NOT DISTINCT FROM d.prev_workflow_level
    AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
)
ORDER BY
    d."updatedAt",
    d."sourceId";
$function$
;


DROP FUNCTION forms.get_proposal_evaluation_approval_audit_history(uuid);

CREATE OR REPLACE FUNCTION forms.get_proposal_evaluation_approval_audit_history(p_source_id uuid)
 RETURNS TABLE("sourceId" uuid, "evaluationNumber" character varying, "rfpSubmissionId" uuid, "proposalSubmissionId" uuid, "submissionApprovalId" uuid, status character varying, recommendation character varying, comments text, "actionType" character varying,"Role" character varying, "userName" character varying, "userEmail" character varying, "updatedAt" timestamp with time zone, "historyAt" timestamp with time zone, "Vendor" character varying, "submittedAt" timestamp with time zone, "completedAt" timestamp with time zone, "evaluationDate" timestamp with time zone)
 LANGUAGE sql
 STABLE
AS $function$
    WITH history AS
    (
        SELECT
            a."sourceId",
            a."evaluationNumber",
            a."rfpSubmissionId",
            a."proposalSubmissionId",
            a."submissionApprovalId",
            a.status::varchar AS status,
            a.recommendation::varchar AS recommendation,
            a.comments,
            a."actionType",
			r."name" as "Role",
            a."userName",
            a."userEmail",
            a."updatedAt",
            a."historyAt",
            o."organisationName" AS "Vendor",
            a."submittedAt",
            a."completedAt",
            a."evaluationDate"
        FROM forms."proposalEvaluationApprovalHistory" a
        LEFT JOIN master.organisations o
            ON o.id = a."vendorId"
		LEFT JOIN workflow."submissionApprovals" sa on sa.id =a."submissionApprovalId" 
		left join "userAccess".roles r on r.id=sa."roleId" 
        WHERE a.status not in ('pending','upcoming') and
        a."proposalSubmissionId" = p_source_id
    ),
    deduped AS
    (
        SELECT
            h.*,
            LAG(h.status) OVER
            (
                PARTITION BY h."sourceId"
                ORDER BY h."historyAt", h."updatedAt"
            ) AS prev_status,
            LAG(h."userEmail") OVER
            (
                PARTITION BY h."sourceId"
                ORDER BY h."historyAt", h."updatedAt"
            ) AS prev_user_email
        FROM history h
    )
    SELECT
        d."sourceId",
        d."evaluationNumber",
        d."rfpSubmissionId",
        d."proposalSubmissionId",
        d."submissionApprovalId",
        d.status,
        d.recommendation,
        d.comments,
        d."actionType",
		d."Role",
        d."userName",
        d."userEmail",
        d."updatedAt",
        d."historyAt",
        d."Vendor",
        d."submittedAt",
        d."completedAt",
        d."evaluationDate"
    FROM deduped d
    WHERE NOT
    (
        d.status IS NOT DISTINCT FROM d.prev_status
        AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
    )
    ORDER BY
        d."historyAt",
        d."updatedAt";
$function$
;
