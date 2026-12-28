-- V11__connectors_config_admin.sql-- Theme: Connectors, list view, config, admin-- Original Flyway range: V65 through V71 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V65__contract_status_and_connectors.sql  (Flyway V65)
--------------------------------------------------------------------------------

-- ==========================================================
-- Contract status enum + Connectors table
-- ==========================================================

-- Align contracts.contract_status with API/TS repository statuses.
ALTER TYPE contracts.contract_status ADD VALUE IF NOT EXISTS 'closed';
ALTER TYPE contracts.contract_status ADD VALUE IF NOT EXISTS 'renewal';

-- Connectors — tenant notification / integration endpoints
CREATE TABLE IF NOT EXISTS public."Connector" (
    id                TEXT PRIMARY KEY,
    name              TEXT NOT NULL,
    category          TEXT NOT NULL,
    "connectorType"   TEXT NOT NULL,
    description       TEXT,
    config            JSONB NOT NULL DEFAULT '{}'::jsonb,
    "isDefault"       BOOLEAN NOT NULL DEFAULT FALSE,
    "isActive"        BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt"       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt"       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdById"     TEXT,
    "updatedById"     TEXT
);

CREATE INDEX IF NOT EXISTS "Connector_category_idx"
  ON public."Connector" (category);

CREATE INDEX IF NOT EXISTS "Connector_connectorType_idx"
  ON public."Connector" ("connectorType");

CREATE INDEX IF NOT EXISTS "Connector_isActive_idx"
  ON public."Connector" ("isActive");

-- At most one default per connector type among active rows
CREATE UNIQUE INDEX IF NOT EXISTS "Connector_default_per_type_uidx"
  ON public."Connector" ("connectorType")
  WHERE "isDefault" = TRUE AND "isActive" = TRUE;

--------------------------------------------------------------------------------
-- ORIGINAL: V66__connector_schema_tables.sql  (Flyway V66)
--------------------------------------------------------------------------------

-- ============================================================
-- Changes:
--   - Update actor resolution priority
--   - Priority:
--       1. delegateUserId
--       2. userId
--       3. updatedBy
--       4. createdBy
-- ============================================================

CREATE OR REPLACE FUNCTION workflow.fn_submission_approvals_history()
RETURNS trigger
LANGUAGE plpgsql
AS
$function$
DECLARE
    v_actor UUID;
    v_name  VARCHAR(200);
    v_email VARCHAR(100);
BEGIN
    --------------------------------------------------------------------
    -- Resolve actor in priority:
    -- 1. Delegated approver
    -- 2. Actual approver
    -- 3. Updated By
    -- 4. Created By
    --------------------------------------------------------------------
    v_actor := COALESCE(
        NEW."delegateUserId",
        NEW."userId",
        NEW."updatedBy",
        NEW."createdBy"
    );

    SELECT
        s."userName",
        s."userEmail"
    INTO
        v_name,
        v_email
    FROM forms.resolve_user_audit_snapshot(v_actor) s;

    INSERT INTO workflow."submissionApprovalsHistory"
    (
        "sourceType",
        "sourceId",
        "actionType",
        "historyAt",
        "submissionId",
        "workflowLevelId",
        "departmentId",
        "roleId",
        "userId",
        "delegateUserId",
        "isReportingManager",
        "userName",
        "userEmail",
        "approvalStatus",
        "actionAt",
        comments,
        "slaExceedsAt",
        "isAutoApproved",
        "esignInitiatedAt",
        "esignCompletedAt",
        "witnessName",
        "witnessEmail",
        "witnessSignInitiatedAt",
        "witnessSignCompletedAt",
        "envelopeId",
        "envelopeStatus",
        "envelopsummary",
        "esignDocumentUrl",
        "slaEnabled",
        "slaDuration",
        "slaUnit",
        "slaAutoApproveEnabled",
        "slaEsclateToManager",
        "slaEsclateNotificationSent",
        "approveQuestionairePopup",
        "approveQuestionnaireFormTemplateId",
        "approvalNotificationToRequester",
        "approvalNotificationToNextApprover",
        "esignEnabled",
        "witnessEsignEnabled",
        "rejectCommentsRequired",
        "rejectQuestionnairePopup",
        "rejectQuestionnaireFormTemplateId",
        "referbackCommentsRequired",
        "referbackReinitiateFlow",
        "groupApprovalResolution",
        "isFinalApprover",
        "approveCommentsRequired",
        "isActive",
        "createdAt",
        "updatedAt",
        "createdBy",
        "updatedBy"
    )
    VALUES
    (
        'approval',
        NEW.id,
        TG_OP,
        NOW(),
        NEW."submissionId",
        NEW."workflowLevelId",
        NEW."departmentId",
        NEW."roleId",
        NEW."userId",
        NEW."delegateUserId",
        NEW."isReportingManager",
        v_name,
        v_email,
        NEW."approvalStatus",
        NEW."actionAt",
        NEW.comments,
        NEW."slaExceedsAt",
        NEW."isAutoApproved",
        NEW."esignInitiatedAt",
        NEW."esignCompletedAt",
        NEW."witnessName",
        NEW."witnessEmail",
        NEW."witnessSignInitiatedAt",
        NEW."witnessSignCompletedAt",
        NEW."envelopeId",
        NEW."envelopeStatus",
        NEW."envelopsummary",
        NEW."esignDocumentUrl",
        NEW."slaEnabled",
        NEW."slaDuration",
        NEW."slaUnit",
        NEW."slaAutoApproveEnabled",
        NEW."slaEsclateToManager",
        NEW."slaEsclateNotificationSent",
        NEW."approveQuestionairePopup",
        NEW."approveQuestionnaireFormTemplateId",
        NEW."approvalNotificationToRequester",
        NEW."approvalNotificationToNextApprover",
        NEW."esignEnabled",
        NEW."witnessEsignEnabled",
        NEW."rejectCommentsRequired",
        NEW."rejectQuestionnairePopup",
        NEW."rejectQuestionnaireFormTemplateId",
        NEW."referbackCommentsRequired",
        NEW."referbackReinitiateFlow",
        NEW."groupApprovalResolution",
        NEW."isFinalApprover",
        NEW."approveCommentsRequired",
        NEW."isActive",
        NEW."createdAt",
        NEW."updatedAt",
        NEW."createdBy",
        NEW."updatedBy"
    );

    RETURN NEW;
END;
$function$;


CREATE OR REPLACE FUNCTION workflow.fn_submission_approvals_subset_history()
RETURNS trigger
LANGUAGE plpgsql
AS
$function$
DECLARE
    v_actor UUID;
    v_name  VARCHAR(200);
    v_email VARCHAR(100);
BEGIN
    --------------------------------------------------------------------
    -- Resolve actor in priority:
    -- 1. Delegated approver
    -- 2. Actual approver
    -- 3. Updated By
    -- 4. Created By
    --------------------------------------------------------------------
    v_actor := COALESCE(
        NEW."delegateUserId",
        NEW."userId",
        NEW."updatedBy",
        NEW."createdBy"
    );

    SELECT
        s."userName",
        s."userEmail"
    INTO
        v_name,
        v_email
    FROM forms.resolve_user_audit_snapshot(v_actor) s;

    INSERT INTO workflow."submissionApprovalsHistory"
    (
        "sourceType",
        "sourceId",
        "actionType",
        "historyAt",
        "submissionId",
        "workflowLevelId",
        "departmentId",
        "roleId",
        "userId",
        "delegateUserId",
        "userName",
        "userEmail",
        "approvalStatus",
        "actionAt",
        comments,
        "slaExceedsAt",
        "isAutoApproved",
        "esignInitiatedAt",
        "esignCompletedAt",
        "witnessName",
        "witnessEmail",
        "witnessSignInitiatedAt",
        "witnessSignCompletedAt",
        "envelopeId",
        "envelopeStatus",
        "envelopsummary",
        "esignDocumentUrl",
        "slaEnabled",
        "slaDuration",
        "slaUnit",
        "slaAutoApproveEnabled",
        "slaEsclateToManager",
        "slaEsclateNotificationSent",
        "approveQuestionairePopup",
        "approveQuestionnaireFormTemplateId",
        "approvalNotificationToRequester",
        "approvalNotificationToNextApprover",
        "esignEnabled",
        "witnessEsignEnabled",
        "rejectCommentsRequired",
        "rejectQuestionnairePopup",
        "rejectQuestionnaireFormTemplateId",
        "referbackCommentsRequired",
        "referbackReinitiateFlow",
        "groupApprovalResolution",
        "isFinalApprover",
        "approveCommentsRequired",
        "isActive",
        "createdAt",
        "updatedAt",
        "createdBy",
        "updatedBy"
    )
    VALUES
    (
        'subset',
        NEW.id,
        TG_OP,
        NOW(),
        NEW."submissionId",
        NEW."workflowLevelId",
        NEW."departmentId",
        NEW."roleId",
        NEW."userId",
        NEW."delegateUserId",
        v_name,
        v_email,
        NEW."approvalStatus",
        NEW."actionAt",
        NEW.comments,
        NEW."slaExceedsAt",
        NEW."isAutoApproved",
        NEW."esignInitiatedAt",
        NEW."esignCompletedAt",
        NEW."witnessName",
        NEW."witnessEmail",
        NEW."witnessSignInitiatedAt",
        NEW."witnessSignCompletedAt",
        NEW."envelopeId",
        NEW."envelopeStatus",
        NEW."envelopsummary",
        NEW."esignDocumentUrl",
        NEW."slaEnabled",
        NEW."slaDuration",
        NEW."slaUnit",
        NEW."slaAutoApproveEnabled",
        NEW."slaEsclateToManager",
        NEW."slaEsclateNotificationSent",
        NEW."approveQuestionairePopup",
        NEW."approveQuestionnaireFormTemplateId",
        NEW."approvalNotificationToRequester",
        NEW."approvalNotificationToNextApprover",
        NEW."esignEnabled",
        NEW."witnessEsignEnabled",
        NEW."rejectCommentsRequired",
        NEW."rejectQuestionnairePopup",
        NEW."rejectQuestionnaireFormTemplateId",
        NEW."referbackCommentsRequired",
        NEW."referbackReinitiateFlow",
        NULL,
        NULL,
        NULL,
        NEW."isActive",
        NEW."createdAt",
        NEW."updatedAt",
        NEW."createdBy",
        NEW."updatedBy"
    );

    RETURN NEW;
END;
$function$;


-- ============================================================
-- Update Contract Status Enum
-- ============================================================

ALTER TYPE contracts.contract_status
ADD VALUE IF NOT EXISTS 'closed';

ALTER TYPE contracts.contract_status
ADD VALUE IF NOT EXISTS 'renewal';

-- ============================================================
-- create_connector_configuration_tables.sql
-- ============================================================

CREATE SCHEMA IF NOT EXISTS connectors;

-- ============================================================
-- Connector Types
-- ============================================================

CREATE TABLE IF NOT EXISTS connectors."connectorType"
(
    id              UUID PRIMARY KEY DEFAULT uuidv7(),

    code            VARCHAR(100) NOT NULL,
    category        VARCHAR(100) NOT NULL,
    label           VARCHAR(200) NOT NULL,
    description     TEXT,
    url             TEXT,

    "isEnabled"     BOOLEAN NOT NULL DEFAULT TRUE,
    "isActive"      BOOLEAN NOT NULL DEFAULT TRUE,
    "sortOrder"     INTEGER NOT NULL DEFAULT 0,

    "createdBy"     UUID,
    "updatedBy"     UUID,

    "createdAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_connector_type_code
        UNIQUE(code),

    CONSTRAINT fk_connector_type_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_connector_type_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_connector_type_category
ON connectors."connectorType"(category);

CREATE INDEX IF NOT EXISTS idx_connector_type_enabled
ON connectors."connectorType"("isEnabled");

CREATE INDEX IF NOT EXISTS idx_connector_type_active
ON connectors."connectorType"("isActive");


-- ============================================================
-- Connector Type Fields
-- ============================================================

CREATE TABLE IF NOT EXISTS connectors."connectorTypeFields"
(
    id                  UUID PRIMARY KEY DEFAULT uuidv7(),

    "connectorTypeId"   UUID NOT NULL,

    "fieldKey"          VARCHAR(100) NOT NULL,

    label               VARCHAR(200) NOT NULL,
    placeholder         VARCHAR(250),

    "inputType"         VARCHAR(50) NOT NULL,

    "isSecret"          BOOLEAN NOT NULL DEFAULT FALSE,
    "isRequired"        BOOLEAN NOT NULL DEFAULT FALSE,

    "defaultValue"      TEXT,

    "optionsJson"       JSONB,

    "sortOrder"         INTEGER NOT NULL DEFAULT 0,
    "isActive"          BOOLEAN NOT NULL DEFAULT TRUE,

    "createdBy"         UUID,
    "updatedBy"         UUID,

    "createdAt"         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt"         TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_connector_type_fields_master
        FOREIGN KEY ("connectorTypeId")
        REFERENCES connectors."connectorType"(id)
        ON DELETE CASCADE,

    CONSTRAINT uq_connector_type_field
        UNIQUE("connectorTypeId","fieldKey"),

    CONSTRAINT fk_connector_type_fields_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_connector_type_fields_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_connector_type_fields_master
ON connectors."connectorTypeFields"("connectorTypeId");



-- ============================================================
-- Connector Configuration
-- ============================================================

CREATE TABLE IF NOT EXISTS connectors."connectorConfiguration"
(
    id                  UUID PRIMARY KEY DEFAULT uuidv7(),

    "connectorTypeId"   UUID NOT NULL,

    name                VARCHAR(200) NOT NULL,

    "isDefault"         BOOLEAN NOT NULL DEFAULT FALSE,
    "isActive"          BOOLEAN NOT NULL DEFAULT TRUE,

    "createdBy"         UUID,
    "updatedBy"         UUID,

    "createdAt"         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt"         TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_connector_configuration_type
        FOREIGN KEY ("connectorTypeId")
        REFERENCES connectors."connectorType"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_connector_configuration_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_connector_configuration_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_connector_configuration_master
ON connectors."connectorConfiguration"("connectorTypeId");

CREATE INDEX IF NOT EXISTS idx_connector_configuration_active
ON connectors."connectorConfiguration"("isActive");

CREATE UNIQUE INDEX IF NOT EXISTS uq_connector_configuration_default
ON connectors."connectorConfiguration"("connectorTypeId")
WHERE "isDefault" = TRUE
AND "isActive" = TRUE;



-- ============================================================
-- Connector Configuration Details
-- ============================================================

CREATE TABLE IF NOT EXISTS connectors."connectorConfigurationDetails"
(
    id                  UUID PRIMARY KEY DEFAULT uuidv7(),

    "configurationId"   UUID NOT NULL,

    "fieldKey"          VARCHAR(100) NOT NULL,

    "fieldId"           UUID,

    value               TEXT,

    "isActive"          BOOLEAN NOT NULL DEFAULT TRUE,

    "createdBy"         UUID,
    "updatedBy"         UUID,

    "createdAt"         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt"         TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_connector_configuration_details_configuration
        FOREIGN KEY ("configurationId")
        REFERENCES connectors."connectorConfiguration"(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_connector_configuration_details_field
        FOREIGN KEY ("fieldId")
        REFERENCES connectors."connectorTypeFields"(id)
        ON DELETE SET NULL,

    CONSTRAINT uq_connector_configuration_details
        UNIQUE("configurationId","fieldKey"),

    CONSTRAINT fk_connector_configuration_details_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_connector_configuration_details_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_connector_configuration_details_configuration
ON connectors."connectorConfigurationDetails"("configurationId");


-- ============================================================
-- Seed Data - Connector Types
-- ============================================================

INSERT INTO connectors."connectorType"
(
    id,
    code,
    category,
    label,
    description,
    url,
    "isEnabled",
    "isActive",
    "sortOrder"
)
VALUES
(
    'c0a10000-0001-4000-8000-000000000001',
    'email',
    'notification',
    'Email',
    'Send via AWS SES or SMTP.',
    NULL,
    TRUE,
    TRUE,
    10
),
(
    'c0a10000-0001-4000-8000-000000000002',
    'teams',
    'notification',
    'Microsoft Teams',
    'Teams incoming webhook.',
    NULL,
    TRUE,
    TRUE,
    20
),
(
    'c0a10000-0001-4000-8000-000000000003',
    'slack',
    'notification',
    'Slack',
    'Slack incoming webhook.',
    NULL,
    TRUE,
    TRUE,
    30
),
(
    'c0a10000-0001-4000-8000-000000000004',
    'google_chat',
    'notification',
    'Google Chat',
    'Google Chat Space webhook.',
    NULL,
    TRUE,
    TRUE,
    40
),
(
    'c0a10000-0001-4000-8000-000000000005',
    'sms',
    'notification',
    'SMS',
    'Text message delivery.',
    NULL,
    TRUE,
    TRUE,
    50
),
(
    'c0a10000-0001-4000-8000-000000000006',
    'in_app',
    'notification',
    'In-App',
    'Built-in application notifications.',
    NULL,
    TRUE,
    TRUE,
    60
),
(
    'c0a10000-0001-4000-8000-000000000007',
    'oracle_fusion',
    'business_apps',
    'Oracle Fusion',
    'Oracle Fusion ERP integration.',
    NULL,
    TRUE,
    TRUE,
    10
),
(
    'c0a10000-0001-4000-8000-000000000008',
    'docuseal',
    'e_signature',
    'DocuSeal',
    'DocuSeal eSignature integration.',
    'https://api.docuseal.com',
    TRUE,
    TRUE,
    10
),
(
    'c0a10000-0001-4000-8000-000000000009',
    'okta',
    'identity',
    'OKTA',
    'OKTA Identity Provider.',
    'https://www.okta.com',
    TRUE,
    TRUE,
    10
)
ON CONFLICT (code) DO NOTHING;


-- ============================================================
-- Seed Data - Connector Type Fields
-- ============================================================

INSERT INTO connectors."connectorTypeFields"
(
    id,
    "connectorTypeId",
    "fieldKey",
    label,
    placeholder,
    "inputType",
    "isSecret",
    "isRequired",
    "defaultValue",
    "optionsJson",
    "sortOrder",
    "isActive"
)
VALUES

-- ============================================================
-- EMAIL
-- ============================================================

(
'c0a10000-0002-4000-8000-000000000001',
'c0a10000-0001-4000-8000-000000000001',
'fromEmail',
'From Email',
'notifications@company.com',
'text',
FALSE,
TRUE,
NULL,
NULL,
10,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000002',
'c0a10000-0001-4000-8000-000000000001',
'replyTo',
'Reply To',
'support@company.com',
'text',
FALSE,
FALSE,
NULL,
NULL,
20,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000003',
'c0a10000-0001-4000-8000-000000000001',
'provider',
'Provider',
NULL,
'select',
FALSE,
FALSE,
'ses',
'[{"value":"ses","label":"AWS SES"},{"value":"smtp","label":"SMTP"}]'::jsonb,
30,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000004',
'c0a10000-0001-4000-8000-000000000001',
'smtpHost',
'SMTP Host',
NULL,
'text',
FALSE,
FALSE,
NULL,
NULL,
40,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000005',
'c0a10000-0001-4000-8000-000000000001',
'smtpPort',
'SMTP Port',
NULL,
'number',
FALSE,
FALSE,
NULL,
NULL,
50,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000006',
'c0a10000-0001-4000-8000-000000000001',
'smtpUser',
'SMTP Username',
NULL,
'text',
FALSE,
FALSE,
NULL,
NULL,
60,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000007',
'c0a10000-0001-4000-8000-000000000001',
'smtpPassword',
'SMTP Password',
NULL,
'password',
TRUE,
FALSE,
NULL,
NULL,
70,
TRUE
),

-- ============================================================
-- TEAMS
-- ============================================================

(
'c0a10000-0002-4000-8000-000000000010',
'c0a10000-0001-4000-8000-000000000002',
'webhookUrl',
'Incoming Webhook URL',
'https://outlook.office.com/webhook/...',
'password',
TRUE,
TRUE,
NULL,
NULL,
10,
TRUE
),

-- ============================================================
-- SLACK
-- ============================================================

(
'c0a10000-0002-4000-8000-000000000020',
'c0a10000-0001-4000-8000-000000000003',
'webhookUrl',
'Incoming Webhook URL',
'https://hooks.slack.com/services/...',
'password',
TRUE,
TRUE,
NULL,
NULL,
10,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000021',
'c0a10000-0001-4000-8000-000000000003',
'defaultChannel',
'Default Channel',
'#general',
'text',
FALSE,
FALSE,
NULL,
NULL,
20,
TRUE
)
ON CONFLICT ("connectorTypeId","fieldKey")
DO NOTHING;


-- ============================================================
-- Seed Connector Type Fields
-- Google Chat, SMS, Oracle Fusion, DocuSeal
-- ============================================================

INSERT INTO connectors."connectorTypeFields"
(
    id,
    "connectorTypeId",
    "fieldKey",
    label,
    placeholder,
    "inputType",
    "isSecret",
    "isRequired",
    "defaultValue",
    "optionsJson",
    "sortOrder",
    "isActive"
)
VALUES

-- ============================================================
-- Google Chat
-- ============================================================

(
'c0a10000-0002-4000-8000-000000000030',
'c0a10000-0001-4000-8000-000000000004',
'webhookUrl',
'Incoming Webhook URL',
'https://chat.googleapis.com/v1/spaces/...',
'password',
TRUE,
TRUE,
NULL,
NULL,
10,
TRUE
),

-- ============================================================
-- SMS
-- ============================================================

(
'c0a10000-0002-4000-8000-000000000040',
'c0a10000-0001-4000-8000-000000000005',
'provider',
'SMS Provider',
NULL,
'select',
FALSE,
FALSE,
'twilio',
'[{"value":"twilio","label":"Twilio"},{"value":"console","label":"Console"}]'::jsonb,
10,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000041',
'c0a10000-0001-4000-8000-000000000005',
'fromNumber',
'From Number',
'+15551234567',
'text',
FALSE,
FALSE,
NULL,
NULL,
20,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000042',
'c0a10000-0001-4000-8000-000000000005',
'apiKey',
'API Key',
NULL,
'password',
TRUE,
FALSE,
NULL,
NULL,
30,
TRUE
),

-- ============================================================
-- Oracle Fusion
-- ============================================================

(
'c0a10000-0002-4000-8000-000000000070',
'c0a10000-0001-4000-8000-000000000007',
'baseUrl',
'Base URL',
'https://xxx.fa.ocs.oraclecloud.com',
'url',
FALSE,
TRUE,
NULL,
NULL,
10,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000071',
'c0a10000-0001-4000-8000-000000000007',
'username',
'Username',
NULL,
'text',
FALSE,
FALSE,
NULL,
NULL,
20,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000072',
'c0a10000-0001-4000-8000-000000000007',
'password',
'Password',
NULL,
'password',
TRUE,
FALSE,
NULL,
NULL,
30,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000073',
'c0a10000-0001-4000-8000-000000000007',
'integrationId',
'Integration ID',
NULL,
'text',
FALSE,
FALSE,
NULL,
NULL,
40,
TRUE
),

-- ============================================================
-- DocuSeal
-- ============================================================

(
'c0a10000-0002-4000-8000-000000000080',
'c0a10000-0001-4000-8000-000000000008',
'baseUrl',
'API Base URL',
'https://api.docuseal.com',
'url',
FALSE,
TRUE,
'https://api.docuseal.com',
NULL,
10,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000081',
'c0a10000-0001-4000-8000-000000000008',
'apiKey',
'API Key',
NULL,
'password',
TRUE,
TRUE,
NULL,
NULL,
20,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000082',
'c0a10000-0001-4000-8000-000000000008',
'webhookSecret',
'Webhook Secret',
NULL,
'password',
TRUE,
TRUE,
NULL,
NULL,
30,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000083',
'c0a10000-0001-4000-8000-000000000008',
'templateId',
'Template ID',
'12345',
'number',
FALSE,
TRUE,
NULL,
NULL,
40,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000084',
'c0a10000-0001-4000-8000-000000000008',
'signingHostPublic',
'Signing Host (Public)',
'https://docuseal.com',
'url',
FALSE,
FALSE,
NULL,
NULL,
50,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000085',
'c0a10000-0001-4000-8000-000000000008',
'signingHostVpn',
'Signing Host (VPN)',
NULL,
'url',
FALSE,
FALSE,
NULL,
NULL,
60,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000086',
'c0a10000-0001-4000-8000-000000000008',
'tokenSecret',
'Token Secret',
NULL,
'password',
TRUE,
FALSE,
NULL,
NULL,
70,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000087',
'c0a10000-0001-4000-8000-000000000008',
'callbackUrl',
'Callback URL',
NULL,
'url',
FALSE,
FALSE,
NULL,
NULL,
80,
TRUE
),

(
'c0a10000-0002-4000-8000-000000000088',
'c0a10000-0001-4000-8000-000000000008',
'callbackSecret',
'Callback Secret',
NULL,
'password',
TRUE,
FALSE,
NULL,
NULL,
90,
TRUE
)
ON CONFLICT ("connectorTypeId","fieldKey")
DO NOTHING;


-- ==========================================================
-- Default Privileges - Future Tables / Sequences / Functions
-- Only apply when role "devuser" exists (AWS); skip on local Docker (clm).
-- ==========================================================

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'devuser') THEN
        ALTER DEFAULT PRIVILEGES IN SCHEMA admin
            GRANT ALL PRIVILEGES ON TABLES TO devuser;
        ALTER DEFAULT PRIVILEGES IN SCHEMA contracts
            GRANT ALL PRIVILEGES ON TABLES TO devuser;
        ALTER DEFAULT PRIVILEGES IN SCHEMA connectors
            GRANT ALL PRIVILEGES ON TABLES TO devuser;

        ALTER DEFAULT PRIVILEGES IN SCHEMA admin
            GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;
        ALTER DEFAULT PRIVILEGES IN SCHEMA contracts
            GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;
        ALTER DEFAULT PRIVILEGES IN SCHEMA connectors
            GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;

        ALTER DEFAULT PRIVILEGES IN SCHEMA admin
            GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;
        ALTER DEFAULT PRIVILEGES IN SCHEMA contracts
            GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;
        ALTER DEFAULT PRIVILEGES IN SCHEMA connectors
            GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;
    END IF;
END
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V67__contracts_list_view.sql  (Flyway V67)
--------------------------------------------------------------------------------

-- ============================================================================
-- View: reports.parentContractDetailsView
-- Description:
--   Returns parent and child contract submission details.
--   If a contract has no parent, the parent columns will be NULL.
--   Used by Contract Repository Details and Renewal History.
-- ============================================================================
DROP VIEW IF EXISTS reports."parentContractDetailsView";

CREATE OR REPLACE VIEW reports."parentContractDetailsView"
AS
SELECT

    -------------------------------------------------------------------------
    -- Parent Contract
    -------------------------------------------------------------------------
    parent.id AS "parentContractId",
    parent.status AS "parentContractStatus",
    parent."submissionRefId" AS "parentSubmissionId",

    -------------------------------------------------------------------------
    -- Parent Form Details
    -------------------------------------------------------------------------
    parent_fs."formTemplateId" AS "parentFormTemplateId",
    parent_fs.status AS "parentStatus",
    parent_fs."requestorEmail" AS "parentRequestorEmail",
    parent_fs."requestorName" AS "parentRequestorName",
    parent_fs."contractStartDate" AS "parentContractStartDate",
    parent_fs."contractEndDate" AS "parentContractEndDate",
    parent_fs."budgetCurrency" AS "parentBudgetCurrency",
    parent_fs."budgetValue" AS "parentBudgetValue",
    parent_ft.title AS "parentFormTemplateTitle",
    parent_org."organisationName" AS "parentOrganisationName",
    parent_org."organisationCode" AS "parentOrganisationCode",
    parent_dept.name AS "parentDepartmentName",

    -------------------------------------------------------------------------
    -- Child Contract
    -------------------------------------------------------------------------
    child.id AS "childContractId",
    child.status AS "childContractStatus",
    child."parentContractId" AS "childParentContractId",
--    child."parentContractId",
    child."submissionRefId" AS "childSubmissionId",

    -------------------------------------------------------------------------
    -- Child Form Details
    -------------------------------------------------------------------------
    child_fs."formTemplateId" AS "childFormTemplateId",
    child_ft.title AS "childFormTemplateTitle",
    --child_fs.status AS "childStatus",
    child_fs."requestorEmail" AS "childRequestorEmail",
    child_fs."requestorName" AS "childRequestorName",
    child_fs."contractStartDate" AS "childContractStartDate",
    child_fs."contractEndDate" AS "childContractEndDate",
    child_fs."budgetCurrency" AS "childBudgetCurrency",
    child_fs."budgetValue" AS "childBudgetValue",
    child_org."organisationName" AS "childOrganisationName",
    child_org."organisationCode" AS "childOrganisationCode",
    child_dept.name AS "childDepartmentName",
    child."createdAt" AS "createdAt"

FROM contracts."contractDetails" child

LEFT JOIN contracts."contractDetails" parent
    ON parent.id = child."parentContractId"
   AND parent."isActive" = TRUE

---------------------------------------------------------------------------
-- Parent Submission
---------------------------------------------------------------------------
LEFT JOIN forms."formSubmissions" parent_fs
    ON parent_fs.id = parent."submissionRefId"
   AND parent_fs."isActive" = TRUE

LEFT JOIN forms."formTemplates" parent_ft
    ON parent_ft.id = parent_fs."formTemplateId"

LEFT JOIN master.organisations parent_org
    ON parent_org.id = parent_fs."vendorId"

LEFT JOIN "userAccess".departments parent_dept
    ON parent_dept.id = parent."departmentId"

---------------------------------------------------------------------------
-- Child Submission
---------------------------------------------------------------------------
INNER JOIN forms."formSubmissions" child_fs
    ON child_fs.id = child."submissionRefId"
   AND child_fs."isActive" = TRUE

LEFT JOIN forms."formTemplates" child_ft
    ON child_ft.id = child_fs."formTemplateId"

LEFT JOIN master.organisations child_org
    ON child_org.id = child_fs."vendorId"

LEFT JOIN "userAccess".departments child_dept
    ON child_dept.id = child."departmentId"

WHERE child."isActive" = TRUE;

-- ============================================================================
-- Description:
-- Returns contract details in JSON format from
-- reports."parentContractDetailsView" with optional filters for
-- submission reference, form template, and contract status.
-- Supports both standalone and renewed contracts.
-- ============================================================================

DROP FUNCTION IF EXISTS contracts.get_contract_details(
    UUID,
    UUID,
    VARCHAR
);

    CREATE OR REPLACE FUNCTION contracts.get_contract_details(
        p_submission_ref_id UUID DEFAULT NULL,
        p_form_template_id UUID DEFAULT NULL,
        p_contract_status VARCHAR DEFAULT NULL
    )
    RETURNS JSONB
    LANGUAGE sql
    STABLE
    AS
    $function$
    SELECT
    jsonb_build_object(
        'contracts',
        jsonb_agg(
            jsonb_build_object(
                'contractDetails',
                CASE
                    ------------------------------------------------------------------
                    -- Parent + Renewed Contract
                    ------------------------------------------------------------------
                    WHEN v."parentContractId" IS NOT NULL THEN
                        jsonb_build_object(
    
                            'contractId', v."parentContractId",
                            'contractStatus', v."parentContractStatus",
                            'submissionId', v."parentSubmissionId",
    
                            'formTemplateId', v."parentFormTemplateId",
                            'formTemplateTitle', v."parentFormTemplateTitle",
    
                            'status', v."parentStatus",
    
                            'requestorEmail', v."parentRequestorEmail",
                            'requestorName', v."parentRequestorName",
    
                            'contractStartDate', v."parentContractStartDate",
                            'contractEndDate', v."parentContractEndDate",
    
                            'budgetCurrency', v."parentBudgetCurrency",
                            'budgetValue', v."parentBudgetValue",
    
                            'organisationName', v."parentOrganisationName",
                            'organisationCode', v."parentOrganisationCode",
    
                            'departmentName', v."parentDepartmentName",
    
                            'renewedContracts',
                            jsonb_build_array(
                                jsonb_build_object(
    
                                    'contractId', v."childContractId",
                                    'contractStatus', v."childContractStatus",
                                    'parentContractId', v."childParentContractId",
                                    'submissionId', v."childSubmissionId",
    
                                    'formTemplateId', v."childFormTemplateId",
                                    'formTemplateTitle', v."childFormTemplateTitle",
    
                                    'requestorEmail', v."childRequestorEmail",
                                    'requestorName', v."childRequestorName",
    
                                    'contractStartDate', v."childContractStartDate",
                                    'contractEndDate', v."childContractEndDate",
    
                                    'budgetCurrency', v."childBudgetCurrency",
                                    'budgetValue', v."childBudgetValue",
    
                                    'organisationName', v."childOrganisationName",
                                    'organisationCode', v."childOrganisationCode",
    
                                    'departmentName', v."childDepartmentName"
                                )
                            )
                        )
    
                    ------------------------------------------------------------------
                    -- Standalone Contract
                    ------------------------------------------------------------------
                    ELSE
                        jsonb_build_object(
    
                            'contractId', v."childContractId",
                            'contractStatus', v."childContractStatus",
                            'submissionId', v."childSubmissionId",
    
                            'formTemplateId', v."childFormTemplateId",
                            'formTemplateTitle', v."childFormTemplateTitle",
    
                            'requestorEmail', v."childRequestorEmail",
                            'requestorName', v."childRequestorName",
    
                            'contractStartDate', v."childContractStartDate",
                            'contractEndDate', v."childContractEndDate",
    
                            'budgetCurrency', v."childBudgetCurrency",
                            'budgetValue', v."childBudgetValue",
    
                            'organisationName', v."childOrganisationName",
                            'organisationCode', v."childOrganisationCode",
    
                            'departmentName', v."childDepartmentName",
    
                            'renewedContracts', '[]'::jsonb
                        )
                END
            )
        )
    )
    FROM reports."parentContractDetailsView" v
    WHERE
    (
        p_submission_ref_id IS NULL
        OR v."childSubmissionId" = p_submission_ref_id
        OR v."parentSubmissionId" = p_submission_ref_id
    )
    AND
    (
        p_form_template_id IS NULL
        OR v."childFormTemplateId" = p_form_template_id
        OR v."parentFormTemplateId" = p_form_template_id
    )
    AND
    (
        p_contract_status IS NULL
        OR lower(v."childContractStatus"::text) = lower(p_contract_status)
        OR lower(coalesce(v."parentContractStatus"::text, '')) = lower(p_contract_status)
    );
    $function$;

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
            x."userName",
            x."userEmail",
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
			x."delegateUserId"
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
				a."delegateUserId"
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
				a."delegateUserId"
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
				a."delegateUserId"
            FROM workflow."submissionApprovalsHistory" a
            INNER JOIN workflow."submissionApprovalsSubset" b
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
				a."delegateUserId"
            FROM workflow."submissionApprovalsHistory" a
            INNER JOIN workflow."submissionApprovalsSubset" b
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

$function$
;


-- ==========================================================
-- Rename Contract Fulfillment Notification Template
-- ==========================================================

UPDATE notifications."notificationTemplates"
SET
    name = 'Contract Executed Template',
    subject = 'Contract Executed – {{contract_id}}'
WHERE name = 'Contract Fulfillment Template';

--------------------------------------------------------------------------------
-- ORIGINAL: V68__esign_initiated_delegate.sql  (Flyway V68)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: eSign Initiated list — show for delegate when set
-- Purpose  :
--   When workflow.submissionApprovals has approvalStatus = 'esign-initiated':
--     Case A: userId set, delegateUserId NULL
--             → show on that userId's eSign Initiated list
--     Case B: userId + delegateUserId set
--             → show on that delegateUserId's eSign Initiated list
--             (not the original userId)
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
    sh."approvalStatus",
    sh."roleId",
    up.email AS "userEmail"
FROM reports."myRequestsSubmissionSummaryView" s
INNER JOIN workflow."submissionApprovals" sh
    ON s."submissionId" = sh."submissionId"
INNER JOIN "userAccess"."userProfiles" up
    ON up.id = COALESCE(sh."delegateUserId", sh."userId")
WHERE sh."approvalStatus" = 'esign-initiated';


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

    lower(v."userEmail") = lower(p_email)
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
-- ORIGINAL: V69__configurations_module.sql  (Flyway V69)
--------------------------------------------------------------------------------

-- ==========================================================
-- Configurations module — permissions only (UI is frontend mock)
-- ==========================================================

INSERT INTO "userAccess".modules
(
    "featureId",
    name,
    code,
    description,
    "order",
    "logoUrl",
    "pageUrl"
)
SELECT
    f.id,
    'Configurations',
    'configurations',
    'Platform defaults, cron catalogue, contract prefixes, and Fusion sync velocity.',
    6,
    'Cog6ToothIcon',
    '/configurations'
FROM "userAccess".features f
WHERE f.code = 'settings'
  AND NOT EXISTS (
      SELECT 1 FROM "userAccess".modules m WHERE m.code = 'configurations'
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
    v.name,
    v.code,
    v.description,
    v.ord
FROM "userAccess".modules m
CROSS JOIN (
    VALUES
        ('View Configurations Page', 'view_configurations_page', 'View platform configurations', 1),
        ('Edit Configurations Page', 'edit_configurations_page', 'Edit platform configurations', 2)
) AS v(name, code, description, ord)
WHERE m.code = 'configurations'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess".components c
      WHERE c.code = v.code
  );

-- Admin-only grant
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
JOIN "userAccess".modules m ON m.code = 'configurations'
JOIN "userAccess".components c ON c."moduleId" = m.id
WHERE r.code = 'admin'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id
        AND rp."moduleId" = m.id
        AND rp."componentId" = c.id
  );

--------------------------------------------------------------------------------
-- ORIGINAL: V70__contract_details_history.sql  (Flyway V70)
--------------------------------------------------------------------------------

-- ============================================================
-- Create Contract Details History Table
-- ============================================================

CREATE TABLE IF NOT EXISTS contracts."contractDetailsHistory"
(
    "historyId" UUID PRIMARY KEY DEFAULT uuidv7(),

    -- Reference to the contract record
    "contractId" UUID NOT NULL,

    "contractName" VARCHAR(250) NOT NULL,
    "contractCode" VARCHAR(250) NOT NULL,
    "submissionRefId" UUID NOT NULL,
    "vendorId" UUID NOT NULL,
    "formSubmissionCode" VARCHAR(250),

    "budgetCurrency" VARCHAR(3),
    "budgetValue" NUMERIC(12,2),

    "contractStartDate" DATE,
    "contractEndDate" DATE,

    "departmentId" UUID,

    "requestorName" VARCHAR(100),
    "requestorEmail" VARCHAR(100),

    status contracts.contract_status NOT NULL,

    "parentContractId" UUID,

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL,
    "updatedAt" TIMESTAMPTZ NOT null,

    "createdBy" UUID,
    "updatedBy" UUID,
     -- History audit information
    "actionType" VARCHAR(20) NOT NULL,
    "historyAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_contract_history_contract_id
    ON contracts."contractDetailsHistory" ("contractId");

CREATE INDEX IF NOT EXISTS idx_contract_history_contract_code
    ON contracts."contractDetailsHistory" ("contractCode");

CREATE INDEX IF NOT EXISTS idx_contract_history_submission
    ON contracts."contractDetailsHistory" ("submissionRefId");

CREATE INDEX IF NOT EXISTS idx_contract_history_vendor
    ON contracts."contractDetailsHistory" ("vendorId");

CREATE INDEX IF NOT EXISTS idx_contract_history_status
    ON contracts."contractDetailsHistory" (status);

CREATE INDEX IF NOT EXISTS idx_contract_history_action_type
    ON contracts."contractDetailsHistory" ("actionType");

CREATE INDEX IF NOT EXISTS idx_contract_history_history_at
    ON contracts."contractDetailsHistory" ("historyAt");

CREATE INDEX IF NOT EXISTS idx_contract_history_created_by
    ON contracts."contractDetailsHistory" ("createdBy");

CREATE INDEX IF NOT EXISTS idx_contract_history_updated_by
    ON contracts."contractDetailsHistory" ("updatedBy");


-- ============================================================
-- Add new contract status
-- ============================================================

ALTER TYPE contracts.contract_status
ADD VALUE IF NOT EXISTS 'amended';


-- ============================================================
-- Add 'amended' status to forms.formSubmissions
-- ============================================================

ALTER TABLE forms."formSubmissions"
DROP CONSTRAINT IF EXISTS chk_formsubmissions_status;

ALTER TABLE forms."formSubmissions"
ADD CONSTRAINT chk_formsubmissions_status
CHECK
(
    status IN
    (
        'draft',
        'submitted',
        'pending',
        'approved',
        'rejected',
        'referback',
        'esign-initiated',
        'completed',
        'executed',
        'amended'
    )
);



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
            x."userName",
            x."userEmail",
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
			x."delegateUserId"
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
				a."delegateUserId"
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
				a."delegateUserId"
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
				a."delegateUserId"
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
				a."delegateUserId"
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

$function$
;


-- ============================================================
-- Migration: Add isUpcoming flag to contract details
-- ============================================================

ALTER TABLE contracts."contractDetails"
ADD COLUMN IF NOT EXISTS "isUpcoming" BOOLEAN NOT NULL DEFAULT FALSE;

--------------------------------------------------------------------------------
-- ORIGINAL: V71__client_admin_settings.sql  (Flyway V71)
--------------------------------------------------------------------------------

-- ============================================================
-- Flyway Migration
-- Create Admin Platform Settings, Cron Jobs,
-- and Module Prefix Settings
-- ============================================================

CREATE SCHEMA IF NOT EXISTS admin;

-- ============================================================
-- Enums
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'platform_theme'
          AND n.nspname = 'admin'
    ) THEN
        CREATE TYPE admin.platform_theme AS ENUM (
            'light',
            'dark',
            'system'
        );
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'schedule_frequency'
          AND n.nspname = 'admin'
    ) THEN
        CREATE TYPE admin.schedule_frequency AS ENUM (
            'seconds',
            'mins',
            'hours',
            'daily',
            'weekly',
            'monthly'
        );
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'code_part'
          AND n.nspname = 'admin'
    ) THEN
        CREATE TYPE admin.code_part AS ENUM (
            'sequence',
            'timestamp'
        );
    END IF;
END
$$;

-- ============================================================
-- Platform Settings
-- ============================================================

CREATE TABLE IF NOT EXISTS admin."platformSettings"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "platformTheme" admin.platform_theme,

    "logoURL" TEXT,

    language VARCHAR(50),

    "timeZone" VARCHAR(50),

    "dateFormat" VARCHAR(50),

    "timeFormat" VARCHAR(25),

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,

    "createdBy" UUID,

    "updatedBy" UUID,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Cron Jobs
-- ============================================================

CREATE TABLE IF NOT EXISTS admin."cronJobs"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "jobName" VARCHAR(250),

    "description" TEXT,

    "scheduleFrequency" admin.schedule_frequency,

    "scheduleUnit" INT,

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,

    "createdBy" UUID,

    "updatedBy" UUID,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Module Prefix Settings
-- ============================================================

CREATE TABLE IF NOT EXISTS admin."modulePrefixSettings"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "module" VARCHAR(50),

    "systemPrefix" VARCHAR(10),

    "organizationPrefix" VARCHAR(25),

    "codePart" admin.code_part,

    "sequenceStart" INT,

    "sequenceCode" VARCHAR(10),

    "timestampFormat" VARCHAR(25),

    "lastGeneratedCode" VARCHAR(50),

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,

    "createdBy" UUID,

    "updatedBy" UUID,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_platform_settings_active
    ON admin."platformSettings" ("isActive");

CREATE INDEX IF NOT EXISTS idx_cron_jobs_active
    ON admin."cronJobs" ("isActive");

CREATE INDEX IF NOT EXISTS idx_cron_jobs_frequency
    ON admin."cronJobs" ("scheduleFrequency");

CREATE INDEX IF NOT EXISTS idx_module_prefix_settings_module
    ON admin."modulePrefixSettings" ("module");

CREATE INDEX IF NOT EXISTS idx_module_prefix_settings_active
    ON admin."modulePrefixSettings" ("isActive");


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
              AND a."submissionId" = '019fd1df-8499-71e7-8144-9e3985d1ed62'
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
              AND a."submissionId" = '019fd1df-8499-71e7-8144-9e3985d1ed62'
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
              AND a."submissionId" = '019fd1df-8499-71e7-8144-9e3985d1ed62'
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
              AND a."submissionId" = '019fd1df-8499-71e7-8144-9e3985d1ed62'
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
