-- ==========================================================
-- Reorder / reshape userAccess features & modules
-- Modules are updated first; features deleted last (FK-safe).
-- ==========================================================

-- ----------------------------------------------------------
-- 1) Features: insert new rows
-- ----------------------------------------------------------

INSERT INTO "userAccess".features
(
    name,
    code,
    "isActive",
    "order"
)
SELECT
    v.name,
    v.code,
    v."isActive",
    v."order"
FROM
(
    VALUES
        ('Finance', 'finance', TRUE, 4),
        ('AI', 'ai', TRUE, 5),
        ('Vendor', 'vendor', TRUE, 6),
        ('Customization', 'customization', TRUE, 7)
) AS v(name, code, "isActive", "order")
WHERE NOT EXISTS
(
    SELECT 1
    FROM "userAccess".features f
    WHERE f.code = v.code
);

-- Ensure order / active on new features if they already existed
UPDATE "userAccess".features
SET
    name = v.name,
    "isActive" = v."isActive",
    "order" = v."order",
    "updatedAt" = NOW()
FROM
(
    VALUES
        ('Finance', 'finance', TRUE, 4),
        ('AI', 'ai', TRUE, 5),
        ('Vendor', 'vendor', TRUE, 6),
        ('Customization', 'customization', TRUE, 7)
) AS v(name, code, "isActive", "order")
WHERE "userAccess".features.code = v.code;

-- ----------------------------------------------------------
-- 2) Features: order updates
-- ----------------------------------------------------------

UPDATE "userAccess".features
SET
    "order" = 3,
    "updatedAt" = NOW()
WHERE code = 'contract_management';

UPDATE "userAccess".features
SET
    "order" = 8,
    "updatedAt" = NOW()
WHERE code = 'settings';

-- ----------------------------------------------------------
-- 3) Modules: renames / orders (before feature deletes)
-- ----------------------------------------------------------

-- Proposals → Proposals Management
UPDATE "userAccess".modules
SET
    name = 'Proposals Management',
    code = 'proposals_management',
    "updatedAt" = NOW()
WHERE code = 'proposals'
   OR lower(name) = lower('Proposals');

-- contract_finance → Contract Lifecycle (order 1)
UPDATE "userAccess".modules
SET
    name = 'Contract Lifecycle',
    code = 'contract_lifecycle',
    "order" = 1,
    "updatedAt" = NOW()
WHERE code = 'contract_finance';

-- contract_repository order = 2
UPDATE "userAccess".modules
SET
    "order" = 2,
    "updatedAt" = NOW()
WHERE code = 'contract_repository';

-- Existing contracts module → Finance feature (code already unique; update, do not insert)
UPDATE "userAccess".modules m
SET
    "featureId" = f.id,
    name = 'Contracts',
    description = COALESCE(m.description, 'Create, manage, approve, and track contracts.'),
    "order" = 1,
    "isActive" = TRUE,
    "updatedAt" = NOW()
FROM "userAccess".features f
WHERE m.code = 'contracts'
  AND f.code = 'finance';

-- Insert Contracts under Finance only if missing
INSERT INTO "userAccess".modules
(
    "featureId",
    name,
    code,
    description,
    "order",
    "isActive"
)
SELECT
    f.id,
    'Contracts',
    'contracts',
    'Create, manage, approve, and track contracts.',
    1,
    TRUE
FROM "userAccess".features f
WHERE f.code = 'finance'
  AND NOT EXISTS
(
    SELECT 1
    FROM "userAccess".modules m
    WHERE m.code = 'contracts'
);

-- Investment under Finance (inactive)
INSERT INTO "userAccess".modules
(
    "featureId",
    name,
    code,
    description,
    "order",
    "isActive"
)
SELECT
    f.id,
    'Investment',
    'investment',
    'Manage investment-related financial activities.',
    2,
    FALSE
FROM "userAccess".features f
WHERE f.code = 'finance'
  AND NOT EXISTS
(
    SELECT 1
    FROM "userAccess".modules m
    WHERE m.code = 'investment'
);

UPDATE "userAccess".modules m
SET
    "featureId" = f.id,
    name = 'Investment',
    description = COALESCE(m.description, 'Manage investment-related financial activities.'),
    "order" = 2,
    "isActive" = FALSE,
    "updatedAt" = NOW()
FROM "userAccess".features f
WHERE m.code = 'investment'
  AND f.code = 'finance';

-- Reimbursement under Finance (inactive)
INSERT INTO "userAccess".modules
(
    "featureId",
    name,
    code,
    description,
    "order",
    "isActive"
)
SELECT
    f.id,
    'Reimbursement',
    'reimbursement',
    'Manage reimbursement-related financial activities.',
    3,
    FALSE
FROM "userAccess".features f
WHERE f.code = 'finance'
  AND NOT EXISTS
(
    SELECT 1
    FROM "userAccess".modules m
    WHERE m.code = 'reimbursement'
);

UPDATE "userAccess".modules m
SET
    "featureId" = f.id,
    name = 'Reimbursement',
    description = COALESCE(m.description, 'Manage reimbursement-related financial activities.'),
    "order" = 3,
    "isActive" = FALSE,
    "updatedAt" = NOW()
FROM "userAccess".features f
WHERE m.code = 'reimbursement'
  AND f.code = 'finance';

-- ai_insights → AI feature, order 1
UPDATE "userAccess".modules m
SET
    "featureId" = f.id,
    "order" = 1,
    "updatedAt" = NOW()
FROM "userAccess".features f
WHERE m.code = 'ai_insights'
  AND f.code = 'ai';

-- Any remaining intelligence modules (e.g. ai_dashboard) → AI
UPDATE "userAccess".modules m
SET
    "featureId" = f.id,
    "updatedAt" = NOW()
FROM "userAccess".features f
WHERE f.code = 'ai'
  AND m."featureId" IN
(
    SELECT id
    FROM "userAccess".features
    WHERE code = 'intelligence'
)
  AND m.code <> 'ai_insights';

-- vendor_management → Vendor feature, order 1
UPDATE "userAccess".modules m
SET
    "featureId" = f.id,
    "order" = 1,
    "updatedAt" = NOW()
FROM "userAccess".features f
WHERE m.code = 'vendor_management'
  AND f.code = 'vendor';

-- vendor_feedbacks → Vendor feature, order 2
UPDATE "userAccess".modules m
SET
    "featureId" = f.id,
    "order" = 2,
    "updatedAt" = NOW()
FROM "userAccess".features f
WHERE m.code = 'vendor_feedbacks'
  AND f.code = 'vendor';

-- Customization: form_builder (1), workflow_builder (2), notification_builder (3)
UPDATE "userAccess".modules m
SET
    "featureId" = f.id,
    "order" = 1,
    "updatedAt" = NOW()
FROM "userAccess".features f
WHERE m.code = 'form_builder'
  AND f.code = 'customization';

UPDATE "userAccess".modules m
SET
    "featureId" = f.id,
    "order" = 2,
    "updatedAt" = NOW()
FROM "userAccess".features f
WHERE m.code = 'workflow_builder'
  AND f.code = 'customization';

UPDATE "userAccess".modules m
SET
    "featureId" = f.id,
    "order" = 3,
    "updatedAt" = NOW()
FROM "userAccess".features f
WHERE m.code = 'notification_builder'
  AND f.code = 'customization';

-- Settings module orders
UPDATE "userAccess".modules
SET
    "order" = 2,
    "updatedAt" = NOW()
WHERE code = 'configurations';

UPDATE "userAccess".modules
SET
    "order" = 3,
    "updatedAt" = NOW()
WHERE code = 'connectors';

-- ----------------------------------------------------------
-- 3b) Components: Configurations (platform / sync / settings / triggers)
--     Pattern mirrors user_management (View Tab + Add/Delete/Detailed Page)
-- ----------------------------------------------------------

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
CROSS JOIN
(
    VALUES
        -- Platform
        ('View Platform Tab', 'view_platform_tab', 'View platform configuration tab', 3),
        ('Add Platform Page', 'add_platform_page', 'Create platform configuration', 4),
        ('Delete Platform Page', 'delete_platform_page', 'Delete platform configuration', 5),
        ('Detailed Platform Page', 'detailed_platform_page', 'View platform configuration details', 6),

        -- Sync Jobs
        ('View Sync Jobs Tab', 'view_sync_jobs_tab', 'View sync jobs tab', 7),
        ('Add Sync Jobs Page', 'add_sync_jobs_page', 'Create sync jobs', 8),
        ('Delete Sync Jobs Page', 'delete_sync_jobs_page', 'Delete sync jobs', 9),
        ('Detailed Sync Jobs Page', 'detailed_sync_jobs_page', 'View sync job details', 10),

        -- Module Settings
        ('View Module Settings Tab', 'view_module_settings_tab', 'View module settings tab', 11),
        ('Add Module Settings Page', 'add_module_settings_page', 'Create module settings', 12),
        ('Delete Module Settings Page', 'delete_module_settings_page', 'Delete module settings', 13),
        ('Detailed Module Settings Page', 'detailed_module_settings_page', 'View module settings details', 14),

        -- Triggers
        ('View Triggers Tab', 'view_triggers_tab', 'View triggers tab', 15),
        ('Add Triggers Page', 'add_triggers_page', 'Create triggers', 16),
        ('Delete Triggers Page', 'delete_triggers_page', 'Delete triggers', 17),
        ('Detailed Triggers Page', 'detailed_triggers_page', 'View trigger details', 18)
) AS v(name, code, description, ord)
WHERE m.code = 'configurations'
  AND NOT EXISTS
(
    SELECT 1
    FROM "userAccess".components c
    WHERE c.code = v.code
);

-- ----------------------------------------------------------
-- 3c) Components: Connectors (esign + add/delete/detailed per tab)
-- ----------------------------------------------------------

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
CROSS JOIN
(
    VALUES
        -- Esign (new tab + pages)
        ('View Esign Tab', 'view_esign_tab', 'View esign connectors tab', 9),
        ('Add Esign Page', 'add_esign_page', 'Create esign connectors', 10),
        ('Delete Esign Page', 'delete_esign_page', 'Delete esign connectors', 11),
        ('Detailed Esign Page', 'detailed_esign_page', 'View esign connector details', 12),

        -- All tab — add / delete / detailed (view already exists)
        ('Add Connector All Page', 'add_connector_all_page', 'Create connectors from All tab', 13),
        ('Delete Connector All Page', 'delete_connector_all_page', 'Delete connectors from All tab', 14),
        ('Detailed Connector All Page', 'detailed_connector_all_page', 'View connector details from All tab', 15),

        -- Notification tab — add / delete / detailed
        ('Add Connector Notification Page', 'add_connector_notification_page', 'Create notification connectors', 16),
        ('Delete Connector Notification Page', 'delete_connector_notification_page', 'Delete notification connectors', 17),
        ('Detailed Connector Notification Page', 'detailed_connector_notification_page', 'View notification connector details', 18),

        -- SAP tab — add / delete / detailed
        ('Add Connector SAP Page', 'add_connector_sap_page', 'Create SAP connectors', 19),
        ('Delete Connector SAP Page', 'delete_connector_sap_page', 'Delete SAP connectors', 20),
        ('Detailed Connector SAP Page', 'detailed_connector_sap_page', 'View SAP connector details', 21),

        -- Oracle Fusion tab — add / delete / detailed
        ('Add Connector Oracle Fusion Page', 'add_connector_oracle_fusion_page', 'Create Oracle Fusion connectors', 22),
        ('Delete Connector Oracle Fusion Page', 'delete_connector_oracle_fusion_page', 'Delete Oracle Fusion connectors', 23),
        ('Detailed Connector Oracle Fusion Page', 'detailed_connector_oracle_fusion_page', 'View Oracle Fusion connector details', 24),

        -- Intra tab — add / delete / detailed
        ('Add Connector Intra Page', 'add_connector_intra_page', 'Create Intra connectors', 25),
        ('Delete Connector Intra Page', 'delete_connector_intra_page', 'Delete Intra connectors', 26),
        ('Detailed Connector Intra Page', 'detailed_connector_intra_page', 'View Intra connector details', 27)
) AS v(name, code, description, ord)
WHERE m.code = 'connectors'
  AND NOT EXISTS
(
    SELECT 1
    FROM "userAccess".components c
    WHERE c.code = v.code
);

-- ----------------------------------------------------------
-- 3d) Components: AI Insights — Add On Ask AI
-- ----------------------------------------------------------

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
    'Add On Ask AI',
    'add_on_ask_ai',
    'Enable and manage the Ask AI add-on for AI Insights.',
    2
FROM "userAccess".modules m
WHERE m.code = 'ai_insights'
  AND NOT EXISTS
(
    SELECT 1
    FROM "userAccess".components c
    WHERE c.code = 'add_on_ask_ai'
);

-- ----------------------------------------------------------
-- 3e) Components: Contract Lifecycle — Add On AI Summary
-- ----------------------------------------------------------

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
    'Add On AI Summary',
    'add_on_ai_summary',
    'Enable and manage the AI Summary add-on for Contract Lifecycle.',
    2
FROM "userAccess".modules m
WHERE m.code = 'contract_lifecycle'
  AND NOT EXISTS
(
    SELECT 1
    FROM "userAccess".components c
    WHERE c.code = 'add_on_ai_summary'
);

-- Any leftover modules still pointing at features about to be deleted
UPDATE "userAccess".modules m
SET
    "featureId" = NULL,
    "updatedAt" = NOW()
WHERE m."featureId" IN
(
    SELECT id
    FROM "userAccess".features
    WHERE code IN ('contract_lifecycle', 'intelligence')
);

-- ----------------------------------------------------------
-- 4) Features: delete after modules no longer reference them
-- ----------------------------------------------------------

DELETE FROM "userAccess".features
WHERE code IN ('contract_lifecycle', 'intelligence');

-- ==========================================================
-- Admin delegate inherits full admin pending list
-- reports.get_pending_approval_submissions_by_email
--
-- When p_email is an active delegate of a user with the Admin role,
-- show the same pending set as Admin (not only assignee-matched rows).
-- ==========================================================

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
    p_page_number integer DEFAULT 1,
    p_page_size integer DEFAULT 20
)
RETURNS SETOF reports."pendingSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $function$
SELECT s.*
FROM reports."pendingSubmissionSummaryView" s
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

    s."submissionId" IN
    (
        -----------------------------------------------------------------------
        -- Direct Approver
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."userId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
          AND lower(up.email) = lower(p_email)

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Direct
        -- Owner = sa.userId; delegate acts via delegateUserMapping.
        -----------------------------------------------------------------------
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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

        -----------------------------------------------------------------------
        -- Reporting Manager
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" req
            ON req.id = sa."createdBy"
        LEFT JOIN "userAccess"."userProfiles" pm
            ON pm.id = req."primaryManagerId"
        LEFT JOIN "userAccess"."userProfiles" sm
            ON sm.id = req."secondaryManagerId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = TRUE
          AND (
                lower(pm.email) = lower(p_email)
             OR lower(sm.email) = lower(p_email)
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Reporting Manager
        -- Owner = requestor primary/secondary manager; delegate via mapping.
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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

        -----------------------------------------------------------------------
        -- Role Only (everyone / majority)
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = FALSE
          AND sa."departmentId" IS NULL
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              -- @ Form-submission guard: excludes RFP/proposal workflow rows.
              WHERE sas."submissionId" IS NOT NULL
                AND sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" IN ('approved', 'esign-initiated')
          )

        UNION

        -----------------------------------------------------------------------
        -- Department + Role Approval (everyone / majority)
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              -- @ Form-submission guard: excludes RFP/proposal workflow rows.
              WHERE sas."submissionId" IS NOT NULL
                AND sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" IN ('approved', 'esign-initiated')
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Role Only
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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
              -- @ Form-submission guard: excludes RFP/proposal workflow rows.
              WHERE sas."submissionId" IS NOT NULL
                AND sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = um."userId"
                AND sas."approvalStatus" IN ('approved', 'esign-initiated')
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Department + Role
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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
              -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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

AND
(
    p_contract_start_date IS NULL
    OR
    (
        p_contract_end_date IS NULL
        AND s."contractStartDate" = p_contract_start_date
    )
    OR
    (
        p_contract_end_date IS NOT NULL
        AND s."contractStartDate" >= p_contract_start_date
        AND s."contractEndDate" <= p_contract_end_date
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
    p_organisation_name IS NULL
    OR trim(p_organisation_name) = ''
    OR s."vendorName" ILIKE '%' || trim(p_organisation_name) || '%'
)

AND
(
    p_department_name IS NULL
    OR trim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || trim(p_department_name) || '%'
    OR lower(trim(s."departmentCode")) = lower(trim(p_department_name))
)

ORDER BY
    s."formSubmittedAt" DESC,
    s."submissionId"

LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$function$;

-- ==========================================================
-- Update module page URLs
-- Updates the page URLs for contract lifecycle and
-- contract finance modules
-- ==========================================================

UPDATE "userAccess".modules
SET "pageUrl" = '/contracts'
WHERE code = 'contract_lifecycle';

UPDATE "userAccess".modules
SET "pageUrl" = '/contract-finance'
WHERE code = 'contracts';

-- ==========================================================
-- Update Artificial Intelligence feature
-- Renames the AI feature and updates its feature code
-- ==========================================================

UPDATE "userAccess".features
SET
    name = 'Artificial Intelligence',
    code = 'artificial_intelligence'
WHERE code = 'ai';

-- ask_ai → AI (Artificial Intelligence) feature
UPDATE "userAccess".modules m
SET
    "featureId" = f.id,
    "updatedAt" = NOW()
FROM "userAccess".features f
WHERE m.code = 'ask_ai'
  AND f.code = 'artificial_intelligence';

-- ==========================================================
-- Contract Repository access cleanup
-- - Page gate: view_contract_repository_page (not view_contract_page)
-- - Tabs: view_contract_repository_my_tab, view_contract_repository_team_tab
-- - Remove unused action perms: amend_*, cancel_*
-- ==========================================================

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
    'View My Contracts',
    'view_contract_repository_my_tab',
    'View my contracts tab in contract repository',
    3
FROM "userAccess".modules m
WHERE m.code = 'contract_repository'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess".components c
      WHERE c.code = 'view_contract_repository_my_tab'
  );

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
    'View Team Contracts',
    'view_contract_repository_team_tab',
    'View team contracts tab in contract repository',
    4
FROM "userAccess".modules m
WHERE m.code = 'contract_repository'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess".components c
      WHERE c.code = 'view_contract_repository_team_tab'
  );

-- Admin role grants (idempotent); admin also loads all active components at runtime.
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
        'view_contract_repository_page',
        'view_contract_repository_my_tab',
        'view_contract_repository_team_tab',
        'detail_contract_repository_page'
    )
WHERE r.code = 'admin'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id
        AND rp."moduleId" = m.id
        AND rp."componentId" = c.id
  );

-- Drop unused action permissions (Amend → Team tab + detail; Cancel unused).
DELETE FROM "userAccess"."rolePermissions" rp
USING "userAccess".components c
WHERE rp."componentId" = c.id
  AND c.code IN (
      'amend_contract_repository_page',
      'cancel_contract_repository_page'
  );

DELETE FROM "userAccess".components
WHERE code IN (
    'amend_contract_repository_page',
    'cancel_contract_repository_page'
);

-- ==========================================================
-- master.tenants snapshot (aligned with admin clients.tenants sync fields)
-- + deactivate Overview ask_ai module
-- + grant admin rolePermissions for components added in V146
-- ==========================================================

CREATE TABLE IF NOT EXISTS master.tenants
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "displayId" VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(200) NOT NULL,
    email VARCHAR(150) NOT NULL,
    slug VARCHAR(100) NOT NULL UNIQUE,
    domain VARCHAR(255),
    "logoId" VARCHAR(500),
    "regionCode" VARCHAR(50),
    "userSeats" INTEGER NOT NULL DEFAULT 0,
    "blobStorageGb" INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    description TEXT,
    "businessUseCase" TEXT,
    "expectedUserCount" INTEGER,
    "termsAcceptedAt" TIMESTAMPTZ,
    "rejectionReason" VARCHAR(1000),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_master_tenants_status
    ON master.tenants(status);

CREATE INDEX IF NOT EXISTS idx_master_tenants_email
    ON master.tenants (email);

CREATE INDEX IF NOT EXISTS idx_master_tenants_active
    ON master.tenants ("isActive");

-- Deactivate Overview Ask AI module (product add-on is component under ai_insights)
UPDATE "userAccess".modules
SET
    "isActive" = FALSE,
    "updatedAt" = NOW()
WHERE code = 'ask_ai';

-- ----------------------------------------------------------
-- Grant admin the V146 components (configurations / connectors / add-ons)
-- ----------------------------------------------------------

INSERT INTO "userAccess"."rolePermissions"
(
    "roleId",
    "moduleId",
    "componentId"
)
SELECT
    r.id,
    c."moduleId",
    c.id
FROM "userAccess".roles r
CROSS JOIN "userAccess".components c
WHERE r.code = 'admin'
  AND c.code IN
  (
      -- Configurations (V146 3b)
      'view_platform_tab',
      'add_platform_page',
      'delete_platform_page',
      'detailed_platform_page',
      'view_sync_jobs_tab',
      'add_sync_jobs_page',
      'delete_sync_jobs_page',
      'detailed_sync_jobs_page',
      'view_module_settings_tab',
      'add_module_settings_page',
      'delete_module_settings_page',
      'detailed_module_settings_page',
      'view_triggers_tab',
      'add_triggers_page',
      'delete_triggers_page',
      'detailed_triggers_page',

      -- Connectors (V146 3c)
      'view_esign_tab',
      'add_esign_page',
      'delete_esign_page',
      'detailed_esign_page',
      'add_connector_all_page',
      'delete_connector_all_page',
      'detailed_connector_all_page',
      'add_connector_notification_page',
      'delete_connector_notification_page',
      'detailed_connector_notification_page',
      'add_connector_sap_page',
      'delete_connector_sap_page',
      'detailed_connector_sap_page',
      'add_connector_oracle_fusion_page',
      'delete_connector_oracle_fusion_page',
      'detailed_connector_oracle_fusion_page',
      'add_connector_intra_page',
      'delete_connector_intra_page',
      'detailed_connector_intra_page',

      -- Add-ons (V146 3d / 3e)
      'add_on_ask_ai',
      'add_on_ai_summary'
  )
  AND NOT EXISTS
  (
      SELECT 1
      FROM "userAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id
        AND rp."moduleId" = c."moduleId"
        AND rp."componentId" = c.id
  );

-- Allow RFP everyone/majority votes on submissionApprovalsSubset via rfpSubmissionId
-- (contract rows keep submissionId; RFP rows leave submissionId null).

ALTER TABLE workflow."submissionApprovalsSubset"
    ALTER COLUMN "submissionId" DROP NOT NULL;

ALTER TABLE workflow."submissionApprovalsSubset"
    DROP CONSTRAINT IF EXISTS chk_submission_approvals_subset_owner;

ALTER TABLE workflow."submissionApprovalsSubset"
    ADD CONSTRAINT chk_submission_approvals_subset_owner
    CHECK (
        ("submissionId" IS NOT NULL AND "rfpSubmissionId" IS NULL)
        OR
        ("submissionId" IS NULL AND "rfpSubmissionId" IS NOT NULL)
    );

-- ==========================================================
-- Rematch contract components to Contract Lifecycle module
-- Components were still linked to the Finance "contracts" module
-- after contract_finance was renamed to contract_lifecycle.
-- ==========================================================

UPDATE "userAccess".components c
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE m.code = 'contract_lifecycle'
  AND c.code IN
  (
      'view_contract_page',
      'view_contract_my_request_tab',
      'view_contract_esign_initiated_tab',
      'view_contract_team_request_tab',
      'detailed_contract_page',
      'view_contract_approve_list_tab',
      'view_contract_approved_list_tab',
      'add_contract_page'
  );

-- Keep rolePermissions.moduleId in sync with the component rematch
UPDATE "userAccess"."rolePermissions" rp
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".components c
INNER JOIN "userAccess".modules m
    ON m.code = 'contract_lifecycle'
WHERE c.id = rp."componentId"
  AND c.code IN
  (
      'view_contract_page',
      'view_contract_my_request_tab',
      'view_contract_esign_initiated_tab',
      'view_contract_team_request_tab',
      'detailed_contract_page',
      'view_contract_approve_list_tab',
      'view_contract_approved_list_tab',
      'add_contract_page'
  );

-- ==========================================================
-- Rematch finance components to Contracts module
-- ==========================================================

UPDATE "userAccess".components c
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE m.code = 'contracts'
  AND c.code IN
  (
      'add_on_ai_summary',
      'view_contract_finance_page'
  );

UPDATE "userAccess"."rolePermissions" rp
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".components c
INNER JOIN "userAccess".modules m
    ON m.code = 'contracts'
WHERE c.id = rp."componentId"
  AND c.code IN
  (
      'add_on_ai_summary',
      'view_contract_finance_page'
  );

-- ==========================================================
-- Remove unused RFP tab components
-- ==========================================================

DELETE FROM "userAccess"."rolePermissions" rp
USING "userAccess".components c
WHERE rp."componentId" = c.id
  AND c.code IN
  (
      'view_closed_tab',
      'view_open_tab',
      'view_all_tab'
  );

DELETE FROM "userAccess".components
WHERE code IN
(
    'view_closed_tab',
    'view_open_tab',
    'view_all_tab'
);

-- ==========================================================
-- Remove unused proposal award components
-- ==========================================================

DELETE FROM "userAccess"."rolePermissions" rp
USING "userAccess".components c
WHERE rp."componentId" = c.id
  AND c.code IN
  (
      'add_winner_page',
      'award_create_contract_page'
  );

DELETE FROM "userAccess".components
WHERE code IN
(
    'add_winner_page',
    'award_create_contract_page'
);

-- ==========================================================
-- Remove AI Dashboard component and module
-- ==========================================================

DELETE FROM "userAccess"."rolePermissions" rp
USING "userAccess".components c
WHERE rp."componentId" = c.id
  AND c.code = 'view_ai_dashboard_page';

DELETE FROM "userAccess"."rolePermissions" rp
USING "userAccess".modules m
WHERE rp."moduleId" = m.id
  AND m.code = 'ai_dashboard';

DELETE FROM "userAccess".components
WHERE code = 'view_ai_dashboard_page';

DELETE FROM "userAccess".components c
USING "userAccess".modules m
WHERE c."moduleId" = m.id
  AND m.code = 'ai_dashboard';

DELETE FROM "userAccess".modules
WHERE code = 'ai_dashboard';

-- ==========================================================
-- Module order: RFP Management (1), Proposals Management (2)
-- ==========================================================

UPDATE "userAccess".modules
SET
    "order" = 1,
    "updatedAt" = NOW()
WHERE code = 'rfp_management';

UPDATE "userAccess".modules
SET
    "order" = 2,
    "updatedAt" = NOW()
WHERE code = 'proposals_management'
   OR name = 'Proposals Management';

-- ==========================================================
-- User Management: import + view role/department components
-- Insert only when the component code does not already exist
-- ==========================================================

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
CROSS JOIN
(
    VALUES
        ('Import User Page', 'import_user_page', 'Import users into user management.', 20),
        ('Import Department Page', 'import_department_page', 'Import departments into user management.', 21),
        ('Import Role Page', 'import_role_page', 'Import roles into user management.', 22),
        ('View Role Page', 'view_role_page', 'View role records in user management.', 23),
        ('View Department Page', 'view_department_page', 'View department records in user management.', 24)
) AS v(name, code, description, ord)
WHERE m.code = 'user_management'
  AND NOT EXISTS
(
    SELECT 1
    FROM "userAccess".components c
    WHERE c.code = v.code
);

    -- ==========================================================
    -- forms.get_rfp_submission_activity_history
    -- Surface approval comments from
    -- workflow.get_rfp_submission_approval_history; other arms use NULL.
    -- DROP required: RETURNS TABLE shape changes (new comments column).
    -- ==========================================================

    DROP FUNCTION IF EXISTS forms.get_rfp_submission_activity_history(uuid);

    CREATE OR REPLACE FUNCTION forms.get_rfp_submission_activity_history(p_submission_id uuid)
    RETURNS TABLE(
        submissionid uuid,
        status character varying,
        "userName" character varying,
        "userEmail" character varying,
        activity_on timestamp with time zone,
        "Department" character varying,
        "Role" character varying,
        comments text,
        "SortOrder" integer
    )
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
            "userName",
            "userEmail",
            "updatedAt" AS activity_on,
            "Department",
            "Role",
            NULL::text AS comments,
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

    $function$;

-- ==========================================================
-- Activate Finance modules: investments, reimbursement
-- + grant admin rolePermissions for their components
-- + rename Finance contracts module → Contract Finance
-- + module logos / page URLs
-- ==========================================================

UPDATE "userAccess".modules
SET
    "logoUrl" = 'DocumentTextIcon',
    "updatedAt" = NOW()
WHERE code = 'contract_lifecycle';

UPDATE "userAccess".modules
SET
    name = 'Contracts Finance',
    code = 'contracts_finance',
    "logoUrl" = 'BanknotesIcon',
    "updatedAt" = NOW()
WHERE code = 'contracts';

-- Rename legacy singular code before upsert
UPDATE "userAccess".modules
SET
    name = 'Investments',
    code = 'investments',
    "updatedAt" = NOW()
WHERE code = 'investment';

-- Insert (or upsert) investments / reimbursement with logoUrl + pageUrl
INSERT INTO "userAccess".modules
(
    "featureId",
    name,
    code,
    description,
    "order",
    "isActive",
    "logoUrl",
    "pageUrl"
)
SELECT
    f.id,
    v.name,
    v.code,
    v.description,
    v.ord,
    TRUE,
    v."logoUrl",
    v."pageUrl"
FROM "userAccess".features f
CROSS JOIN
(
    VALUES
        (
            'Investments',
            'investments',
            'Manage investment-related financial activities.',
            2,
            'PresentationChartLineIcon',
            '/investment'
        ),
        (
            'Reimbursement',
            'reimbursement',
            'Manage reimbursement-related financial activities.',
            3,
            'ReceiptRefundIcon',
            '/reimbursement'
        )
) AS v(name, code, description, ord, "logoUrl", "pageUrl")
WHERE f.code = 'finance'
ON CONFLICT (code) DO UPDATE
SET
    name = EXCLUDED.name,
    description = COALESCE("userAccess".modules.description, EXCLUDED.description),
    "order" = EXCLUDED."order",
    "isActive" = TRUE,
    "logoUrl" = EXCLUDED."logoUrl",
    "pageUrl" = EXCLUDED."pageUrl",
    "updatedAt" = NOW();

-- Ensure view / add / detailed page components exist (idempotent)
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
CROSS JOIN
(
    VALUES
        ('investments', 'View Investment Page', 'view_investment_page', 'View investment records.', 1),
        ('investments', 'Add Investment Page', 'add_investment_page', 'Create investment records.', 2),
        ('investments', 'Detailed Investment Page', 'detailed_investment_page', 'View investment details.', 3),
        ('reimbursement', 'View Reimbursement Page', 'view_reimbursement_page', 'View reimbursement records.', 1),
        ('reimbursement', 'Add Reimbursement Page', 'add_reimbursement_page', 'Create reimbursement records.', 2),
        ('reimbursement', 'Detailed Reimbursement Page', 'detailed_reimbursement_page', 'View reimbursement details.', 3)
) AS v(module_code, name, code, description, ord)
WHERE m.code = v.module_code
  AND NOT EXISTS
(
    SELECT 1
    FROM "userAccess".components c
    WHERE c.code = v.code
);

-- Grant admin all components under investments / reimbursement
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
INNER JOIN "userAccess".modules m
    ON m.code IN ('investments', 'reimbursement')
INNER JOIN "userAccess".components c
    ON c."moduleId" = m.id
WHERE r.code = 'admin'
  AND NOT EXISTS
(
    SELECT 1
    FROM "userAccess"."rolePermissions" rp
    WHERE rp."roleId" = r.id
      AND rp."moduleId" = m.id
      AND rp."componentId" = c.id
);

-- ==========================================================
-- Approved list: include Complete Step (isCompleteStep)
-- for single + majority/everyone — actor only (not admin delegates).
-- ==========================================================

CREATE OR REPLACE FUNCTION reports.get_approved_request_submissions_summary_by_email(p_email character varying, p_form_template_id uuid DEFAULT NULL::uuid, p_form_template_version integer DEFAULT NULL::integer, p_contract_start_date date DEFAULT NULL::date, p_contract_end_date date DEFAULT NULL::date, p_budget_currency character varying DEFAULT NULL::character varying, p_budget_value numeric DEFAULT NULL::numeric, p_organisation_name character varying DEFAULT NULL::character varying, p_department_name character varying DEFAULT NULL::character varying, p_page_number integer DEFAULT 1, p_page_size integer DEFAULT 20)
 RETURNS SETOF reports."approvedRequestsSubmissionSummaryView"
 LANGUAGE sql
 STABLE
AS $function$
SELECT s.*
FROM reports."approvedRequestsSubmissionSummaryView" s
INNER JOIN forms."formTemplates" ft
    ON ft.id = s."formTemplateId"
WHERE
s."submissionId" IN
(
    -----------------------------------------------------------------------
    -- Direct Approver
    -- Anyone / single level: owner approved themselves (history).
    -- Excludes everyone / majority (those votes live in subset below).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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

    -----------------------------------------------------------------------
    -- Delegate Approver
    -- Anyone / single level: delegate approved on behalf of owner (history).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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

    -----------------------------------------------------------------------
    -- Reporting Manager
    -- RM level: manager approved themselves (history).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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

    -----------------------------------------------------------------------
    -- Delegate Approver - Reporting Manager
    -- RM level: delegate approved on behalf of the manager (history).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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

    -----------------------------------------------------------------------
    -- Role Only
    -- Role pool, no department (anyone → history; everyone/majority → subset).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sas."submissionId" IS NOT NULL
      AND sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NOT NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NULL
      AND sas."isActive" = TRUE
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Department + Role Approval
    -- Role + department (anyone → history; everyone/majority → subset).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sas."submissionId" IS NOT NULL
      AND sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NOT NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NOT NULL
      AND sas."isActive" = TRUE
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Complete Step (actor)
    -- Admin/actor completed the level: isCompleteStep + approved.
    -- Includes single / anyone / everyone / majority (no resolution filter).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sh."submissionId" IS NOT NULL
      AND sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."isCompleteStep" = TRUE
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Complete Step (delegate stamp)
    -- History stamped with delegateUserId for the complete-step actor.
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sh."submissionId" IS NOT NULL
      AND sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."isCompleteStep" = TRUE
      AND sh."delegateUserId" IS NOT NULL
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
        AND s."contractStartDate" = p_contract_start_date
    )
    OR
    (
        p_contract_end_date IS NOT NULL
        AND s."contractStartDate" >= p_contract_start_date
        AND s."contractEndDate" <= p_contract_end_date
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
    p_organisation_name IS NULL
    OR btrim(p_organisation_name) = ''
    OR s."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
)

AND
(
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

-- ==========================================================
-- RFP Approved list: include Complete Step (isCompleteStep)
-- for single + majority/everyone — actor only (not admin delegates).
-- Mirrors V153 contract approved-list behaviour.
-- ==========================================================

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

-- User-entered contract name lifted from form field `contract_name`.

ALTER TABLE forms."formSubmissions"
    ADD COLUMN IF NOT EXISTS "contractName" VARCHAR(100);

ALTER TABLE forms."formSubmissionsHistory"
    ADD COLUMN IF NOT EXISTS "contractName" VARCHAR(100);

CREATE OR REPLACE FUNCTION forms.fn_form_submissions_history()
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

    INSERT INTO forms."formSubmissionsHistory"
    (
        "sourceId", "actionType", "historyAt",
        "formTemplateId", "vendorId", status, "isActive", "departmentId",
        "msaDocumentGenerated", "msadocumentUrl", "signedDocumentUrl",
        "msaAttachmentId", "msaGeneratedAttachmentId", "signedAttachmentId",
        "counterPartySignRequired", "counterpartySignType",
        "primaryCounterPartyName", "primaryCounterPartyEmail",
        "secondaryCounterPartyName", "secondaryCounterPartyEmail",
        "counterpartySignInitiatedAt", "counterpartySignCompletedAt",
        "counterpartySignStatus", "envelopeId",
        "requestorName", "requestorEmail",
        "contractStartDate", "contractEndDate",
        "budgetCurrency", "budgetValue",
        "formSubmissionsCode", "parentContractId", "createdSource",
        "contractName",
        "createdAt", "updatedAt", "createdBy", "updatedBy",
        "userName", "userEmail"
    )
    VALUES
    (
        NEW.id, TG_OP, NOW(),
        NEW."formTemplateId", NEW."vendorId", NEW.status, NEW."isActive", NEW."departmentId",
        NEW."msaDocumentGenerated", NULL, NULL,
        NEW."msaAttachmentId", NEW."msaGeneratedAttachmentId", NEW."signedAttachmentId",
        NEW."counterPartySignRequired", NEW."counterpartySignType",
        NEW."primaryCounterPartyName", NEW."primaryCounterPartyEmail",
        NEW."secondaryCounterPartyName", NEW."secondaryCounterPartyEmail",
        NEW."counterpartySignInitiatedAt", NEW."counterpartySignCompletedAt",
        NEW."counterpartySignStatus", NEW."envelopeId",
        NEW."requestorName", NEW."requestorEmail",
        NEW."contractStartDate", NEW."contractEndDate",
        NEW."budgetCurrency", NEW."budgetValue",
        NEW."formSubmissionsCode", NEW."parentContractId", NEW."createdSource",
        NEW."contractName",
        NEW."createdAt", NEW."updatedAt", NEW."createdBy", NEW."updatedBy",
        v_name, v_email
    );

    RETURN NEW;
END;
$function$;

-- ==========================================================
-- RFP Approved tab: majority/everyone role vote (EGM etc.)
-- must appear after first Approve — not only after level
-- complete / Complete Step.
--
-- Root cause: approvedrfpview required an approved history row.
-- Majority votes live in submissionApprovalsSubset while the
-- level is still pending, so the RFP never entered the view.
--
-- Fix: union history-approved rows with active subset-approved
-- rows. get_rfp_approvedrequest (V152) already matches actor +
-- admin-delegate via subset.userId / subset.delegateUserId and
-- Complete Step history (isCompleteStep).
-- ==========================================================

CREATE OR REPLACE VIEW reports.approvedrfpview AS
SELECT DISTINCT ON (u."rfpSubmissionId")
    u."rfpSubmissionId",
    u."rfpNumber",
    u."formTemplateId",
    u."formTemplateTitle",
    u."formTemplateCode",
    u."formTemplateVersion",
    u."formTypeId",
    u."formTypeName",
    u."formTypeCode",
    u."rfpStatus",
    u."departmentId",
    u."departmentName",
    u."departmentCode",
    u."rfpSubmittedBy",
    u."rfpSubmittedByEmail",
    u."rfpSubmittedAt",
    u."rfpStartDate",
    u."rfpEndDate",
    u."budgetCurrency",
    u."budgetValue",
    u."fieldCount",
    u."formTemplateFieldCount",
    u."formFields",
    u."roleName",
    u."invitedVendorCount",
    u."approvalStatus",
    u."roleId",
    u."recordType"
FROM (
    -----------------------------------------------------------------------
    -- Level completed (anyone / single / complete step / quorum met)
    -----------------------------------------------------------------------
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
        sh."approvalStatus",
        sh."roleId",
        'rfp'::varchar AS "recordType",
        sh."historyAt" AS "_sortAt",
        sh.id::text AS "_sortId"
    FROM reports.myrfprequestssummaryview s
    INNER JOIN workflow."submissionApprovalsHistory" sh
        ON sh."approvalStatus" = 'approved'
       AND sh."sourceType" = 'approval'
       AND sh."rfpSubmissionId" = s."rfpSubmissionId"

    UNION ALL

    -----------------------------------------------------------------------
    -- Majority / everyone: per-slot Approve while level still pending
    -- (admin-as-EGM and admin-delegate votes stamped on subset)
    -----------------------------------------------------------------------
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
        sas."approvalStatus",
        sas."roleId",
        'rfp'::varchar AS "recordType",
        COALESCE(sas."actionAt", sas."updatedAt") AS "_sortAt",
        sas.id::text AS "_sortId"
    FROM reports.myrfprequestssummaryview s
    INNER JOIN workflow."submissionApprovalsSubset" sas
        ON sas."rfpSubmissionId" = s."rfpSubmissionId"
       AND sas."approvalStatus" = 'approved'
       AND sas."isActive" = TRUE
       AND sas."rfpSubmissionId" IS NOT NULL
) u
ORDER BY
    u."rfpSubmissionId",
    u."_sortAt" DESC NULLS LAST,
    u."_sortId" DESC;

-- ==========================================================
-- Remap notification template types to modules + rename
-- templates: drop "Default" from display names.
-- ==========================================================

-- 1) vendor_onboard → Vendor Management
UPDATE notifications."notificationTemplateTypes" tt
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE m.code = 'vendor_management'
  AND tt.code = 'vendor_onboard';

-- 2) vendor_invite / vendor_submission_closed / vendor_reminder → RFP Management
UPDATE notifications."notificationTemplateTypes" tt
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE m.code = 'rfp_management'
  AND tt.code IN
  (
      'vendor_invite',
      'vendor_submission_closed',
      'vendor_reminder'
  );

-- 3) vendor_evaluation_window_closed → Proposals Management
UPDATE notifications."notificationTemplateTypes" tt
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE m.code = 'proposals_management'
  AND tt.code = 'vendor_evaluation_window_closed';

-- 4) Contract workflow notification types → Contract Lifecycle
UPDATE notifications."notificationTemplateTypes" tt
SET
    "moduleId" = m.id,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE m.code = 'contract_lifecycle'
  AND tt.code IN
  (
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

-- 5) Remove "Default" from template display names
--    e.g. "RFP Published Default Template" → "RFP Published Template"
UPDATE notifications."notificationTemplates"
SET
    name = REPLACE(name, ' Default Template', ' Template'),
    "updatedAt" = NOW()
WHERE name LIKE '% Default Template%';

-- ==========================================================
-- Admin delegate inherits full admin pending list
-- reports.get_pending_approval_submissions_by_email
--
-- When p_email is an active delegate of a user with the Admin role,
-- show the same pending set as Admin (not only assignee-matched rows).
-- ==========================================================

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
    p_page_number integer DEFAULT 1,
    p_page_size integer DEFAULT 20
)
RETURNS SETOF reports."pendingSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $function$
SELECT s.*
FROM reports."pendingSubmissionSummaryView" s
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

    s."submissionId" IN
    (
        -----------------------------------------------------------------------
        -- Direct Approver
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."userId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
          AND lower(up.email) = lower(p_email)

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Direct
        -- Owner = sa.userId; delegate acts via delegateUserMapping.
        -----------------------------------------------------------------------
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

        -----------------------------------------------------------------------
        -- Reporting Manager
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" req
            ON req.id = sa."createdBy"
        LEFT JOIN "userAccess"."userProfiles" pm
            ON pm.id = req."primaryManagerId"
        LEFT JOIN "userAccess"."userProfiles" sm
            ON sm.id = req."secondaryManagerId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = TRUE
          AND (
                lower(pm.email) = lower(p_email)
             OR lower(sm.email) = lower(p_email)
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Reporting Manager
        -- Owner = requestor primary/secondary manager; delegate via mapping.
        -----------------------------------------------------------------------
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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

        -----------------------------------------------------------------------
        -- Role Only (everyone / majority)
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = FALSE
          AND sa."departmentId" IS NULL
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              -- @ Form-submission guard: excludes RFP/proposal workflow rows.
              WHERE sas."submissionId" IS NOT NULL
                AND sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" IN ('approved', 'esign-initiated')
          )

        UNION

        -----------------------------------------------------------------------
        -- Department + Role Approval (everyone / majority)
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              -- @ Form-submission guard: excludes RFP/proposal workflow rows.
              WHERE sas."submissionId" IS NOT NULL
                AND sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" IN ('approved', 'esign-initiated')
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Role Only
        -----------------------------------------------------------------------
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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
              -- @ Form-submission guard: excludes RFP/proposal workflow rows.
              WHERE sas."submissionId" IS NOT NULL
                AND sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = um."userId"
                AND sas."approvalStatus" IN ('approved', 'esign-initiated')
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Department + Role
        -----------------------------------------------------------------------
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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
              -- @ Form-submission guard: excludes RFP/proposal workflow rows.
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

AND
(
    p_contract_start_date IS NULL
    OR
    (
        p_contract_end_date IS NULL
        AND s."contractStartDate" = p_contract_start_date
    )
    OR
    (
        p_contract_end_date IS NOT NULL
        AND s."contractStartDate" >= p_contract_start_date
        AND s."contractEndDate" <= p_contract_end_date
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
    p_organisation_name IS NULL
    OR trim(p_organisation_name) = ''
    OR s."vendorName" ILIKE '%' || trim(p_organisation_name) || '%'
)

AND
(
    p_department_name IS NULL
    OR trim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || trim(p_department_name) || '%'
    OR lower(trim(s."departmentCode")) = lower(trim(p_department_name))
)

ORDER BY
    s."formSubmittedAt" DESC,
    s."submissionId"

LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$function$;

--rfp pending added delegateusermapping isactive = true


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

-- ==========================================================
-- Views (V102 + contractName at end)
-- ==========================================================

CREATE OR REPLACE VIEW reports."myRequestsSubmissionSummaryView"
AS SELECT v."submissionId",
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
    max(v."formSubmittedBy") AS "formSubmittedBy",
    max(v."formSubmittedByEmail"::text) AS "formSubmittedByEmail",
    max(v."formSubmittedAt") AS "formSubmittedAt",
    max(fs."contractStartDate") AS "contractStartDate",
    max(fs."contractEndDate") AS "contractEndDate",
    max(fs."budgetCurrency"::text) AS "budgetCurrency",
    max(fs."budgetValue") AS "budgetValue",
    count(v."fieldId") AS "fieldCount",
    ( SELECT count(*)::integer AS count
           FROM forms."formFields" ff
          WHERE ff."formTemplateId" = v."formTemplateId") AS "formTemplateFieldCount",
    COALESCE(jsonb_agg(jsonb_build_object('fieldName', v."fieldName", 'fieldValue', v."fieldValue") ORDER BY v."fieldSortOrder", v."fieldName") FILTER (WHERE v."fieldId" IS NOT NULL), '[]'::jsonb) AS "formFields",
    v."roleName",
    max(fs."contractName"::text) AS "contractName"
   FROM reports."myRequestsView" v
     JOIN forms."formSubmissions" fs ON fs.id = v."submissionId"
  GROUP BY v."submissionId", v."formSubmissionsCode", v."formTemplateId", v."formTemplateTitle", v."formTemplateCode", v."formTemplateVersion", v."formTypeId", v."formTypeName", v."formTypeCode", v."submissionStatus", v."vendorId", v."vendorName", v."vendorCode", v."departmentId", v."departmentName", v."departmentCode", v."roleName";

CREATE OR REPLACE VIEW reports."pendingSubmissionSummaryView"
AS SELECT s."submissionId",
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
    sh."approvalStatus",
    sh."roleId",
    s."contractName"
   FROM reports."myRequestsSubmissionSummaryView" s
     JOIN workflow."submissionApprovals" sh ON sh."submissionId" = s."submissionId"
  WHERE sh."approvalStatus"::text = 'pending'::text;

CREATE OR REPLACE VIEW reports."esignInitiatedSubmissionSummaryView"
AS SELECT "submissionId",
    "formSubmissionsCode",
    "formTemplateId",
    "formTemplateTitle",
    "formTemplateCode",
    "formTemplateVersion",
    "formTypeId",
    "formTypeName",
    "formTypeCode",
    "submissionStatus",
    "vendorId",
    "vendorName",
    "vendorCode",
    "departmentId",
    "departmentName",
    "departmentCode",
    "formSubmittedBy",
    "formSubmittedByEmail",
    "formSubmittedAt",
    "contractStartDate",
    "contractEndDate",
    "budgetCurrency",
    "budgetValue",
    "fieldCount",
    "formTemplateFieldCount",
    "formFields",
    "roleName",
    "approvalStatus",
    "roleId",
    "userEmail",
    "contractName"
   FROM ( SELECT s."submissionId",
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
            up.email AS "userEmail",
            s."contractName"
           FROM reports."myRequestsSubmissionSummaryView" s
             JOIN workflow."submissionApprovals" sa ON sa."submissionId" = s."submissionId"
             JOIN "userAccess"."userProfiles" up ON up.id = COALESCE(sa."delegateUserId", sa."userId")
          WHERE sa."approvalStatus"::text = 'esign-initiated'::text
        UNION ALL
         SELECT s."submissionId",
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
            up.email AS "userEmail",
            s."contractName"
           FROM reports."myRequestsSubmissionSummaryView" s
             JOIN workflow."submissionApprovalsSubset" sas ON sas."submissionId" = s."submissionId"
             JOIN "userAccess"."userProfiles" up ON up.id = COALESCE(sas."delegateUserId", sas."userId")
          WHERE sas."approvalStatus"::text = 'esign-initiated'::text AND sas."isActive" = true) u;

CREATE OR REPLACE VIEW reports."approvedRequestsSubmissionSummaryView"
AS SELECT DISTINCT ON (s."submissionId") s."submissionId",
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
    sh."approvalStatus",
    sh."roleId",
    sh."userEmail",
    s."contractName"
   FROM reports."myRequestsSubmissionSummaryView" s
     JOIN workflow."submissionApprovalsHistory" sh ON s."submissionId" = sh."submissionId"
  WHERE sh."approvalStatus"::text = 'approved'::text
  ORDER BY s."submissionId", sh."historyAt" DESC, sh.id DESC;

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
            "userName",
            "userEmail",
            "updatedAt" AS activity_on,
            "Department",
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
-- Tenant capacity usage caches for seat + blob metering
-- ==========================================================

ALTER TABLE master.tenants
    ADD COLUMN IF NOT EXISTS "usedUserSeats" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE master.tenants
    ADD COLUMN IF NOT EXISTS "usedBlobStorageBytes" BIGINT NOT NULL DEFAULT 0;

UPDATE master.tenants t
SET
    "usedUserSeats" = (
        SELECT COUNT(*)::INTEGER
        FROM "userAccess"."userProfiles" up
        WHERE up."isActive" = TRUE
          AND up."userAccountType" = 'internal'
    ),
    "usedBlobStorageBytes" = (
        SELECT COALESCE(SUM(fa."sizeInBytes"), 0)
        FROM forms."fileAttachments" fa
        WHERE fa."isActive" = TRUE
    ),
    "updatedAt" = NOW();

-- Keep admin completeStep ("Acted As Admin") visible in approval history.
-- Prior subset vote on everyone/majority was hiding the parent complete-step row via dedup.
-- No change to approve/complete-step write paths or return signatures.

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
  -- isCompleteStep rows always survive dedup (admin / admin-delegate complete step).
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
        "isProposalEvaluation",
        "isCompleteStep"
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
            -- Parent approval â€” non-eSign (approved / rejected / referback)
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
            -- Parent approval â€” eSign (timestamp comes from esign / witness columns)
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
            -- Majority subset â€” non-eSign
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
            -- Majority subset â€” eSign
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
        h."isCompleteStep",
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
WHERE
  COALESCE(d."isCompleteStep", false) IS TRUE
  OR
  (
    NOT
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
  )
ORDER BY
    d."updatedAt",
    d."sourceId";
            
$function$;

-- DROP FUNCTION workflow.get_submission_approval_history(uuid);

CREATE OR REPLACE FUNCTION workflow.get_submission_approval_history(p_submission_id uuid)
 RETURNS TABLE("sourceId" uuid, status character varying, "userName" character varying, "userEmail" character varying, "updatedAt" timestamp with time zone, "Department" character varying, "Role" character varying, "Vendor" character varying, comments text)
 LANGUAGE sql
 STABLE
AS $function$

  -- isCompleteStep rows always survive dedup (admin / admin-delegate complete step).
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
        "isCompleteStep"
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
            -- Approval (anyone) â€” non-eSign actions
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
            -- Approval (anyone) â€” eSign actions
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
            -- Subset â€” non-eSign actions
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
            -- Subset â€” eSign actions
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
        h."isCompleteStep",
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
WHERE
  COALESCE(d."isCompleteStep", false) IS TRUE
  OR
  (
    NOT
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
  )
ORDER BY
    d."updatedAt",
    d."sourceId";
$function$;

-- V22__restrict_admin_to_user_management.sql
-- Theme: Restrict seed admin to Settings > User Management only
-- Deactivate all features/modules/components/rolePermissions, then enable only
-- feature `settings`, module `user_management`, its components, and admin role
-- permissions for that module.

--------------------------------------------------------------------------------
-- 1) Change column defaults so new rows are inactive unless explicitly enabled
--------------------------------------------------------------------------------

ALTER TABLE "userAccess".features
    ALTER COLUMN "isActive" SET DEFAULT FALSE;

ALTER TABLE "userAccess".modules
    ALTER COLUMN "isActive" SET DEFAULT FALSE;

ALTER TABLE "userAccess".components
    ALTER COLUMN "isActive" SET DEFAULT FALSE;

ALTER TABLE "userAccess"."rolePermissions"
    ALTER COLUMN "isActive" SET DEFAULT FALSE;

--------------------------------------------------------------------------------
-- 2) Deactivate all existing features, modules, components, role permissions
--------------------------------------------------------------------------------

UPDATE "userAccess".features
SET
    "isActive" = FALSE,
    "updatedAt" = NOW();

UPDATE "userAccess".modules
SET
    "isActive" = FALSE,
    "updatedAt" = NOW();

UPDATE "userAccess".components
SET
    "isActive" = FALSE,
    "updatedAt" = NOW();

UPDATE "userAccess"."rolePermissions"
SET
    "isActive" = FALSE,
    "updatedAt" = NOW();

--------------------------------------------------------------------------------
-- 3) Enable Settings feature + User Management module + its components
--------------------------------------------------------------------------------

UPDATE "userAccess".features
SET
    "isActive" = TRUE,
    "updatedAt" = NOW()
WHERE code = 'settings';

UPDATE "userAccess".modules
SET
    "isActive" = TRUE,
    "updatedAt" = NOW()
WHERE code = 'user_management';

UPDATE "userAccess".components c
SET
    "isActive" = TRUE,
    "updatedAt" = NOW()
FROM "userAccess".modules m
WHERE c."moduleId" = m.id
  AND m.code = 'user_management';

--------------------------------------------------------------------------------
-- 4) Ensure admin role has rolePermissions for User Management components,
--    and activate only those (all others remain inactive from step 2)
--------------------------------------------------------------------------------

INSERT INTO "userAccess"."rolePermissions"
(
    "roleId",
    "moduleId",
    "componentId",
    "isActive",
    "updatedAt"
)
SELECT
    r.id,
    m.id,
    c.id,
    TRUE,
    NOW()
FROM "userAccess".roles r
CROSS JOIN "userAccess".modules m
INNER JOIN "userAccess".components c
    ON c."moduleId" = m.id
WHERE r.code = 'admin'
  AND m.code = 'user_management'
  AND NOT EXISTS
(
    SELECT 1
    FROM "userAccess"."rolePermissions" rp
    WHERE rp."roleId" = r.id
      AND rp."moduleId" = m.id
      AND rp."componentId" = c.id
);

UPDATE "userAccess"."rolePermissions" rp
SET
    "isActive" = TRUE,
    "updatedAt" = NOW()
FROM "userAccess".roles r,
     "userAccess".modules m
WHERE rp."roleId" = r.id
  AND rp."moduleId" = m.id
  AND r.code = 'admin'
  AND m.code = 'user_management';

BEGIN;

-- 1. Keep only admin account
DELETE FROM "auth"."account"
WHERE "accountId" <> 'admin@sstcloud.com.au';

-- 2. Keep only admin user
DELETE FROM "auth"."user"
WHERE email <> 'admin@sstcloud.com.au';

-- 3. Remove organisation links to users that will be deleted
UPDATE "master"."organisations"
SET "linkedUserProfileId" = NULL
WHERE "linkedUserProfileId" IN (
    SELECT id
    FROM "userAccess"."userProfiles"
    WHERE email <> 'admin@sstcloud.com.au'
);

-- 4. Keep only admin user profile
DELETE FROM "userAccess"."userProfiles"
WHERE email <> 'admin@sstcloud.com.au';

COMMIT;

-- ==========================================================
-- Admin delegate inherits full admin RFP pending list
-- reports.get_rfp_pendingrequest
--
-- When p_email is an active delegate of a user with the Admin role,
-- show the same pending set as Admin (not only assignee-matched rows).
-- Mirrors V147 for contract pending (get_pending_approval_submissions_by_email).
-- ==========================================================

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
        )
 SELECT fs.id AS "submissionId",
    fs."formSubmissionsCode",
    fs.status AS "submissionStatus",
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
            WHEN fs.status::text = ANY (ARRAY['pending approval'::character varying, 'refer back'::character varying]::text[]) THEN 'pendingApproval'::character varying
            WHEN (EXISTS ( SELECT 1
               FROM workflow."submissionApprovals" x
              WHERE x."submissionId" = fs.id AND x."approvalStatus"::text = 'esign-initiated'::text)) THEN 'esignInitiated'::character varying
            WHEN fs.status::text = ANY (ARRAY['approved'::character varying, 'completed'::character varying, 'executed'::character varying]::text[]) THEN 'approvedRequest'::character varying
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
    wl."delegationApproverId",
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
    COALESCE(wl."businessLogicEnabled", false) OR (EXISTS ( SELECT 1
           FROM workflow."workflowBusinessConditions" wbc
          WHERE wbc."workflowLevelId" = wl.id AND wbc."isActive" IS TRUE)) AS "hasWorkflowConditions",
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
            WHEN sa."approvalStatus"::text = ANY (ARRAY['approved'::character varying, 'rejected'::character varying, 'referback'::character varying]::text[]) THEN 'acted_approver'::text
            ELSE 'requestor_and_workflow'::text
        END AS involvement,
    cd.id AS "contractId",
    cd."contractCode",
    cd."contractName",
    cd."formSubmissionCode" AS "contractFormSubmissionCode",
    cd.status::text AS "contractRepositoryStatus",
    cd."isActive" AS "contractIsActive",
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


