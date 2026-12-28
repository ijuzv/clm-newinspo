-- V4__form_workflow_schema_updates.sql-- Theme: Form fields, workflow subset/approve-- Original Flyway range: V17 through V24 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V17__form_fields_modules_updates.sql  (Flyway V17)
--------------------------------------------------------------------------------

-- ============================================================
-- forms.formFields — businessLogic, showInList
-- ============================================================

ALTER TABLE forms."formFields"
ADD COLUMN IF NOT EXISTS "businessLogic" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE forms."formFields"
ADD COLUMN IF NOT EXISTS "showInList" BOOLEAN NOT NULL DEFAULT FALSE;

-- ============================================================
-- userAccess.features / modules — order
-- ============================================================

ALTER TABLE "userAccess".features
ADD COLUMN IF NOT EXISTS "order" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "userAccess".modules
ADD COLUMN IF NOT EXISTS "order" INTEGER NOT NULL DEFAULT 0;

-- ============================================================
-- userAccess.modules — logoUrl, pageUrl
-- ============================================================

ALTER TABLE "userAccess".modules
ADD COLUMN IF NOT EXISTS "logoUrl" TEXT;

ALTER TABLE "userAccess".modules
ADD COLUMN IF NOT EXISTS "pageUrl" TEXT;

-- ============================================================
-- forms.formSubmissions — allow status 'submitted'
-- ============================================================

ALTER TABLE forms."formSubmissions"
DROP CONSTRAINT IF EXISTS chk_formsubmissions_status;

ALTER TABLE forms."formSubmissions"
ADD CONSTRAINT chk_formsubmissions_status
CHECK (
    "status" IN (
        'draft',
        'submitted',
        'pending',
        'approved',
        'rejected',
        'referback',
        'esign-intiated',
        'completed',
        'fullfilled'
    )
);

--------------------------------------------------------------------------------
-- ORIGINAL: V18__add_user.sql  (Flyway V18)
--------------------------------------------------------------------------------

---------------------------------------------------------
-- Insert Auth User
---------------------------------------------------------

INSERT INTO auth."user"
(
    id,
    name,
    email,
    "emailVerified",
    "updatedAt"
)
SELECT
    'usr_cc3b9d0423bf',
    'Admin',
    'admin@sstcloud.com.au',
    TRUE,
    NOW()
WHERE NOT EXISTS
(
    SELECT 1
    FROM auth."user"
    WHERE email = 'admin@sstcloud.com.au'
);

---------------------------------------------------------
-- Insert Auth Account
---------------------------------------------------------

INSERT INTO auth.account
(
    id,
    "accountId",
    "providerId",
    "userId",
    password,
    "updatedAt"
)
SELECT
    gen_random_uuid()::text,
    'admin@sstcloud.com.au',
    'credential',
    u.id,
    'fa1efb107e92b68285b4b9269cf2caae:c283d628e17a56dd8bb36a7cbef5af53c3efa4401cfd3ce45b9477e2e033b3985c771c5a93277c51e3a8837af2b54676820c6a05d4941ae90a009298ca13d869',
    NOW()
FROM auth."user" u
WHERE u.id = 'usr_cc3b9d0423bf'
AND NOT EXISTS
(
    SELECT 1
    FROM auth.account a
    WHERE a."accountId" = 'admin@sstcloud.com.au'
      AND a."providerId" = 'credential'
);

--------------------------------------------------------------------------------
-- ORIGINAL: V19__schema_updates.sql  (Flyway V19)
--------------------------------------------------------------------------------

-- Step 1: rolePermissions references components and modules (must go first)
DELETE FROM "userAccess"."rolePermissions" rp
USING "userAccess".components c
INNER JOIN "userAccess".modules m
    ON m.id = c."moduleId"
INNER JOIN "userAccess".features f
    ON f.id = m."featureId"
WHERE rp."componentId" = c.id
  AND f.name = 'General'
  AND m.name = 'Contract'
  AND c.name = 'My Requests';

-- Step 2: components."moduleId" -> modules (delete My Requests before Contract)
DELETE FROM "userAccess".components c
USING "userAccess".modules m
INNER JOIN "userAccess".features f
    ON f.id = m."featureId"
WHERE c."moduleId" = m.id
  AND f.name = 'General'
  AND m.name = 'Contract'
  AND c.name = 'My Requests';

-- Step 3: modules."featureId" -> features (delete Contract before General)
DELETE FROM "userAccess".modules m
USING "userAccess".features f
WHERE m."featureId" = f.id
  AND f.name = 'General'
  AND m.name = 'Contract';

-- Step 4: features (delete General last)
DELETE FROM "userAccess".features
WHERE name = 'General';

-- ==========================================================
-- Seed Data - Overview > Dashboard > viewDashboadPage
-- ==========================================================

INSERT INTO "userAccess".features
(
    name,
    code
)
VALUES
(
    'Overview',
    'overview'
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO "userAccess".modules
(
    "featureId",
    name,
    code,
    description
)
SELECT
    f.id,
    'Dashboard',
    'dashboard',
    'View overview dashboards and summary metrics.'
FROM "userAccess".features f
WHERE f.code = 'overview'
ON CONFLICT (code) DO NOTHING;

INSERT INTO "userAccess".components
(
    "moduleId",
    name,
    code,
    description
)
SELECT
    m.id,
    'viewDashboadPage',
    'view_dashboad_page',
    'View dashboard page.'
FROM "userAccess".modules m
WHERE m.code = 'dashboard'
ON CONFLICT (code) DO NOTHING;

-- ==========================================================
-- Feature order
-- ==========================================================

UPDATE "userAccess".features
SET "order" = CASE name
    WHEN 'Overview' THEN 1
    WHEN 'Procurement' THEN 2
    WHEN 'Contract Lifecycle' THEN 3
    WHEN 'Finance' THEN 4
    WHEN 'Intelligence' THEN 5
    WHEN 'Settings' THEN 6
    ELSE "order"
END
WHERE name IN
(
    'Overview',
    'Procurement',
    'Contract Lifecycle',
    'Finance',
    'Intelligence',
    'Settings'
);

-- ==========================================================
-- Module order
-- ==========================================================

UPDATE "userAccess".modules
SET "order" = CASE name
    WHEN 'Dashboard' THEN 1
    WHEN 'Form Builder' THEN 1
    WHEN 'Contracts' THEN 1
    WHEN 'Purchase Orders' THEN 1
    WHEN 'Vendor Management' THEN 1

    WHEN 'AI Insights' THEN 2
    WHEN 'Workflow Builder' THEN 3
    WHEN 'Contract Finance' THEN 2
    WHEN 'Vendor Feedbacks' THEN 2

    WHEN 'AI Dashboard' THEN 1
    WHEN 'User Management' THEN 1
    WHEN 'RFP Management' THEN 2

    WHEN 'Proposals' THEN 4
    WHEN 'Notification Builder' THEN 4

    ELSE "order"
END
WHERE name IN
(
    'Dashboard',
    'AI Dashboard',
    'RFP Management',
    'Purchase Orders',
    'AI Insights',
    'User Management',
    'Workflow Builder',
    'Form Builder',
    'Notification Builder',
    'Contracts',
    'Proposals',
    'Contract Finance',
    'Vendor Feedbacks',
    'Vendor Management'
);

--add module url

UPDATE "userAccess".modules
SET
    "logoUrl" = 'BuildingOffice2Icon',
    "pageUrl" = '/vendor-management'
WHERE code = 'vendor_management';

UPDATE "userAccess".modules
SET
    "logoUrl" = 'ChatBubbleLeftRightIcon',
    "pageUrl" = '/vendor-feedbacks'
WHERE code = 'vendor_feedbacks';

UPDATE "userAccess".modules
SET
    "logoUrl" = 'DocumentMagnifyingGlassIcon',
    "pageUrl" = '/rfp-management'
WHERE code = 'rfp_management';

UPDATE "userAccess".modules
SET
    "logoUrl" = 'DocumentDuplicateIcon',
    "pageUrl" = '/proposals'
WHERE code = 'proposals';

UPDATE "userAccess".modules
SET
    "logoUrl" = 'DocumentTextIcon',
    "pageUrl" = '/contracts'
WHERE code = 'contracts';

UPDATE "userAccess".modules
SET
    "logoUrl" = 'ShoppingCartIcon',
    "pageUrl" = '/purchase-orders'
WHERE code = 'purchase_orders';

UPDATE "userAccess".modules
SET
    "logoUrl" = 'BanknotesIcon',
    "pageUrl" = '/contract-finance'
WHERE code = 'contract_finance';

UPDATE "userAccess".modules
SET
    "logoUrl" = 'ChartBarIcon',
    "pageUrl" = '/ai-dashboard'
WHERE code = 'ai_dashboard';

UPDATE "userAccess".modules
SET
    "logoUrl" = 'SparklesIcon',
    "pageUrl" = '/ai-insights'
WHERE code = 'ai_insights';

UPDATE "userAccess".modules
SET
    "logoUrl" = 'UsersIcon',
    "pageUrl" = '/user-management'
WHERE code = 'user_management';

UPDATE "userAccess".modules
SET
    "logoUrl" = 'RectangleGroupIcon',
    "pageUrl" = '/form-builder'
WHERE code = 'form_builder';

UPDATE "userAccess".modules
SET
    "logoUrl" = 'QueueListIcon',
    "pageUrl" = '/workflows'
WHERE code = 'workflow_builder';

UPDATE "userAccess".modules
SET
    "logoUrl" = 'BellIcon',
    "pageUrl" = '/notification-templates'
WHERE code = 'notification_builder';

UPDATE "userAccess".modules
SET
    "logoUrl" = 'Squares2X2Icon',
    "pageUrl" = '/dashboard'
WHERE code = 'dashboard';

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "slaEnabled" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "slaDuration" INTEGER;

ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "slaUnit" VARCHAR(10)
CONSTRAINT chk_submissionApprovals_slaUnit
CHECK (
    "slaUnit" IS NULL OR
    "slaUnit" IN ('hours', 'days', 'weeks')
);

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "slaAutoApproveEnabled" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "slaEsclateToManager" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "slaEsclateNotificationSent" INTEGER NOT NULL DEFAULT 0;

------------------------------------------------------------
-- Approval Configuration
------------------------------------------------------------

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "approveQuestionairePopup" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "approveQuestionnaireFormTemplateId" UUID;

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "approvalNotificationToRequester" BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "approvalNotificationToNextApprover" BOOLEAN NOT NULL DEFAULT TRUE;

------------------------------------------------------------
-- E-Sign Configuration
------------------------------------------------------------

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "esignEnabled" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "witnessEsignEnabled" BOOLEAN NOT NULL DEFAULT FALSE;

------------------------------------------------------------
-- Reject Configuration
------------------------------------------------------------

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "rejectCommentsRequired" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "rejectQuestionnairePopup" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "rejectQuestionnaireFormTemplateId" UUID;

------------------------------------------------------------
-- Refer Back Configuration
------------------------------------------------------------

ALTER TABLE workflow."submissionApprovals"
    ADD COLUMN IF NOT EXISTS "referbackCommentsRequired" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "referbackReinitiateFlow" VARCHAR(20)
CONSTRAINT chk_submissionApprovals_referbackReinitiateFlow
CHECK (
    "referbackReinitiateFlow" IS NULL OR
    "referbackReinitiateFlow" IN ('resume', 'restart')
);

ALTER TABLE "userAccess".components
ADD COLUMN IF NOT EXISTS "order" INT NOT NULL DEFAULT 0;

UPDATE "userAccess".components AS c
SET "order" = v.display_order
FROM
(
    VALUES
        -- Vendor Management
        ('view_vendor_page', 1),
        ('add_vendor_page', 2),

        -- Vendor Feedbacks
        ('view_vendor_feedback_page', 1),

        -- RFP Management
        ('view_rfp_page', 1),
        ('add_rfp_page', 2),
        ('view_all_tab', 3),
        ('view_open_tab', 4),
        ('view_closed_tab', 5),

        -- Proposals
        ('view_proposals_page', 1),
        ('award_create_contract_page', 2),
        ('add_winner_page', 3),

        -- Contracts
        ('view_contract_page', 1),
        ('add_contract_page', 2),
        ('detailed_contract_page', 3),
        ('view_contract_my_request_tab', 4),
        ('view_contract_team_request_tab', 5),
        ('view_contract_approve_list_tab', 6),
        ('view_contract_approved_list_tab', 7),
        ('view_contract_esign_initiated_tab', 8),

        -- Contract Finance
        ('view_contract_finance_page', 1),

        -- AI Dashboard
        ('view_ai_dashboard_page', 1),

        -- AI Insights
        ('view_ai_insights_page', 1),

        -- Form Builder
        ('view_form_builder_page', 1),
        ('add_form_builder_page', 2),
        ('detailed_form_builder_page', 3),
        ('view_form_builder_published_tab', 4),
        ('view_form_builder_draft_tab', 5),
        ('view_form_builder_in_active_tab', 6),

        -- Workflow Builder
        ('view_workflow_builder_page', 1),
        ('add_workflow_builder_page', 2),
        ('detailed_workflow_builder_page', 3),

        -- User Management
        ('view_user_page', 1),
        ('add_user_page', 2),
        ('delete_user_page', 3),
        ('detailed_user_page', 4),
        ('view_user_tab', 5),
        ('view_department_tab', 6),
        ('add_department_page', 7),
        ('delete_department_page', 8),
        ('detailed_department_page', 9),
        ('view_roles_tab', 10),
        ('add_roles_page', 11),
        ('delete_roles_page', 12),
        ('detailed_roles_page', 13),
        ('view_feature_table', 14),
        ('view_modules_tab', 15),
        ('view_permission_tab', 16),

        -- Notification Builder
        ('view_notification_builder_page', 1),
        ('add_notification_builder_page', 2),
        ('detailed_notification_builder_page', 3)

) AS v(code, display_order)
WHERE c.code = v.code;

--------------------------------------------------------------------------------
-- ORIGINAL: V20__workflow_submission_subset.sql  (Flyway V20)
--------------------------------------------------------------------------------

-- ==========================================================
-- Add Group Approval Resolution
-- ==========================================================

ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "groupApprovalResolution" VARCHAR(20);

ALTER TABLE workflow."submissionApprovals"
DROP CONSTRAINT IF EXISTS "workflowLevelOptions_groupApprovalResolution_check";

ALTER TABLE workflow."submissionApprovals"
ADD CONSTRAINT "workflowLevelOptions_groupApprovalResolution_check"
CHECK (
    "groupApprovalResolution" IS NULL
    OR "groupApprovalResolution" IN ('anyone', 'everyone', 'majority')
);

-- ==========================================================
-- Submission Approval Subset
-- ==========================================================

CREATE TABLE IF NOT EXISTS workflow."submissionApprovalsSubset"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "submissionId" UUID NOT NULL,
    "workflowLevelId" UUID NOT NULL,

    "departmentId" UUID,
    "roleId" UUID,
    "userId" UUID,

    "approvalStatus" VARCHAR(20) NOT NULL DEFAULT 'pending',

    "actionAt" TIMESTAMPTZ,
    comments TEXT,

    "slaExceedsAt" TIMESTAMPTZ,

    "isAutoApproved" BOOLEAN NOT NULL DEFAULT FALSE,

    "esignInitiatedAt" TIMESTAMPTZ,
    "esignCompletedAt" TIMESTAMPTZ,

    "witnessName" VARCHAR(100),
    "witnessEmail" VARCHAR(100),

    "witnessSignInitiatedAt" TIMESTAMPTZ,
    "witnessSignCompletedAt" TIMESTAMPTZ,

    "envelopeId" TEXT,
    "envelopeStatus" VARCHAR(20),
    "envelopsummary" JSON,

    "esignDocumentUrl" TEXT,

    "slaEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
    "slaDuration" INTEGER,
    "slaUnit" VARCHAR(10),

    "slaAutoApproveEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
    "slaEsclateToManager" BOOLEAN NOT NULL DEFAULT FALSE,
    "slaEsclateNotificationSent" INTEGER NOT NULL DEFAULT 0,

    "approveQuestionairePopup" BOOLEAN NOT NULL DEFAULT FALSE,
    "approveQuestionnaireFormTemplateId" UUID,

    "approvalNotificationToRequester" BOOLEAN NOT NULL DEFAULT TRUE,
    "approvalNotificationToNextApprover" BOOLEAN NOT NULL DEFAULT TRUE,

    "esignEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
    "witnessEsignEnabled" BOOLEAN NOT NULL DEFAULT FALSE,

    "rejectCommentsRequired" BOOLEAN NOT NULL DEFAULT FALSE,
    "rejectQuestionnairePopup" BOOLEAN NOT NULL DEFAULT FALSE,
    "rejectQuestionnaireFormTemplateId" UUID,

    "referbackCommentsRequired" BOOLEAN NOT NULL DEFAULT FALSE,
    "referbackReinitiateFlow" VARCHAR(20),

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "createdBy" UUID,
    "updatedBy" UUID,

    CONSTRAINT uq_submission_approval_subset
        UNIQUE ("submissionId","workflowLevelId"),

    CONSTRAINT chk_submissionapproval_subset_status
        CHECK ("approvalStatus" IN
            ('pending','upcoming','approved','reject','refer_back')),

    CONSTRAINT chk_submissionapproval_subset_slaunit
        CHECK (
            "slaUnit" IS NULL
            OR "slaUnit" IN ('hours','days','weeks')
        ),

    CONSTRAINT chk_submissionapproval_subset_referback
        CHECK (
            "referbackReinitiateFlow" IS NULL
            OR "referbackReinitiateFlow" IN ('resume','restart')
        ),

    CONSTRAINT fk_submission_subset_submission
        FOREIGN KEY ("submissionId")
        REFERENCES forms."formSubmissions"(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_submission_subset_workflow_level
        FOREIGN KEY ("workflowLevelId")
        REFERENCES workflow."workflowLevels"(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_submission_subset_department
        FOREIGN KEY ("departmentId")
        REFERENCES "userAccess".departments(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_submission_subset_role
        FOREIGN KEY ("roleId")
        REFERENCES "userAccess".roles(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_submission_subset_user
        FOREIGN KEY ("userId")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE SET NULL
        ON UPDATE CASCADE,

    CONSTRAINT fk_submission_subset_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT fk_submission_subset_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_submission_subset_submission
ON workflow."submissionApprovalsSubset" ("submissionId");

CREATE INDEX IF NOT EXISTS idx_submission_subset_workflow_level
ON workflow."submissionApprovalsSubset" ("workflowLevelId");

CREATE INDEX IF NOT EXISTS idx_submission_subset_department
ON workflow."submissionApprovalsSubset" ("departmentId");

CREATE INDEX IF NOT EXISTS idx_submission_subset_role
ON workflow."submissionApprovalsSubset" ("roleId");

CREATE INDEX IF NOT EXISTS idx_submission_subset_user
ON workflow."submissionApprovalsSubset" ("userId");

CREATE INDEX IF NOT EXISTS idx_submission_subset_status
ON workflow."submissionApprovalsSubset" ("approvalStatus");

CREATE INDEX IF NOT EXISTS idx_submission_subset_active
ON workflow."submissionApprovalsSubset" ("isActive");


-- ==========================================================
-- Submission Subset Questionnaires
-- ==========================================================

CREATE TABLE IF NOT EXISTS workflow."submissionSubsetQuestionnaires"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "submissionApprovalSubsetId" UUID NOT NULL,

    "formTemplateId" UUID NOT NULL,

    "fieldId" UUID NOT NULL,

    "optionValueRef" UUID,

    "valueText" TEXT,
    "valueNum" DOUBLE PRECISION,
    "valueBool" BOOLEAN,
    "valueDate" DATE,
    "valueTs" TIMESTAMPTZ,

    "dateFrom" DATE,
    "dateTo" DATE,

    "dialCode" VARCHAR(5),
    "phoneNumber" VARCHAR(20),

    "currencyCode" VARCHAR(3),

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "createdBy" UUID,
    "updatedBy" UUID,

    CONSTRAINT fk_subset_questionnaire_submission
        FOREIGN KEY ("submissionApprovalSubsetId")
        REFERENCES workflow."submissionApprovalsSubset"(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_subset_questionnaire_form_template
        FOREIGN KEY ("formTemplateId")
        REFERENCES forms."formTemplates"(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_subset_questionnaire_field
        FOREIGN KEY ("fieldId")
        REFERENCES forms."formFields"(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_subset_questionnaire_option
        FOREIGN KEY ("optionValueRef")
        REFERENCES forms."formFieldInputOptions"(id)
        ON DELETE SET NULL,

    CONSTRAINT fk_subset_questionnaire_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT fk_subset_questionnaire_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_subset_questionnaire_submission
ON workflow."submissionSubsetQuestionnaires"
("submissionApprovalSubsetId");

CREATE INDEX IF NOT EXISTS idx_subset_questionnaire_form_template
ON workflow."submissionSubsetQuestionnaires"
("formTemplateId");

CREATE INDEX IF NOT EXISTS idx_subset_questionnaire_field
ON workflow."submissionSubsetQuestionnaires"
("fieldId");

CREATE INDEX IF NOT EXISTS idx_subset_questionnaire_option
ON workflow."submissionSubsetQuestionnaires"
("optionValueRef");

CREATE INDEX IF NOT EXISTS idx_subset_questionnaire_active
ON workflow."submissionSubsetQuestionnaires"
("isActive");

--------------------------------------------------------------------------------
-- ORIGINAL: V21__workflow_approve_schema_update.sql  (Flyway V21)
--------------------------------------------------------------------------------

-- ==========================================================
-- Add Group Approval Resolution
-- ==========================================================

ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "groupApprovalResolution" VARCHAR(20);

ALTER TABLE workflow."submissionApprovals"
DROP CONSTRAINT IF EXISTS "workflowLevelOptions_groupApprovalResolution_check";

ALTER TABLE workflow."submissionApprovals"
ADD CONSTRAINT "workflowLevelOptions_groupApprovalResolution_check"
CHECK (
    "groupApprovalResolution" IS NULL
    OR "groupApprovalResolution" IN ('anyone', 'everyone', 'majority')
);

-- ==========================================================
-- Submission Approval Subset
-- ==========================================================

CREATE TABLE IF NOT EXISTS workflow."submissionApprovalsSubset"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "submissionId" UUID NOT NULL,
    "workflowLevelId" UUID NOT NULL,

    "departmentId" UUID,
    "roleId" UUID,
    "userId" UUID,

    "approvalStatus" VARCHAR(20) NOT NULL DEFAULT 'pending',

    "actionAt" TIMESTAMPTZ,
    comments TEXT,

    "slaExceedsAt" TIMESTAMPTZ,

    "isAutoApproved" BOOLEAN NOT NULL DEFAULT FALSE,

    "esignInitiatedAt" TIMESTAMPTZ,
    "esignCompletedAt" TIMESTAMPTZ,

    "witnessName" VARCHAR(100),
    "witnessEmail" VARCHAR(100),

    "witnessSignInitiatedAt" TIMESTAMPTZ,
    "witnessSignCompletedAt" TIMESTAMPTZ,

    "envelopeId" TEXT,
    "envelopeStatus" VARCHAR(20),
    "envelopsummary" JSON,

    "esignDocumentUrl" TEXT,

    "slaEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
    "slaDuration" INTEGER,
    "slaUnit" VARCHAR(10),

    "slaAutoApproveEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
    "slaEsclateToManager" BOOLEAN NOT NULL DEFAULT FALSE,
    "slaEsclateNotificationSent" INTEGER NOT NULL DEFAULT 0,

    "approveQuestionairePopup" BOOLEAN NOT NULL DEFAULT FALSE,
    "approveQuestionnaireFormTemplateId" UUID,

    "approvalNotificationToRequester" BOOLEAN NOT NULL DEFAULT TRUE,
    "approvalNotificationToNextApprover" BOOLEAN NOT NULL DEFAULT TRUE,

    "esignEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
    "witnessEsignEnabled" BOOLEAN NOT NULL DEFAULT FALSE,

    "rejectCommentsRequired" BOOLEAN NOT NULL DEFAULT FALSE,
    "rejectQuestionnairePopup" BOOLEAN NOT NULL DEFAULT FALSE,
    "rejectQuestionnaireFormTemplateId" UUID,

    "referbackCommentsRequired" BOOLEAN NOT NULL DEFAULT FALSE,
    "referbackReinitiateFlow" VARCHAR(20),

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "createdBy" UUID,
    "updatedBy" UUID,

    CONSTRAINT uq_submission_approval_subset
        UNIQUE ("submissionId","workflowLevelId"),

    CONSTRAINT chk_submissionapproval_subset_status
        CHECK ("approvalStatus" IN
            ('pending','upcoming','approved','reject','refer_back')),

    CONSTRAINT chk_submissionapproval_subset_slaunit
        CHECK (
            "slaUnit" IS NULL
            OR "slaUnit" IN ('hours','days','weeks')
        ),

    CONSTRAINT chk_submissionapproval_subset_referback
        CHECK (
            "referbackReinitiateFlow" IS NULL
            OR "referbackReinitiateFlow" IN ('resume','restart')
        ),

    CONSTRAINT fk_submission_subset_submission
        FOREIGN KEY ("submissionId")
        REFERENCES forms."formSubmissions"(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_submission_subset_workflow_level
        FOREIGN KEY ("workflowLevelId")
        REFERENCES workflow."workflowLevels"(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_submission_subset_department
        FOREIGN KEY ("departmentId")
        REFERENCES "userAccess".departments(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_submission_subset_role
        FOREIGN KEY ("roleId")
        REFERENCES "userAccess".roles(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_submission_subset_user
        FOREIGN KEY ("userId")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE SET NULL
        ON UPDATE CASCADE,

    CONSTRAINT fk_submission_subset_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT fk_submission_subset_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_submission_subset_submission
ON workflow."submissionApprovalsSubset" ("submissionId");

CREATE INDEX IF NOT EXISTS idx_submission_subset_workflow_level
ON workflow."submissionApprovalsSubset" ("workflowLevelId");

CREATE INDEX IF NOT EXISTS idx_submission_subset_department
ON workflow."submissionApprovalsSubset" ("departmentId");

CREATE INDEX IF NOT EXISTS idx_submission_subset_role
ON workflow."submissionApprovalsSubset" ("roleId");

CREATE INDEX IF NOT EXISTS idx_submission_subset_user
ON workflow."submissionApprovalsSubset" ("userId");

CREATE INDEX IF NOT EXISTS idx_submission_subset_status
ON workflow."submissionApprovalsSubset" ("approvalStatus");

CREATE INDEX IF NOT EXISTS idx_submission_subset_active
ON workflow."submissionApprovalsSubset" ("isActive");


-- ==========================================================
-- Submission Subset Questionnaires
-- ==========================================================

CREATE TABLE IF NOT EXISTS workflow."submissionSubsetQuestionnaires"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "submissionApprovalSubsetId" UUID NOT NULL,

    "formTemplateId" UUID NOT NULL,

    "fieldId" UUID NOT NULL,

    "optionValueRef" UUID,

    "valueText" TEXT,
    "valueNum" DOUBLE PRECISION,
    "valueBool" BOOLEAN,
    "valueDate" DATE,
    "valueTs" TIMESTAMPTZ,

    "dateFrom" DATE,
    "dateTo" DATE,

    "dialCode" VARCHAR(5),
    "phoneNumber" VARCHAR(20),

    "currencyCode" VARCHAR(3),

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "createdBy" UUID,
    "updatedBy" UUID,

    CONSTRAINT fk_subset_questionnaire_submission
        FOREIGN KEY ("submissionApprovalSubsetId")
        REFERENCES workflow."submissionApprovalsSubset"(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_subset_questionnaire_form_template
        FOREIGN KEY ("formTemplateId")
        REFERENCES forms."formTemplates"(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_subset_questionnaire_field
        FOREIGN KEY ("fieldId")
        REFERENCES forms."formFields"(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_subset_questionnaire_option
        FOREIGN KEY ("optionValueRef")
        REFERENCES forms."formFieldInputOptions"(id)
        ON DELETE SET NULL,

    CONSTRAINT fk_subset_questionnaire_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT fk_subset_questionnaire_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_subset_questionnaire_submission
ON workflow."submissionSubsetQuestionnaires"
("submissionApprovalSubsetId");

CREATE INDEX IF NOT EXISTS idx_subset_questionnaire_form_template
ON workflow."submissionSubsetQuestionnaires"
("formTemplateId");

CREATE INDEX IF NOT EXISTS idx_subset_questionnaire_field
ON workflow."submissionSubsetQuestionnaires"
("fieldId");

CREATE INDEX IF NOT EXISTS idx_subset_questionnaire_option
ON workflow."submissionSubsetQuestionnaires"
("optionValueRef");

CREATE INDEX IF NOT EXISTS idx_subset_questionnaire_active
ON workflow."submissionSubsetQuestionnaires"
("isActive");

--------------------------------------------------------------------------------
-- ORIGINAL: V22__workflow_finalapproval_update.sql  (Flyway V22)
--------------------------------------------------------------------------------

-- ==========================================================
-- Runtime final approver flag
-- ==========================================================

ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "isFinalApprover" BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_submission_approvals_final
ON workflow."submissionApprovals" ("submissionId", "isFinalApprover")
WHERE "isFinalApprover" = TRUE;


-- ==========================================================
-- Approve Comments Required
-- ==========================================================

ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "approveCommentsRequired" BOOLEAN NOT NULL DEFAULT FALSE;


-- ==========================================================
-- Fix typo: esign-intiated -> esign-initiated
-- ==========================================================

UPDATE forms."formSubmissions"
SET "status" = 'esign-initiated'
WHERE "status" = 'esign-intiated';


-- ==========================================================
-- Recreate Status Check Constraint
-- ==========================================================

ALTER TABLE forms."formSubmissions"
DROP CONSTRAINT IF EXISTS chk_formsubmissions_status;

ALTER TABLE forms."formSubmissions"
ADD CONSTRAINT chk_formsubmissions_status
CHECK (
    "status" IN (
        'draft',
        'submitted',
        'pending',
        'approved',
        'rejected',
        'referback',
        'esign-initiated',
        'completed',
        'fullfilled'
    )
);

--------------------------------------------------------------------------------
-- ORIGINAL: V23__form_mandatory_fields_update.sql  (Flyway V23)
--------------------------------------------------------------------------------

-- Add requestor and contract details columns

ALTER TABLE forms."formSubmissions"
    ADD COLUMN IF NOT EXISTS "requestorName" VARCHAR(100);

ALTER TABLE forms."formSubmissions"
    ADD COLUMN IF NOT EXISTS "requestorEmail" VARCHAR(100);

ALTER TABLE forms."formSubmissions"
    ADD COLUMN IF NOT EXISTS "contractStartDate" DATE;

ALTER TABLE forms."formSubmissions"
    ADD COLUMN IF NOT EXISTS "contractEndDate" DATE;

ALTER TABLE forms."formSubmissions"
    ADD COLUMN IF NOT EXISTS "budgetCurrency" VARCHAR(3);

ALTER TABLE forms."formSubmissions"
    ADD COLUMN IF NOT EXISTS "budgetValue" DECIMAL(12,2);

--------------------------------------------------------------------------------
-- ORIGINAL: V24__schema_update.sql  (Flyway V24)
--------------------------------------------------------------------------------

-- ==========================================================
-- Rename Finance → Contract Management
-- Rename Purchase Orders → Contracts Repository
-- Update / add contract repository page permissions
-- ==========================================================

-- 1) Feature: Finance → Contract Management
UPDATE "userAccess".features
SET
    name = 'Contract Management',
    code = 'contract_management',
    "updatedAt" = NOW()
WHERE code = 'finance'
   OR name = 'Finance';

-- 2) Module: Purchase Orders → Contracts Repository
UPDATE "userAccess".modules
SET
    name = 'Contract Repository',
    code = 'contract_repository',
    "logoUrl" = 'FolderOpenIcon',
    "pageUrl" = '/contact-repository',
    description = 'View and manage contracts repository.',
    "updatedAt" = NOW()
WHERE code = 'purchase_orders'
   OR lower(name) = lower('Purchase Orders')
   OR lower(name) = lower('purchase order');

-- 3a) Component: View Purchase Page → View Contract Repository Page
UPDATE "userAccess".components
SET
    name = 'View Contract Repository Page',
    code = 'view_contract_repository_page',
    description = 'View contract repository page',
    "updatedAt" = NOW()
WHERE code = 'view_purchase_page'
   OR name = 'View Purchase Page';

-- 3b) Component: add Detail Contract Repository Page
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
    'Detail Contract Repository Page',
    'detail_contract_repository_page',
    'View contract repository details',
    2
FROM "userAccess".modules m
WHERE m.code = 'contract_repository'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess".components c
      WHERE c.code = 'detail_contract_repository_page'
  );

-- Keep view permission order at 1 after rename
UPDATE "userAccess".components
SET
    "order" = 1,
    "updatedAt" = NOW()
WHERE code = 'view_contract_repository_page';

-- ==========================================================
-- Seed organisations (vendors)
-- createdBy / updatedBy = admin user from V16
-- ==========================================================

INSERT INTO master.organisations
(
    "organisationCode",
    "organisationName",
    "legalName",
    "tradeName",
    "organisationType",
    industry,
    description,
    email,
    phone,
    "contactPersonName",
    "websiteUrl",
    "addressLine1",
    "zipCode",
    "isActive",
    "createdBy",
    "updatedBy"
)
SELECT
    v.code,
    v.name,
    v.legal_name,
    v.trade_name,
    v.org_type,
    v.industry,
    v.description,
    v.email,
    v.phone,
    v.contact_person,
    v.website,
    v.address_line1,
    v.zip_code,
    TRUE,
    admin.id,
    admin.id
FROM (
    VALUES
        (
            'SST',
            'SST',
            'SST Technologies Private Limited',
            'SST',
            'vendor',
            'Technology',
            'Primary vendor organisation (SST).',
            'contact@sst.example.com',
            '+91-9876543210',
            'SST Admin',
            'https://www.sst.example.com',
            'Tech Park, Chennai',
            '600001'
        ),
        (
            'ACME',
            'Acme Corporation',
            'Acme Corporation Limited',
            'Acme',
            'vendor',
            'Manufacturing',
            'Example vendor organisation for local testing.',
            'vendor@acme.example.com',
            '+91-9123456780',
            'Jane Vendor',
            'https://www.acme.example.com',
            'Industrial Estate, Bengaluru',
            '560001'
        )
) AS v(
    code,
    name,
    legal_name,
    trade_name,
    org_type,
    industry,
    description,
    email,
    phone,
    contact_person,
    website,
    address_line1,
    zip_code
)
CROSS JOIN (
    SELECT id
    FROM "userAccess"."userProfiles"
    WHERE email = 'admin@sstcloud.com.au'
    LIMIT 1
) admin
WHERE NOT EXISTS (
    SELECT 1
    FROM master.organisations o
    WHERE o."organisationCode" = v.code
);

-- ==========================================================
-- Seed notification template types (workflow / approval)
-- ==========================================================

INSERT INTO notifications."notificationTemplateTypes"
(
    name,
    code,
    description
)
SELECT
    v.name,
    v.code,
    v.description
FROM (
    VALUES
        (
            'Auto Approved',
            'auto_approved',
            'Notification when a request is automatically approved (e.g. SLA auto-approve).'
        ),
        (
            'Escalated',
            'escalated',
            'Notification when an approval is escalated (e.g. to reporting manager).'
        ),
        (
            'Pending',
            'pending',
            'Notification when an item is awaiting approval or action.'
        )
) AS v(name, code, description)
WHERE NOT EXISTS (
    SELECT 1
    FROM notifications."notificationTemplateTypes" t
    WHERE t.code = v.code
);

-- ==========================================================
-- submissionApprovals: reporting-manager approver flag
-- ==========================================================

ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "isReportingManager" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "delegateUserId" UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_submission_approvals_delegate_user_id'
    ) THEN
        ALTER TABLE workflow."submissionApprovals"
        ADD CONSTRAINT fk_submission_approvals_delegate_user_id
            FOREIGN KEY ("delegateUserId")
            REFERENCES "userAccess"."userProfiles"(id)
            ON UPDATE CASCADE
            ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_submission_approvals_delegate_user
ON workflow."submissionApprovals"("delegateUserId");

-- ==========================================================
-- Departments (userAccess.departments)
-- General may already exist from V16
-- ==========================================================

INSERT INTO "userAccess".departments
(
    name,
    code,
    description
)
SELECT
    v.name,
    v.code,
    v.description
FROM (
    VALUES
        ('General', 'general', 'General department'),
        ('Technology', 'technology', 'Technology department'),
        (
            'Finance & Investments',
            'finance_investments',
            'Finance and investments department'
        ),
        ('Operations', 'operations', 'Operations department'),
        ('Commercial', 'commercial', 'Commercial department'),
        (
            'Risk, Legal and Integrity',
            'risk_legal_integrity',
            'Risk, legal and integrity department'
        )
) AS v(name, code, description)
WHERE NOT EXISTS (
    SELECT 1
    FROM "userAccess".departments d
    WHERE d.code = v.code
);

-- ==========================================================
-- Roles (Contracts module permissions)
-- ==========================================================

INSERT INTO "userAccess".roles
(
    name,
    code,
    description
)
SELECT
    v.name,
    v.code,
    v.description
FROM (
    VALUES
        ('Requester', 'requester', 'Guest user'),
        ('EGM', 'egm', 'Executive General Manager'),
        ('Technology', 'technology', 'Technology'),
        ('Legal', 'legal', 'Legal'),
        ('Insurance', 'insurance', 'Insurance'),
        ('Finance', 'finance', 'Finance'),
        ('CFO', 'cfo', 'Chief Financial Officer'),
        ('CEO', 'ceo', 'Chief Executive Officer')
) AS v(name, code, description)
WHERE NOT EXISTS (
    SELECT 1
    FROM "userAccess".roles r
    WHERE r.code = v.code
);

-- ==========================================================
-- rolePermissions: Contracts module components per role
-- ==========================================================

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
FROM (
    VALUES
        -- Requester
        ('requester', 'view_contract_page'),
        ('requester', 'add_contract_page'),
        ('requester', 'detailed_contract_page'),
        ('requester', 'view_contract_my_request_tab'),

        -- EGM
        ('egm', 'view_contract_page'),
        ('egm', 'add_contract_page'),
        ('egm', 'detailed_contract_page'),
        ('egm', 'view_contract_my_request_tab'),
        ('egm', 'view_contract_approve_list_tab'),
        ('egm', 'view_contract_approved_list_tab'),
        ('egm', 'view_contract_esign_initiated_tab'),

        -- Technology (role)
        ('technology', 'view_contract_page'),
        ('technology', 'add_contract_page'),
        ('technology', 'detailed_contract_page'),
        ('technology', 'view_contract_my_request_tab'),
        ('technology', 'view_contract_approve_list_tab'),
        ('technology', 'view_contract_approved_list_tab'),
        ('technology', 'view_contract_esign_initiated_tab'),

        -- Legal
        ('legal', 'view_contract_page'),
        ('legal', 'add_contract_page'),
        ('legal', 'detailed_contract_page'),
        ('legal', 'view_contract_my_request_tab'),
        ('legal', 'view_contract_approve_list_tab'),
        ('legal', 'view_contract_approved_list_tab'),
        ('legal', 'view_contract_esign_initiated_tab'),
        ('legal', 'view_contract_team_request_tab'),

        -- Insurance
        ('insurance', 'view_contract_page'),
        ('insurance', 'add_contract_page'),
        ('insurance', 'detailed_contract_page'),
        ('insurance', 'view_contract_my_request_tab'),
        ('insurance', 'view_contract_approve_list_tab'),
        ('insurance', 'view_contract_approved_list_tab'),
        ('insurance', 'view_contract_esign_initiated_tab'),
        ('insurance', 'view_contract_team_request_tab'),

        -- Finance (role)
        ('finance', 'view_contract_page'),
        ('finance', 'add_contract_page'),
        ('finance', 'detailed_contract_page'),
        ('finance', 'view_contract_my_request_tab'),
        ('finance', 'view_contract_approve_list_tab'),
        ('finance', 'view_contract_approved_list_tab'),
        ('finance', 'view_contract_esign_initiated_tab'),
        ('finance', 'view_contract_team_request_tab'),

        -- CFO
        ('cfo', 'view_contract_page'),
        ('cfo', 'add_contract_page'),
        ('cfo', 'detailed_contract_page'),
        ('cfo', 'view_contract_my_request_tab'),
        ('cfo', 'view_contract_approve_list_tab'),
        ('cfo', 'view_contract_approved_list_tab'),
        ('cfo', 'view_contract_esign_initiated_tab'),
        ('cfo', 'view_contract_team_request_tab'),

        -- CEO
        ('ceo', 'view_contract_page'),
        ('ceo', 'add_contract_page'),
        ('ceo', 'detailed_contract_page'),
        ('ceo', 'view_contract_my_request_tab'),
        ('ceo', 'view_contract_approve_list_tab'),
        ('ceo', 'view_contract_approved_list_tab'),
        ('ceo', 'view_contract_esign_initiated_tab'),
        ('ceo', 'view_contract_team_request_tab')
) AS v(role_code, component_code)
INNER JOIN "userAccess".roles r
    ON r.code = v.role_code
INNER JOIN "userAccess".modules m
    ON m.code = 'contracts'
INNER JOIN "userAccess".components c
    ON c.code = v.component_code
   AND c."moduleId" = m.id
WHERE NOT EXISTS (
    SELECT 1
    FROM "userAccess"."rolePermissions" rp
    WHERE rp."roleId" = r.id
      AND rp."moduleId" = m.id
      AND rp."componentId" = c.id
);
