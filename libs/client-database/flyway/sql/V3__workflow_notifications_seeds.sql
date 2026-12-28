-- V3__workflow_notifications_seeds.sql-- Theme: Workflow, notifications, feature/user seeds-- Original Flyway range: V10 through V16 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V10__forms_workflows.sql  (Flyway V10)
--------------------------------------------------------------------------------

-- Forms + workflow runtime tables (tenant DB)
CREATE SCHEMA IF NOT EXISTS workflow;

-- Circular FKs (forms.workflowId <-> workflows.formId): create without them, then add via ALTER.
CREATE TABLE IF NOT EXISTS workflow.workflows (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "ownerId" TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    definition JSONB NOT NULL DEFAULT '{"nodes":[],"edges":[]}'::jsonb,
    status TEXT NOT NULL DEFAULT 'draft',
    "formId" UUID,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workflow.forms (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "ownerId" TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    schema JSONB NOT NULL DEFAULT '{}'::jsonb,
    "formType" TEXT NOT NULL DEFAULT 'general',
    status TEXT NOT NULL DEFAULT 'draft',
    "workflowId" UUID,
    "approverId" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE workflow.workflows
    ADD CONSTRAINT workflows_formId_fkey
    FOREIGN KEY ("formId") REFERENCES workflow.forms(id) ON DELETE SET NULL;

ALTER TABLE workflow.forms
    ADD CONSTRAINT forms_workflowId_fkey
    FOREIGN KEY ("workflowId") REFERENCES workflow.workflows(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS workflow.submissions (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "formId" UUID NOT NULL REFERENCES workflow.forms(id) ON DELETE CASCADE,
    "submitterId" TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'pending',
    "currentApproverId" TEXT,
    "workflowRunId" UUID,
    "workflowId" UUID REFERENCES workflow.workflows(id) ON DELETE SET NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workflow."workflowRuns" (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "workflowId" UUID NOT NULL REFERENCES workflow.workflows(id) ON DELETE CASCADE,
    "submissionId" UUID NOT NULL UNIQUE REFERENCES workflow.submissions(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'running',
    "currentNodeId" TEXT,
    context JSONB NOT NULL DEFAULT '{}'::jsonb,
    "definitionSnapshot" JSONB NOT NULL DEFAULT '{}'::jsonb,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workflow."workflowTasks" (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "runId" UUID NOT NULL REFERENCES workflow."workflowRuns"(id) ON DELETE CASCADE,
    "nodeId" TEXT NOT NULL,
    "assigneeId" TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    "sequenceOrder" INT NOT NULL DEFAULT 0,
    "dueAt" TIMESTAMPTZ,
    "decidedAt" TIMESTAMPTZ,
    comment TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workflow."approvalActions" (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "submissionId" UUID NOT NULL REFERENCES workflow.submissions(id) ON DELETE CASCADE,
    "actorId" TEXT NOT NULL,
    action TEXT NOT NULL,
    comment TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workflows_owner ON workflow.workflows("ownerId");
CREATE INDEX IF NOT EXISTS idx_workflows_form ON workflow.workflows("formId");
CREATE INDEX IF NOT EXISTS idx_forms_owner ON workflow.forms("ownerId");
CREATE INDEX IF NOT EXISTS idx_submissions_form ON workflow.submissions("formId");
CREATE INDEX IF NOT EXISTS idx_submissions_submitter ON workflow.submissions("submitterId");
CREATE INDEX IF NOT EXISTS idx_workflow_tasks_assignee ON workflow."workflowTasks"("assigneeId", status);
CREATE INDEX IF NOT EXISTS idx_workflow_tasks_run ON workflow."workflowTasks"("runId");

--------------------------------------------------------------------------------
-- ORIGINAL: V11__remove_workflow_tables.sql  (Flyway V11)
--------------------------------------------------------------------------------

drop table if exists workflow."workflowTasks";
drop table if exists workflow."workflowRuns";
drop table if exists workflow."approvalActions";
drop table if exists workflow.submissions;
drop table if exists workflow."workflows" cascade;
drop table if exists workflow.forms;

--------------------------------------------------------------------------------
-- ORIGINAL: V12__workflow_schema.sql  (Flyway V12)
--------------------------------------------------------------------------------

-- ==========================================================
-- Workflow Schema - Setup Tables
-- ==========================================================

CREATE SCHEMA IF NOT EXISTS workflow;

-- ==========================================================
-- Workflow Setups (parent)
-- ==========================================================

CREATE TABLE IF NOT EXISTS workflow."workflowSetups"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    name VARCHAR(100) NOT NULL,
    "formTemplateId" UUID NOT NULL,
    description TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published')),
    "versionNumber" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_workflow_setups_form_id
        FOREIGN KEY ("formTemplateId")
        REFERENCES forms."formTemplates"(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_workflow_setups_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_workflow_setups_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_workflow_setups_form
ON workflow."workflowSetups"("formTemplateId");

CREATE INDEX IF NOT EXISTS idx_workflow_setups_status
ON workflow."workflowSetups"(status);

CREATE INDEX IF NOT EXISTS idx_workflow_setups_active
ON workflow."workflowSetups"("isActive");

-- ==========================================================
-- Workflow Levels
-- ==========================================================

CREATE TABLE IF NOT EXISTS workflow."workflowLevels"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "workflowSetupId" UUID NOT NULL,
    "levelOrder" INTEGER NOT NULL,
    "roleId" UUID,
    "approverType" VARCHAR(30) NOT NULL
        CHECK ("approverType" IN ('department_based', 'reporting_manager')),
    "businessLogicEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
    "delegationApproval" BOOLEAN NOT NULL DEFAULT FALSE,
    "delegationApproverId" UUID,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_workflow_levels_setup_id
        FOREIGN KEY ("workflowSetupId")
        REFERENCES workflow."workflowSetups"(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_workflow_levels_role_id
        FOREIGN KEY ("roleId")
        REFERENCES "userAccess".roles(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_workflow_levels_delegation_approver_id
        FOREIGN KEY ("delegationApproverId")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,
    CONSTRAINT fk_workflow_levels_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_workflow_levels_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT uq_workflow_levels_setup_order
        UNIQUE ("workflowSetupId", "levelOrder")
);

CREATE INDEX IF NOT EXISTS idx_workflow_levels_setup
ON workflow."workflowLevels"("workflowSetupId");

CREATE INDEX IF NOT EXISTS idx_workflow_levels_role
ON workflow."workflowLevels"("roleId");

CREATE INDEX IF NOT EXISTS idx_workflow_levels_active
ON workflow."workflowLevels"("isActive");

-- ==========================================================
-- Workflow Business Conditions
-- ==========================================================

CREATE TABLE IF NOT EXISTS workflow."workflowBusinessConditions"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "workflowLevelId" UUID NOT NULL,
    "formTemplateFieldId" UUID NOT NULL,
    "operatorType" VARCHAR(30) NOT NULL
        CHECK ("operatorType" IN (
            'equals',
            'less_than',
            'less_than_equals',
            'greater_than',
            'greater_than_equals'
        )),
    "fieldValueText" VARCHAR(50),
    "fieldDateValue" DATE,
    "fieldValueFrom" DOUBLE PRECISION,
    "fieldValueTo" DOUBLE PRECISION,
    "fieldDateFrom" DATE,
    "fieldDateTo" DATE,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_workflow_business_conditions_level_id
        FOREIGN KEY ("workflowLevelId")
        REFERENCES workflow."workflowLevels"(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_workflow_business_conditions_form_field_id
        FOREIGN KEY ("formTemplateFieldId")
        REFERENCES forms."formFields"(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_workflow_business_conditions_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_workflow_business_conditions_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_workflow_business_conditions_level
ON workflow."workflowBusinessConditions"("workflowLevelId");

CREATE INDEX IF NOT EXISTS idx_workflow_business_conditions_form_field
ON workflow."workflowBusinessConditions"("formTemplateFieldId");

CREATE INDEX IF NOT EXISTS idx_workflow_business_conditions_active
ON workflow."workflowBusinessConditions"("isActive");

-- ==========================================================
-- Workflow Level Options (1:1 automation settings per level)
-- ==========================================================

CREATE TABLE IF NOT EXISTS workflow."workflowLevelOptions"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "workflowLevelId" UUID NOT NULL,
    "slaEnabled" BOOLEAN NOT NULL DEFAULT FALSE,
    "slaDuration" INTEGER,
    "slaUnit" VARCHAR(10)
        CHECK ("slaUnit" IS NULL OR "slaUnit" IN ('hours', 'days', 'weeks')),
    "slaAutoApprove" BOOLEAN NOT NULL DEFAULT FALSE,
    "slaEscalateToManager" BOOLEAN NOT NULL DEFAULT FALSE,
    "approveCommentsRequired" BOOLEAN NOT NULL DEFAULT FALSE,
    "groupApprovalResolution" VARCHAR(20) NOT NULL DEFAULT 'anyone'
        CHECK ("groupApprovalResolution" IN ('anyone', 'everyone', 'majority')),
    "approveQuestionnairePopup" BOOLEAN NOT NULL DEFAULT FALSE,
    "approveQuestionnaireFormTemplateId" UUID,
    "approvalNotificationToRequester" BOOLEAN NOT NULL DEFAULT TRUE,
    "approvalNotificationToNextApprover" BOOLEAN NOT NULL DEFAULT TRUE,
    "esignEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
    "witnessEsignRequired" BOOLEAN NOT NULL DEFAULT TRUE,
    "rejectCommentsRequired" BOOLEAN NOT NULL DEFAULT FALSE,
    "rejectQuestionnairePopup" BOOLEAN NOT NULL DEFAULT FALSE,
    "rejectQuestionnaireFormTemplateId" UUID,
    "referbackCommentsRequired" BOOLEAN NOT NULL DEFAULT FALSE,
    "referbackReinitiateFlow" VARCHAR(20)
        CHECK ("referbackReinitiateFlow" IS NULL OR "referbackReinitiateFlow" IN ('resume', 'restart')),
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_workflow_level_options_level_id
        FOREIGN KEY ("workflowLevelId")
        REFERENCES workflow."workflowLevels"(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_workflow_level_options_approve_questionnaire_form_id
        FOREIGN KEY ("approveQuestionnaireFormTemplateId")
        REFERENCES forms."formTemplates"(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_workflow_level_options_reject_questionnaire_form_id
        FOREIGN KEY ("rejectQuestionnaireFormTemplateId")
        REFERENCES forms."formTemplates"(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_workflow_level_options_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_workflow_level_options_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT uq_workflow_level_options_level_id
        UNIQUE ("workflowLevelId")
);

CREATE INDEX IF NOT EXISTS idx_workflow_level_options_level
ON workflow."workflowLevelOptions"("workflowLevelId");

CREATE INDEX IF NOT EXISTS idx_workflow_level_options_active
ON workflow."workflowLevelOptions"("isActive");

-- ==========================================================
-- Submission Approvals (per workflow level per form submission)
-- ==========================================================

CREATE TABLE IF NOT EXISTS workflow."submissionApprovals"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "submissionId" UUID NOT NULL,
    "workflowLevelId" UUID NOT NULL,
    "departmentId" UUID,
    "roleId" UUID,
    "userId" UUID,
    "approvalStatus" VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK ("approvalStatus" IN (
            'pending',
            'upcoming',
            'approved',
            'reject',
            'refer_back'
        )),
    "actionAt" TIMESTAMPTZ,
    comments TEXT,
    "slaExceedsAt" TIMESTAMPTZ,
    "isAutoApproved" BOOLEAN NOT NULL DEFAULT FALSE,
    "esignInitiatedAt" TIMESTAMPTZ,
    "esignCompletedAt" TIMESTAMPTZ,
    "witnessName" varchar(100),
    "witnessEmail" varchar(100),
    "witnessSignInitiatedAt" TIMESTAMPTZ,
    "witnessSignCompletedAt" TIMESTAMPTZ,
    "envelopeId" text,
    "envelopeStatus" varchar(20),
    "envelopsummary" json,
    "esignDocumentUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_submission_approvals_submission_id
        FOREIGN KEY ("submissionId")
        REFERENCES forms."formSubmissions"(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_submission_approvals_workflow_level_id
        FOREIGN KEY ("workflowLevelId")
        REFERENCES workflow."workflowLevels"(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_submission_approvals_department_id
        FOREIGN KEY ("departmentId")
        REFERENCES "userAccess".departments(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_submission_approvals_role_id
        FOREIGN KEY ("roleId")
        REFERENCES "userAccess".roles(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_submission_approvals_user_id
        FOREIGN KEY ("userId")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,
    CONSTRAINT fk_submission_approvals_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_submission_approvals_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT uq_submission_approvals_submission_level
        UNIQUE ("submissionId", "workflowLevelId")
);

CREATE INDEX IF NOT EXISTS idx_submission_approvals_submission
ON workflow."submissionApprovals"("submissionId");

CREATE INDEX IF NOT EXISTS idx_submission_approvals_workflow_level
ON workflow."submissionApprovals"("workflowLevelId");

CREATE INDEX IF NOT EXISTS idx_submission_approvals_department
ON workflow."submissionApprovals"("departmentId");

CREATE INDEX IF NOT EXISTS idx_submission_approvals_role
ON workflow."submissionApprovals"("roleId");

CREATE INDEX IF NOT EXISTS idx_submission_approvals_user
ON workflow."submissionApprovals"("userId");

CREATE INDEX IF NOT EXISTS idx_submission_approvals_status
ON workflow."submissionApprovals"("approvalStatus");

CREATE INDEX IF NOT EXISTS idx_submission_approvals_active
ON workflow."submissionApprovals"("isActive");

-- ==========================================================
-- Submission Questionnaires (approve / reject questionnaire answers)
-- ==========================================================

CREATE TABLE IF NOT EXISTS workflow."submissionQuestionnaires"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "submissionApprovalId" UUID NOT NULL,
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
    CONSTRAINT fk_submission_questionnaires_submission_approval_id
        FOREIGN KEY ("submissionApprovalId")
        REFERENCES workflow."submissionApprovals"(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_submission_questionnaires_form_template_id
        FOREIGN KEY ("formTemplateId")
        REFERENCES forms."formTemplates"(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_submission_questionnaires_field_id
        FOREIGN KEY ("fieldId")
        REFERENCES forms."formFields"(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_submission_questionnaires_option_value_ref
        FOREIGN KEY ("optionValueRef")
        REFERENCES forms."formFieldInputOptions"(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_submission_questionnaires_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_submission_questionnaires_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_submission_questionnaires_approval
ON workflow."submissionQuestionnaires"("submissionApprovalId");

CREATE INDEX IF NOT EXISTS idx_submission_questionnaires_form_template
ON workflow."submissionQuestionnaires"("formTemplateId");

CREATE INDEX IF NOT EXISTS idx_submission_questionnaires_field
ON workflow."submissionQuestionnaires"("fieldId");

CREATE INDEX IF NOT EXISTS idx_submission_questionnaires_option
ON workflow."submissionQuestionnaires"("optionValueRef");

CREATE INDEX IF NOT EXISTS idx_submission_questionnaires_active
ON workflow."submissionQuestionnaires"("isActive");

--------------------------------------------------------------------------------
-- ORIGINAL: V13__notifications_schema.sql  (Flyway V13)
--------------------------------------------------------------------------------

-- ==========================================================
-- Notifications Schema
-- ==========================================================

CREATE SCHEMA IF NOT EXISTS "notifications";


-- ==========================================================
-- Notification Template Types
-- ==========================================================

CREATE TABLE IF NOT EXISTS "notifications"."notificationTemplateTypes"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    name VARCHAR(50) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    description VARCHAR(255),
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_notification_template_types_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_notification_template_types_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- ==========================================================
-- Seed Data
-- ==========================================================

INSERT INTO "notifications"."notificationTemplateTypes"
(
    name,
    code,
    description
)
VALUES
(
    'Approved',
    'approved',
    'Sent when an approval decision is requested'
),
(
    'Rejected',
    'rejected',
    'Sent when a request or submission is rejected'
),
(
    'Refer Back',
    'refer_back',
    'Sent when a process or workflow is referback'
),
(
    'Completed',
    'completed',
    'Sent when a process or workflow is completed'
),
(
    'Fullfilled',
    'fullfilled',
    'Sent when a process or workflow is fullfilled'
)
ON CONFLICT (code) DO NOTHING;

-- ==========================================================
-- Notification Templates
-- ==========================================================

CREATE TABLE IF NOT EXISTS "notifications"."notificationTemplates"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    name VARCHAR(255) NOT NULL,
    "templateTypeId" UUID NOT NULL,
    "triggerType" VARCHAR(20) NOT NULL DEFAULT 'automatic'
        CHECK ("triggerType" IN ('automatic', 'manual')),
    subject VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    "logoUrl" TEXT,
    position VARCHAR(10)
        CHECK (position IS NULL OR position IN ('top', 'bottom')),
    alignment VARCHAR(10)
        CHECK (alignment IS NULL OR alignment IN ('left', 'right', 'centre')),
    "isDefault" BOOLEAN NOT NULL DEFAULT FALSE,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_notification_templates_type_id
        FOREIGN KEY ("templateTypeId")
        REFERENCES "notifications"."notificationTemplateTypes"(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_notification_templates_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_notification_templates_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_notification_templates_type
ON "notifications"."notificationTemplates"("templateTypeId");

CREATE INDEX IF NOT EXISTS idx_notification_templates_type_active
ON "notifications"."notificationTemplates"("templateTypeId", "isActive");

CREATE UNIQUE INDEX IF NOT EXISTS uq_notification_templates_default_per_type
ON "notifications"."notificationTemplates"("templateTypeId")
WHERE "isDefault" = TRUE;

--------------------------------------------------------------------------------
-- ORIGINAL: V14__form_submission_updates.sql  (Flyway V14)
--------------------------------------------------------------------------------

-- Add columns if they do not exist
ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "departmentId" UUID;

ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "msaDocumentGenerated" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "msadocumentUrl" TEXT;

ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "signedDocumentUrl" TEXT;

ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "counterPartySignRequired" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "counterpartySignType" VARCHAR(20);

ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "primaryCounterPartyName" VARCHAR(100);

ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "primaryCounterPartyEmail" VARCHAR(100);

ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "secondaryCounterPartyName" VARCHAR(100);

ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "secondaryCounterPartyEmail" VARCHAR(100);

ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "counterpartySignInitiatedAt" TIMESTAMPTZ;

ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "counterpartySignCompletedAt" TIMESTAMPTZ;

ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "counterpartySignStatus" VARCHAR(20);

ALTER TABLE forms."formSubmissions"
ADD COLUMN IF NOT EXISTS "envelopeId" TEXT;

-- Add CHECK constraint for counterpartySignType
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_formsubmissions_counterpartysigntype'
    ) THEN
        ALTER TABLE forms."formSubmissions"
        ADD CONSTRAINT chk_formsubmissions_counterpartysigntype
        CHECK ("counterpartySignType" IN ('Online', 'Offline'));
    END IF;
END $$;

-- Add CHECK constraint for status
ALTER TABLE forms."formSubmissions"
DROP CONSTRAINT IF EXISTS "formSubmissions_status_check";

ALTER TABLE forms."formSubmissions"
DROP CONSTRAINT IF EXISTS chk_formsubmissions_status;

ALTER TABLE forms."formSubmissions"
ADD CONSTRAINT chk_formsubmissions_status
CHECK (
    "status" IN (
        'draft',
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
-- ORIGINAL: V15__features_seed.sql  (Flyway V15)
--------------------------------------------------------------------------------

-- ==========================================================
-- Seed Data - Features
-- ==========================================================

INSERT INTO "userAccess".features
(
    name,
    code
)
SELECT
    v.name,
    v.code
FROM
(
    VALUES
        ('Procurement', 'procurement'),
        ('Contract Lifecycle', 'contract_lifecycle'),
        ('Finance', 'finance'),
        ('Intelligence', 'intelligence'),
        ('Settings', 'settings')
) AS v(name, code)
WHERE NOT EXISTS
(
    SELECT 1
    FROM "userAccess".features f
    WHERE f.name = v.name
);

-- ==========================================================
-- Seed Data - Modules
-- ==========================================================

INSERT INTO "userAccess".modules
(
    "featureId",
    name,
    code,
    description
)
SELECT
    f.id,
    v.name,
    v.code,
    v.description
FROM "userAccess".features f
INNER JOIN
(
    VALUES
        -- Procurement
        ('procurement', 'Vendor Management', 'vendor_management', 'Manage vendor registration, profiles, and lifecycle.'),
        ('procurement', 'Vendor Feedbacks', 'vendor_feedbacks', 'Manage vendor performance reviews and feedback.'),
        ('procurement', 'RFP Management', 'rfp_management', 'Create, manage, and track Request for Proposal (RFP) processes.'),
        ('procurement', 'Proposals', 'proposals', 'Review, evaluate, and manage vendor proposals.'),

        -- Contract Lifecycle
        ('contract_lifecycle', 'Contracts', 'contracts', 'Create, manage, approve, and track contract lifecycle activities.'),

        -- Finance
        ('finance', 'Purchase Orders', 'purchase_orders', 'Create and manage purchase orders for procurement.'),
        ('finance', 'Contract Finance', 'contract_finance', 'Manage contract-related financial information and payments.'),

        -- Intelligence
        ('intelligence', 'AI Dashboard', 'ai_dashboard', 'View AI-powered dashboards and analytics.'),
        ('intelligence', 'AI Insights', 'ai_insights', 'Access AI-generated recommendations and business insights.'),

        -- Settings
        ('settings', 'Form Builder', 'form_builder', 'Design and manage dynamic forms used across the application.'),
        ('settings', 'Workflow Builder', 'workflow_builder', 'Design and manage approval workflows and business processes.'),
        ('settings', 'User Management', 'user_management', 'Manage users, roles, permissions, and access control.'),
        ('settings', 'Notification Builder', 'notification_builder', 'Configure and manage system notifications and templates.')

) AS v(feature_code, name, code, description)
    ON f.code = v.feature_code
WHERE NOT EXISTS
(
    SELECT 1
    FROM "userAccess".modules m
    WHERE m.code = v.code
);

-- ==========================================================
-- Seed Data - Components
-- ==========================================================

INSERT INTO "userAccess".components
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
INNER JOIN
(
    VALUES
        -- Vendor Management
        ('vendor_management', 'View Vendor Page', 'view_vendor_page', 'View vendor records'),
        ('vendor_management', 'Add Vendor Page', 'add_vendor_page', 'Create vendor records'),

        -- Vendor Feedbacks
        ('vendor_feedbacks', 'View Vendor Feedback Page', 'view_vendor_feedback_page', 'View vendor feedback'),

        -- RFP Management
        ('rfp_management', 'View RFP Page', 'view_rfp_page', 'View RFP records'),
        ('rfp_management', 'Add RFP Page', 'add_rfp_page', 'Create RFP records'),
        ('rfp_management', 'View All Tab', 'view_all_tab', 'View all RFPs'),
        ('rfp_management', 'View Open Tab', 'view_open_tab', 'View open RFPs'),
        ('rfp_management', 'View Closed Tab', 'view_closed_tab', 'View closed RFPs'),

        -- Proposals
        ('proposals', 'View Proposals Page', 'view_proposals_page', 'View proposal records'),
        ('proposals', 'Add Winner Page', 'add_winner_page', 'Assign proposal winner'),
        ('proposals', 'Award Create Contract Page', 'award_create_contract_page', 'Create awarded contract'),

        -- Contracts
        ('contracts', 'View Contract Page', 'view_contract_page', 'View contract records'),
        ('contracts', 'Add Contract Page', 'add_contract_page', 'Create contract records'),
        ('contracts', 'Detailed Contract Page', 'detailed_contract_page', 'View contract details'),
        ('contracts', 'View Contract My Request Tab', 'view_contract_my_request_tab', 'View my requests'),
        ('contracts', 'View Contract Team Request Tab', 'view_contract_team_request_tab', 'View team requests'),
        ('contracts', 'View Contract Approve List Tab', 'view_contract_approve_list_tab', 'View pending approvals'),
        ('contracts', 'View Contract Approved List Tab', 'view_contract_approved_list_tab', 'View approved contracts'),
        ('contracts', 'View Contract Esign Initiated Tab', 'view_contract_esign_initiated_tab', 'View e-sign status'),

        -- Purchase Orders
        ('purchase_orders', 'View Purchase Page', 'view_purchase_page', 'View purchase orders'),

        -- Contract Finance
        ('contract_finance', 'View Contract Page', 'view_contract_finance_page', 'View contract finance'),

        -- AI Dashboard
        ('ai_dashboard', 'View AI Dashboard Page', 'view_ai_dashboard_page', 'View AI dashboard'),

        -- AI Insights
        ('ai_insights', 'View AI Insights Page', 'view_ai_insights_page', 'View AI insights'),

        -- Form Builder
        ('form_builder', 'View Form Builder Page', 'view_form_builder_page', 'View forms'),
        ('form_builder', 'Add Form Builder Page', 'add_form_builder_page', 'Create forms'),
        ('form_builder', 'Detailed Form Builder Page', 'detailed_form_builder_page', 'View form details'),
        ('form_builder', 'View Form Builder Published Tab', 'view_form_builder_published_tab', 'View published forms'),
        ('form_builder', 'View Form Builder Draft Tab', 'view_form_builder_draft_tab', 'View draft forms'),
        ('form_builder', 'View Form Builder In Active Tab', 'view_form_builder_in_active_tab', 'View inactive forms'),

        -- Workflow Builder
        ('workflow_builder', 'View Workflow Builder Page', 'view_workflow_builder_page', 'View workflows'),
        ('workflow_builder', 'Add Workflow Builder Page', 'add_workflow_builder_page', 'Create workflows'),
        ('workflow_builder', 'Detailed Workflow Builder Page', 'detailed_workflow_builder_page', 'View workflow details'),

        -- User Management
        ('user_management', 'View User Page', 'view_user_page', 'View user records'),
        ('user_management', 'Add User Page', 'add_user_page', 'Create user records'),
        ('user_management', 'Delete User Page', 'delete_user_page', 'Delete user records'),
        ('user_management', 'Detailed User Page', 'detailed_user_page', 'View user details'),

        ('user_management', 'View User Tab', 'view_user_tab', 'View users'),
        ('user_management', 'View Department Tab', 'view_department_tab', 'View departments'),
        ('user_management', 'Add Department Page', 'add_department_page', 'Create departments'),
        ('user_management', 'Delete Department Page', 'delete_department_page', 'Delete departments'),
        ('user_management', 'Detailed Department Page', 'detailed_department_page', 'View department details'),

        ('user_management', 'View Roles Tab', 'view_roles_tab', 'View roles'),
        ('user_management', 'Add Roles Page', 'add_roles_page', 'Create roles'),
        ('user_management', 'Delete Roles Page', 'delete_roles_page', 'Delete roles'),
        ('user_management', 'Detailed Roles Page', 'detailed_roles_page', 'View role details'),

        ('user_management', 'View Feature Tab', 'view_feature_table', 'View features'),
        ('user_management', 'View Modules Tab', 'view_modules_tab', 'View modules'),
        ('user_management', 'View Permission Tab', 'view_permission_tab', 'View permissions'),

        -- Notification Builder
        ('notification_builder', 'View Notification Builder Page', 'view_notification_builder_page', 'View notifications'),
        ('notification_builder', 'Add Notification Builder Page', 'add_notification_builder_page', 'Create notifications'),
        ('notification_builder', 'Detailed Notification Builder Page', 'detailed_notification_builder_page', 'View notification details')

) AS v(module_code, name, code, description)
ON m.code = v.module_code
WHERE NOT EXISTS
(
    SELECT 1
    FROM "userAccess".components c
    WHERE c.code = v.code
);

--------------------------------------------------------------------------------
-- ORIGINAL: V16__userprofilesseeds.sql  (Flyway V16)
--------------------------------------------------------------------------------

-- ============================================================
-- Make phone and employeeId nullable
-- ============================================================

ALTER TABLE "userAccess"."userProfiles"
ALTER COLUMN "phone" DROP NOT NULL;

ALTER TABLE "userAccess"."userProfiles"
ALTER COLUMN "employeeId" DROP NOT NULL;

-- ============================================================
-- Seed Admin User
-- ============================================================
INSERT INTO "userAccess"."userProfiles"
    ("firstName", "lastName", "email")
SELECT
    'admin',
    'sst',
    'admin@sstcloud.com.au'
WHERE NOT EXISTS (
    SELECT 1
    FROM "userAccess"."userProfiles"
    WHERE email = 'admin@sstcloud.com.au'
);

-- ============================================================
-- Seed Admin Role
-- ============================================================
INSERT INTO "userAccess"."roles"
    ("name", "code", "description")
SELECT
    'Admin',
    'admin',
    'Role has all privileges'
WHERE NOT EXISTS (
    SELECT 1
    FROM "userAccess"."roles"
    WHERE code = 'admin'
);

-- ============================================================
-- Seed Default Department
-- ============================================================
INSERT INTO "userAccess"."departments"
    ("name", "code", "description")
SELECT
    'General',
    'general',
    'Default Department'
WHERE NOT EXISTS (
    SELECT 1
    FROM "userAccess"."departments"
    WHERE code = 'general'
);

-- ============================================================
-- Map Admin User to Department & Role
-- ============================================================
INSERT INTO "userAccess"."userMappings"
    ("userId", "departmentId", "roleId", "effectiveFrom")
SELECT
    u.id,
    d.id,
    r.id,
    NOW()
FROM "userAccess"."userProfiles" u
JOIN "userAccess"."departments" d
    ON d.code = 'general'
JOIN "userAccess"."roles" r
    ON r.code = 'admin'
WHERE u.email = 'admin@sstcloud.com.au'
AND NOT EXISTS (
    SELECT 1
    FROM "userAccess"."userMappings" um
    WHERE um."userId" = u.id
      AND um."departmentId" = d.id
      AND um."roleId" = r.id
);

-- ============================================================
-- Assign all Module Permissions to Admin Role
-- ============================================================
INSERT INTO "userAccess"."rolePermissions"
    ("roleId", "moduleId", "componentId")
SELECT
    r.id,
    m.id,
    c.id
FROM "userAccess"."roles" r
JOIN "userAccess"."modules" m
    ON TRUE
JOIN "userAccess"."components" c
    ON c."moduleId" = m.id
WHERE r.code = 'admin'
AND NOT EXISTS (
    SELECT 1
    FROM "userAccess"."rolePermissions" rp
    WHERE rp."roleId" = r.id
      AND rp."moduleId" = m.id
      AND rp."componentId" = c.id
);
