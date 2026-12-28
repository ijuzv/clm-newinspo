-- V12__history_vendor_esign.sql-- Theme: History, notifications v2, vendor perms, e-sign-- Original Flyway range: V72 through V79 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V72__workflow_history_change_fix.sql  (Flyway V72)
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
            case when x."delegateUserId" is not null then concat(x."userName",' onbehalf ',x."onbehalfName")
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
			x."onbehalfName" 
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
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName"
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
              AND a."groupApprovalResolution" = 'anyone'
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
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName"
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
              AND a."groupApprovalResolution" = 'anyone'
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
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName"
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
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName"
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
ORDER BY
    d."updatedAt",
    d."sourceId";
$function$;

--------------------------------------------------------------------------------
-- ORIGINAL: V73__notification_architecture_v2.sql  (Flyway V73)
--------------------------------------------------------------------------------

-- ==========================================================
-- Flyway Migration V73: Notification Architecture V2
-- Adds notificationEvents, notificationChannelPolicies, tenantBranding, and extends notificationTemplates
-- ==========================================================

CREATE SCHEMA IF NOT EXISTS "notifications";

-- ==========================================================
-- 1. Catalog of Notification Domain Events
-- ==========================================================
CREATE TABLE IF NOT EXISTS "notifications"."notificationEvents" (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    code VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(50) NOT NULL,
    description TEXT,
    "defaultChannels" VARCHAR(50)[] NOT NULL DEFAULT '{"email","in_app"}',
    "supportedRecipients" VARCHAR(50)[] NOT NULL DEFAULT '{"owner","approver"}',
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================================
-- 2. Tenant Channel Policy Matrix (enabled channels per event)
-- ==========================================================
CREATE TABLE IF NOT EXISTS "notifications"."notificationChannelPolicies" (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "eventCode" VARCHAR(100) NOT NULL,
    channel VARCHAR(50) NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
    priority VARCHAR(20) NOT NULL DEFAULT 'normal',
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_notification_channel_policy UNIQUE ("eventCode", channel)
);

-- ==========================================================
-- 3. Independent Tenant Email Branding
-- ==========================================================
CREATE TABLE IF NOT EXISTS "notifications"."tenantBranding" (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "logoUrl" TEXT,
    "primaryColor" VARCHAR(20) DEFAULT '#1E40AF',
    "companyName" VARCHAR(255) NOT NULL DEFAULT 'CLM System',
    "headerHtml" TEXT,
    "footerHtml" TEXT,
    "replyToEmail" VARCHAR(255),
    "senderName" VARCHAR(255) DEFAULT 'CLM System Notifications',
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================================
-- 4. Extend existing notificationTemplates table
-- ==========================================================
ALTER TABLE "notifications"."notificationTemplates"
ADD COLUMN IF NOT EXISTS "actionLabel" VARCHAR(255),
ADD COLUMN IF NOT EXISTS "actionUrlPattern" TEXT,
ADD COLUMN IF NOT EXISTS "eventCode" VARCHAR(100);

-- ==========================================================
-- Seed Core Domain Events
-- ==========================================================
INSERT INTO "notifications"."notificationEvents" (code, name, category, description, "defaultChannels", "supportedRecipients")
VALUES 
    ('contract.submitted', 'Contract Submitted', 'contract', 'Triggered when a contract form is submitted', '{"email","in_app"}', '{"owner","approver"}'),
    ('workflow.assigned', 'Workflow Step Assigned', 'workflow', 'Triggered when a workflow step requires approval', '{"email","in_app","push"}', '{"approver"}'),
    ('workflow.approved', 'Workflow Step Approved', 'workflow', 'Triggered when a workflow step is approved', '{"email","in_app"}', '{"owner"}'),
    ('workflow.rejected', 'Workflow Step Rejected', 'workflow', 'Triggered when a workflow step is rejected', '{"email","in_app"}', '{"owner"}'),
    ('esign.invite', 'E-Signature Invite Sent', 'esign', 'Triggered when e-signature process is initiated', '{"email"}', '{"signer"}'),
    ('contract.expiring', 'Contract Expiration Warning', 'contract', 'Triggered prior to contract expiration date', '{"email","in_app"}', '{"owner","legal"}')
ON CONFLICT (code) DO NOTHING;

--------------------------------------------------------------------------------
-- ORIGINAL: V74__vendor_role_permissions.sql  (Flyway V74)
--------------------------------------------------------------------------------

-- ============================================================
-- Seed Vendor Role
-- ============================================================

INSERT INTO "userAccess"."roles"
(
    name,
    code,
    description
)
SELECT
    'Vendor',
    'vendor',
    'Role managed for vendor rfp and proposals'
WHERE NOT EXISTS
(
    SELECT 1
    FROM "userAccess"."roles"
    WHERE code = 'vendor'
);


ALTER TABLE "userAccess"."roles"
ADD COLUMN IF NOT EXISTS "isSystemRole" BOOLEAN NOT NULL DEFAULT FALSE;

-- ============================================================
-- Seed RFP Components
-- ============================================================

INSERT INTO "userAccess"."components"
(
    "moduleId",
    name,
    code,
    description
)
SELECT
    m.id,
    v.name,
    v.code,
    v.description
FROM "userAccess".modules m
CROSS JOIN (
    VALUES
        (
            'View RFP My Request Tab',
            'view_rfp_my_request_tab',
            'View my requests RFPs'
        ),
        (
            'View RFP Team Request Tab',
            'view_rfp_team_request_tab',
            'View team requests RFPs'
        ),
        (
            'View RFP Approve List Tab',
            'view_rfp_approve_list_tab',
            'View pending approvals RFPs'
        ),
        (
            'View RFP Approved List Tab',
            'view_rfp_approved_list_tab',
            'View approved contracts RFPs'
        )
) AS v(name, code, description)
WHERE m.code = 'rfp_management'
ON CONFLICT (code) DO NOTHING;


-- ============================================================
-- Seed Vendor Role Permissions
-- ============================================================

INSERT INTO "userAccess"."rolePermissions"
(
    "roleId",
    "moduleId",
    "componentId"
)
SELECT
    r.id AS "roleId",
    m.id AS "moduleId",
    c.id AS "componentId"
FROM "userAccess".roles r
INNER JOIN "userAccess".modules m
    ON m.code = 'rfp_management'
INNER JOIN "userAccess".components c
    ON c."moduleId" = m.id
WHERE r.code = 'vendor'
  AND c.code IN
  (
      'add_rfp_page',
      'view_rfp_page',
      'view_rfp_my_request_tab',
      'view_rfp_team_request_tab',
      'view_rfp_approve_list_tab',
      'view_rfp_approved_list_tab'
  )
  AND NOT EXISTS
  (
      SELECT 1
      FROM "userAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id
        AND rp."moduleId" = m.id
        AND rp."componentId" = c.id
  );

  
-- ============================================================
-- Seed Form Types
-- ============================================================

INSERT INTO forms."formTypes"
(
    name,
    code,
    description
)
SELECT
    'RFP',
    'rfp',
    'RFP Forms'
WHERE NOT EXISTS (
    SELECT 1
    FROM forms."formTypes"
    WHERE code = 'rfp'
);

INSERT INTO forms."formTypes"
(
    name,
    code,
    description
)
SELECT
    'Proposals',
    'proposals',
    'Proposal Forms'
WHERE NOT EXISTS (
    SELECT 1
    FROM forms."formTypes"
    WHERE code = 'proposals'
);

INSERT INTO forms."formTypes"
(
    name,
    code,
    description
)
SELECT
    'Evoluation',
    'evoluation',
    'Evoluation Forms'
WHERE NOT EXISTS (
    SELECT 1
    FROM forms."formTypes"
    WHERE code = 'evoluation'
);


-- ============================================================
-- Add formTypeId to submissionApprovals
-- ============================================================

ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "formTypeId" UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_submission_approvals_form_type'
    ) THEN
        ALTER TABLE workflow."submissionApprovals"
            ADD CONSTRAINT fk_submission_approvals_form_type
            FOREIGN KEY ("formTypeId")
            REFERENCES forms."formTypes"(id)
            ON UPDATE CASCADE
            ON DELETE RESTRICT;
    END IF;
END $$;

ALTER TABLE workflow."submissionApprovals"
DROP CONSTRAINT IF EXISTS fk_submission_approvals_submission_id;

ALTER TABLE workflow."submissionApprovals"
DROP CONSTRAINT IF EXISTS "submissionApprovals_approvalStatus_check";

ALTER TABLE workflow."submissionApprovals"
ADD CONSTRAINT "submissionApprovals_approvalStatus_check"
CHECK (
    "approvalStatus"::text = ANY (
        ARRAY[
            'pending'::character varying,
            'upcoming'::character varying,
            'approved'::character varying,
            'rejected'::character varying,
            'referback'::character varying,
            'esign-initiated'::character varying,
            'skipped'::character varying
        ]::text[]
    )
);


-- Platform + vendor logos: FK to forms.fileAttachments.

-- ============================================================
-- admin.platformSettings.logoId
-- ============================================================

ALTER TABLE admin."platformSettings"
    ADD COLUMN IF NOT EXISTS "logoId" UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_platform_settings_logo'
    ) THEN
        ALTER TABLE admin."platformSettings"
            ADD CONSTRAINT fk_platform_settings_logo
            FOREIGN KEY ("logoId")
            REFERENCES forms."fileAttachments" (id)
            ON UPDATE NO ACTION
            ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_platform_settings_logo
    ON admin."platformSettings" ("logoId");

-- ============================================================
-- master.organisations: logoUrl → logoId
-- ============================================================

ALTER TABLE master.organisations
    ADD COLUMN IF NOT EXISTS "logoId" UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_organisations_logo'
    ) THEN
        ALTER TABLE master.organisations
            ADD CONSTRAINT fk_organisations_logo
            FOREIGN KEY ("logoId")
            REFERENCES forms."fileAttachments" (id)
            ON UPDATE NO ACTION
            ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_organisations_logo
    ON master.organisations ("logoId");

ALTER TABLE master.organisations
    DROP COLUMN IF EXISTS "logoUrl";


-- ==========================================================
-- linkedContractDetails + cancel/amend repository permissions
-- ==========================================================

CREATE TABLE IF NOT EXISTS contracts."linkedContractDetails"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "contractDetailId"       UUID NOT NULL,

    "contractName"           VARCHAR(250) NOT NULL,
    "contractCode"           VARCHAR(250) NOT NULL,

    "submissionRefId"        UUID NOT NULL,
    "vendorId"               UUID NOT NULL,

    "formSubmissionCode"     VARCHAR(250),

    "budgetCurrency"         VARCHAR(3),
    "budgetValue"            NUMERIC(12,2),

    "contractStartDate"      DATE,
    "contractEndDate"        DATE,

    "departmentId"           UUID,

    "requestorName"          VARCHAR(100),
    "requestorEmail"         VARCHAR(100),

    status                   contracts.contract_status
                             NOT NULL DEFAULT 'active',

    "isActive"               BOOLEAN NOT NULL DEFAULT TRUE,

    "createdAt"              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt"              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "createdBy"              UUID,
    "updatedBy"              UUID,

    CONSTRAINT fk_linked_contract_parent
        FOREIGN KEY ("contractDetailId")
        REFERENCES contracts."contractDetails"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_linked_contract_submission
        FOREIGN KEY ("submissionRefId")
        REFERENCES forms."formSubmissions"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_linked_contract_vendor
        FOREIGN KEY ("vendorId")
        REFERENCES master.organisations(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_linked_contract_department
        FOREIGN KEY ("departmentId")
        REFERENCES "userAccess".departments(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_linked_contract_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_linked_contract_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_linked_contract_submission
    ON contracts."linkedContractDetails" ("submissionRefId");

CREATE INDEX IF NOT EXISTS idx_linked_contract_parent
    ON contracts."linkedContractDetails" ("contractDetailId");

CREATE INDEX IF NOT EXISTS idx_linked_contract_status
    ON contracts."linkedContractDetails" (status);

CREATE INDEX IF NOT EXISTS idx_linked_contract_vendor
    ON contracts."linkedContractDetails" ("vendorId");

CREATE INDEX IF NOT EXISTS idx_linked_contract_isactive
    ON contracts."linkedContractDetails" ("isActive");

CREATE INDEX IF NOT EXISTS idx_linked_contract_dates
    ON contracts."linkedContractDetails" ("contractStartDate", "contractEndDate");

-- amended already added in V70; keep idempotent
ALTER TYPE contracts.contract_status
    ADD VALUE IF NOT EXISTS 'amended';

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
        ('Cancel Contract Repository', 'cancel_contract_repository_page', 'Cancel contracts in the repository', 3),
        ('Amend Contract Repository', 'amend_contract_repository_page', 'Amend contracts in the repository', 4)
) AS v(name, code, description, ord)
WHERE m.code = 'contract_repository'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess".components c
      WHERE c.code = v.code
  );

INSERT INTO "userAccess"."rolePermissions"
(
    "roleId",
    "moduleId",
    "componentId"
)
SELECT
    r.id,
    m.id,
    c.id
FROM "userAccess".roles r
JOIN "userAccess".modules m ON m.code = 'contract_repository'
JOIN "userAccess".components c ON c."moduleId" = m.id
    AND c.code IN (
        'cancel_contract_repository_page',
        'amend_contract_repository_page'
    )
WHERE r.code = 'admin'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id
        AND rp."moduleId" = m.id
        AND rp."componentId" = c.id
  );

--------------------------------------------------------------------------------
-- ORIGINAL: V75__restore_submission_approvals_fk.sql  (Flyway V75)
--------------------------------------------------------------------------------

-- ============================================================
-- Restore workflow.submissionApprovals → forms.formSubmissions FK
-- (may be missing if an earlier V74 dropped it)
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_submission_approvals_submission_id'
    ) THEN
        ALTER TABLE workflow."submissionApprovals"
            ADD CONSTRAINT fk_submission_approvals_submission_id
            FOREIGN KEY ("submissionId")
            REFERENCES forms."formSubmissions"(id)
            ON DELETE CASCADE
            ON UPDATE NO ACTION;
    END IF;
END $$;

--------------------------------------------------------------------------------
-- ORIGINAL: V76__admin_seed.sql  (Flyway V76)
--------------------------------------------------------------------------------

-- ============================================================
-- Seed admin platform settings, cron jobs, module prefixes
-- Create + seed scheduled triggers
-- ============================================================

INSERT INTO admin."platformSettings"
(
    "platformTheme",
    language,
    "timeZone",
    "dateFormat",
    "timeFormat",
    "isActive"
)
SELECT
    'system'::admin.platform_theme,
    'en',
    'Asia/Kolkata',
    'DD/MM/YYYY',
    'HH:mm',
    TRUE
WHERE NOT EXISTS (
    SELECT 1 FROM admin."platformSettings" WHERE "isActive" = TRUE
);

INSERT INTO admin."cronJobs"
(
    "jobName",
    description,
    "scheduleFrequency",
    "scheduleUnit",
    "isActive"
)
SELECT v."jobName", v.description, v."scheduleFrequency", v."scheduleUnit", TRUE
FROM (
    VALUES
        (
            'oracle-fusion-sync',
            'Poll Oracle Fusion on a configurable interval.',
            'mins'::admin.schedule_frequency,
            15
        ),
        (
            'sla-auto-approve',
            'Auto-approve approvals that have exceeded SLA.',
            'mins'::admin.schedule_frequency,
            5
        ),
        (
            'sla-escalate',
            'Escalate overdue approvals per workflow SLA rules.',
            'mins'::admin.schedule_frequency,
            5
        ),
        (
            'delegate-mappings-expire',
            'Expire dated delegation mappings.',
            'hours'::admin.schedule_frequency,
            1
        ),
        (
            'contract-repository-expire',
            'Mark expired contracts in the repository.',
            'daily'::admin.schedule_frequency,
            1
        )
) AS v("jobName", description, "scheduleFrequency", "scheduleUnit")
WHERE NOT EXISTS (
    SELECT 1
    FROM admin."cronJobs" c
    WHERE c."jobName" = v."jobName"
);

INSERT INTO admin."modulePrefixSettings"
(
    module,
    "systemPrefix",
    "organizationPrefix",
    "codePart",
    "sequenceStart",
    "sequenceCode",
    "timestampFormat",
    "lastGeneratedCode",
    "isActive"
)
SELECT
    v.module,
    v."systemPrefix",
    v."organizationPrefix",
    v."codePart",
    v."sequenceStart",
    v."sequenceCode",
    v."timestampFormat",
    v."lastGeneratedCode",
    TRUE
FROM (
    VALUES
        (
            'contracts',
            'CTR',
            'ACNE',
            'sequence'::admin.code_part,
            1,
            '0000',
            'YYYYMMDD',
            NULL::varchar
        ),
        (
            'rfp',
            'RFP',
            'ACNE',
            'sequence'::admin.code_part,
            1,
            '0000',
            'YYYYMMDD',
            NULL::varchar
        ),
        (
            'proposals',
            'PRP',
            'ACNE',
            'timestamp'::admin.code_part,
            1,
            '0000',
            'YYYYMM',
            NULL::varchar
        )
) AS v(
    module,
    "systemPrefix",
    "organizationPrefix",
    "codePart",
    "sequenceStart",
    "sequenceCode",
    "timestampFormat",
    "lastGeneratedCode"
)
WHERE NOT EXISTS (
    SELECT 1
    FROM admin."modulePrefixSettings" m
    WHERE m.module = v.module
);

-- ============================================================
-- Generic scheduled triggers (tenant-wide rules)
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'trigger_offset_direction'
          AND n.nspname = 'admin'
    ) THEN
        CREATE TYPE admin.trigger_offset_direction AS ENUM (
            'before',
            'after'
        );
    END IF;
END
$$;

CREATE TABLE IF NOT EXISTS admin."scheduledTriggers"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "triggerType" VARCHAR(50) NOT NULL,

    "entityType" VARCHAR(50) NOT NULL,

    "offsetDays" INT NOT NULL DEFAULT 0,

    "offsetDirection" admin.trigger_offset_direction NOT NULL DEFAULT 'before',

    "anchorField" VARCHAR(50) NOT NULL,

    action VARCHAR(50) NOT NULL,

    payload JSONB,

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,

    "createdBy" UUID,

    "updatedBy" UUID,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scheduled_triggers_active
    ON admin."scheduledTriggers" ("isActive");

CREATE INDEX IF NOT EXISTS idx_scheduled_triggers_type_action
    ON admin."scheduledTriggers" ("triggerType", action);

INSERT INTO admin."scheduledTriggers"
(
    "triggerType",
    "entityType",
    "offsetDays",
    "offsetDirection",
    "anchorField",
    action,
    "isActive"
)
SELECT
    'contract_renewal',
    'contract',
    6,
    'before'::admin.trigger_offset_direction,
    'contractEndDate',
    'show_renewal_button',
    TRUE
WHERE NOT EXISTS (
    SELECT 1
    FROM admin."scheduledTriggers" t
    WHERE t."triggerType" = 'contract_renewal'
      AND t.action = 'show_renewal_button'
      AND t."isActive" = TRUE
);

--------------------------------------------------------------------------------
-- ORIGINAL: V77__file_attachments_platform_logo.sql  (Flyway V77)
--------------------------------------------------------------------------------

-- fileAttachments: platform logo values + Prisma enums for sourceType/kind
-- workflow.workflowSetups.formTypeId

-- ============================================================
-- forms.fileAttachments → native enums (matches schema.prisma)
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'file_attachment_source_type'
          AND n.nspname = 'forms'
    ) THEN
        CREATE TYPE forms.file_attachment_source_type AS ENUM (
            'logo',
            'form_submission',
            'user_profile',
            'platform_settings'
        );
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'file_attachment_kind'
          AND n.nspname = 'forms'
    ) THEN
        CREATE TYPE forms.file_attachment_kind AS ENUM (
            'msa',
            'msa_generated',
            'signed',
            'avatar',
            'field',
            'document',
            'logo'
        );
    END IF;
END
$$;

ALTER TABLE forms."fileAttachments"
    DROP CONSTRAINT IF EXISTS chk_file_attachments_source_type;

ALTER TABLE forms."fileAttachments"
    DROP CONSTRAINT IF EXISTS chk_file_attachments_kind;

ALTER TABLE forms."fileAttachments"
    ALTER COLUMN "sourceType"
        TYPE forms.file_attachment_source_type
        USING "sourceType"::forms.file_attachment_source_type;

ALTER TABLE forms."fileAttachments"
    ALTER COLUMN kind
        TYPE forms.file_attachment_kind
        USING kind::forms.file_attachment_kind;

-- ============================================================
-- workflow.workflowSetups.formTypeId
-- ============================================================

ALTER TABLE workflow."workflowSetups"
    ADD COLUMN IF NOT EXISTS "formTypeId" UUID;

UPDATE workflow."workflowSetups" ws
SET "formTypeId" = ft."formTypeId"
FROM forms."formTemplates" ft
WHERE ws."formTemplateId" = ft.id
  AND ws."formTypeId" IS NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_workflow_setups_form_type'
    ) THEN
        ALTER TABLE workflow."workflowSetups"
            ADD CONSTRAINT fk_workflow_setups_form_type
            FOREIGN KEY ("formTypeId")
            REFERENCES forms."formTypes"(id)
            ON UPDATE CASCADE
            ON DELETE RESTRICT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_workflow_setups_form_type
    ON workflow."workflowSetups" ("formTypeId");

--------------------------------------------------------------------------------
-- ORIGINAL: V78__esign_update.sql  (Flyway V78)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: eSign Initiated list (V57 pending-approval pattern)
-- Purpose  :
--   View   : reports."esignInitiatedSubmissionSummaryView" — parent +
--            subset rows with status = esign-initiated (explicit columns).
--   Function: admin sees all from view; others via submissionId IN
--            (Direct, Delegate via delegateUserMapping, Role only,
--             Delegate Role only, Role+Dept, Delegate Role+Dept).
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_esign_initiated_submissions_summary_by_email(
    VARCHAR,
    DATE,
    DATE,
    VARCHAR,
    DECIMAL,
    VARCHAR,
    VARCHAR,
    INT,
    INT
);

DROP VIEW IF EXISTS reports."esignInitiatedSubmissionSummaryView";

CREATE OR REPLACE VIEW reports."esignInitiatedSubmissionSummaryView" AS
SELECT
    u.*
FROM
(
    -----------------------------------------------------------------------
    -- Parent (anyone / single)
    -----------------------------------------------------------------------
    SELECT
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
        sa."approvalStatus",
        sa."roleId",
        up.email AS "userEmail"
    FROM reports."myRequestsSubmissionSummaryView" s
    INNER JOIN workflow."submissionApprovals" sa
        ON sa."submissionId" = s."submissionId"
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = COALESCE(sa."delegateUserId", sa."userId")
    WHERE sa."approvalStatus" = 'esign-initiated'

    UNION ALL

    -----------------------------------------------------------------------
    -- Subset (everyone / majority)
    -----------------------------------------------------------------------
    SELECT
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
        sas."approvalStatus",
        sas."roleId",
        up.email AS "userEmail"
    FROM reports."myRequestsSubmissionSummaryView" s
    INNER JOIN workflow."submissionApprovalsSubset" sas
        ON sas."submissionId" = s."submissionId"
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = COALESCE(sas."delegateUserId", sas."userId")
    WHERE sas."approvalStatus" = 'esign-initiated'
      AND sas."isActive" = TRUE
) u;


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

    v."submissionId" IN
    (
        -------------------------------------------------------------------
        -- Direct Approver (anyone / single)
        -------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."userId"
        WHERE sa."approvalStatus" = 'esign-initiated'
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
            ON dum."userId" = sa."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'esign-initiated'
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
        WHERE sas."approvalStatus" = 'esign-initiated'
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
            ON dum."userId" = um."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sas."approvalStatus" = 'esign-initiated'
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
        WHERE sas."approvalStatus" = 'esign-initiated'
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
            ON dum."userId" = um."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sas."approvalStatus" = 'esign-initiated'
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
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V79__rename_evoluation_form_type.sql  (Flyway V79)
--------------------------------------------------------------------------------

-- Fix V74 typo: Evoluation → Evaluation. Same row id so existing templates stay linked.
UPDATE forms."formTypes"
SET
    name = 'Evaluation',
    code = 'evaluation',
    description = 'Evaluation Forms'
WHERE code = 'evoluation';
