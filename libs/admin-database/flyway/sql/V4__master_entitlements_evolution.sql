-- V4__master_entitlements_evolution.sql
-- Theme: Master schema rename, entitlements rewrite, patches (icons, secrets, Ask AI, region, sync)
-- Original Flyway range: V14 through V21 (contiguous, original order)
-- Safe for a FRESH empty database only.

--------------------------------------------------------------------------------
-- ORIGINAL: V14__master_schema_and_tenants.sql  (Flyway V14)
--------------------------------------------------------------------------------

-- ==========================================================
-- V13: admin → master; tenantAdmins → tenants; clientFeatures → tenantFeatures
-- ==========================================================

-- 1. Rename schema admin → master
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'admin')
       AND NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'master')
    THEN
        EXECUTE 'ALTER SCHEMA admin RENAME TO master';
    END IF;
END $$;

-- 2. Rename tenants table / sequence / history
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'clients' AND table_name = 'tenantAdmins'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'clients' AND table_name = 'tenants'
    ) THEN
        EXECUTE 'ALTER TABLE clients."tenantAdmins" RENAME TO "tenants"';
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'clients' AND c.relkind = 'S' AND c.relname = 'tenantAdminDisplayIdSeq'
    ) AND NOT EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'clients' AND c.relkind = 'S' AND c.relname = 'tenantDisplayIdSeq'
    ) THEN
        EXECUTE 'ALTER SEQUENCE clients."tenantAdminDisplayIdSeq" RENAME TO "tenantDisplayIdSeq"';
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'clients' AND table_name = 'tenantAdminStatusHistory'
    ) AND NOT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'clients' AND table_name = 'tenantStatusHistory'
    ) THEN
        EXECUTE 'ALTER TABLE clients."tenantAdminStatusHistory" RENAME TO "tenantStatusHistory"';
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'clients'
          AND table_name = 'tenantStatusHistory'
          AND column_name = 'tenantAdminId'
    ) THEN
        EXECUTE 'ALTER TABLE clients."tenantStatusHistory" RENAME COLUMN "tenantAdminId" TO "tenantId"';
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'clients'
          AND table_name = 'tenantProvisionings'
          AND column_name = 'tenantAdminId'
    ) THEN
        EXECUTE 'ALTER TABLE clients."tenantProvisionings" RENAME COLUMN "tenantAdminId" TO "tenantId"';
    END IF;
END $$;

-- 3. Move master.clientFeatures → clients.tenantFeatures
CREATE TABLE IF NOT EXISTS clients."tenantFeatures"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "tenantId" UUID NOT NULL,
    "featureId" UUID NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
    "enabledAt" TIMESTAMPTZ,
    "disabledAt" TIMESTAMPTZ,
    remarks VARCHAR(1000),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_tenant_features_tenant_id
        FOREIGN KEY ("tenantId")
        REFERENCES clients."tenants"(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    CONSTRAINT fk_tenant_features_feature_id
        FOREIGN KEY ("featureId")
        REFERENCES master.features(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT uq_tenant_features_tenant_feature
        UNIQUE ("tenantId", "featureId")
);

CREATE INDEX IF NOT EXISTS idx_tenant_features_tenant
ON clients."tenantFeatures"("tenantId");

CREATE INDEX IF NOT EXISTS idx_tenant_features_feature
ON clients."tenantFeatures"("featureId");

CREATE INDEX IF NOT EXISTS idx_tenant_features_enabled
ON clients."tenantFeatures"("isEnabled");

CREATE INDEX IF NOT EXISTS idx_tenant_features_tenant_enabled
ON clients."tenantFeatures"("tenantId", "isEnabled");

CREATE INDEX IF NOT EXISTS idx_tenant_features_created_by
ON clients."tenantFeatures"("createdBy");

CREATE INDEX IF NOT EXISTS idx_tenant_features_updated_by
ON clients."tenantFeatures"("updatedBy");

-- Migrate existing customized / client feature rows (if old table still present)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'master' AND table_name = 'clientFeatures'
    ) THEN
        INSERT INTO clients."tenantFeatures" (
            id, "tenantId", "featureId", "isEnabled", "enabledAt", "disabledAt",
            remarks, "createdAt", "updatedAt", "createdBy", "updatedBy"
        )
        SELECT
            cf.id,
            cf."clientId",
            cf."featureId",
            cf."isEnabled",
            cf."enabledAt",
            cf."disabledAt",
            cf.remarks,
            cf."createdAt",
            cf."updatedAt",
            cf."createdBy",
            cf."updatedBy"
        FROM master."clientFeatures" cf
        WHERE EXISTS (
            SELECT 1 FROM clients."tenants" t WHERE t.id = cf."clientId"
        )
        AND NOT EXISTS (
            SELECT 1 FROM clients."tenantFeatures" tf
            WHERE tf."tenantId" = cf."clientId" AND tf."featureId" = cf."featureId"
        );

        DROP TABLE master."clientFeatures";
    END IF;
END $$;

-- 4. Backfill plan features for tenants with no tenantFeatures rows yet
INSERT INTO clients."tenantFeatures" (
    "tenantId", "featureId", "isEnabled", "enabledAt", "createdAt", "updatedAt"
)
SELECT
    t.id,
    pf."featureId",
    TRUE,
    NOW(),
    NOW(),
    NOW()
FROM clients."tenants" t
INNER JOIN master."planFeatures" pf ON pf."planId" = t."planId"
WHERE NOT EXISTS (
    SELECT 1 FROM clients."tenantFeatures" tf WHERE tf."tenantId" = t.id
)
ON CONFLICT ("tenantId", "featureId") DO NOTHING;

--------------------------------------------------------------------------------
-- ORIGINAL: V15__tenant_admin_email_unique.sql  (Flyway V15)
--------------------------------------------------------------------------------

-- Unique tenant invite email (always stored lowercased by API).
-- Drop non-unique index first; UNIQUE creates its own index.

DROP INDEX IF EXISTS clients.idx_tenant_admins_email;

ALTER TABLE clients."tenants"
    ADD CONSTRAINT uq_tenants_email UNIQUE (email);

-- tenantFeatures.planId (V14 installs that already created the table without it)
ALTER TABLE clients."tenantFeatures"
    ADD COLUMN IF NOT EXISTS "planId" UUID;

UPDATE clients."tenantFeatures" tf
SET "planId" = t."planId"
FROM clients."tenants" t
WHERE t.id = tf."tenantId"
  AND tf."planId" IS NULL;

-- leftover rows with no tenant match: any existing plan
UPDATE clients."tenantFeatures" tf
SET "planId" = (SELECT p.id FROM master.plans p ORDER BY p."createdAt" ASC LIMIT 1)
WHERE tf."planId" IS NULL
  AND EXISTS (SELECT 1 FROM master.plans);

ALTER TABLE clients."tenantFeatures"
    ALTER COLUMN "planId" SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_tenant_features_plan_id'
    ) THEN
        ALTER TABLE clients."tenantFeatures"
            ADD CONSTRAINT fk_tenant_features_plan_id
            FOREIGN KEY ("planId")
            REFERENCES master.plans(id)
            ON UPDATE CASCADE
            ON DELETE RESTRICT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tenant_features_plan
ON clients."tenantFeatures"("planId");

--------------------------------------------------------------------------------
-- ORIGINAL: V16__tenant_entitlements_support.sql  (Flyway V16)
--------------------------------------------------------------------------------

-- ==========================================================
-- Drop plans; master product modules (isAddon); tenantModules;
-- invite fields; support tickets; adminAccess Tenant Workspace
-- ==========================================================

-- ----------------------------------------------------------
-- 1) Tenant invite fields
-- ----------------------------------------------------------

ALTER TABLE clients.tenants
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS "businessUseCase" TEXT,
    ADD COLUMN IF NOT EXISTS "expectedUserCount" INTEGER;

-- ----------------------------------------------------------
-- 2) Snapshot old tenant feature codes before catalog rewrite
-- ----------------------------------------------------------

CREATE TEMP TABLE tmp_tenant_old_features AS
SELECT
    tf."tenantId",
    f."featureCode"
FROM clients."tenantFeatures" tf
JOIN master.features f ON f.id = tf."featureId"
WHERE tf."isEnabled" = TRUE;

-- ----------------------------------------------------------
-- 3) Drop plan FKs / plan tables
-- ----------------------------------------------------------

ALTER TABLE clients."tenantFeatures"
    DROP CONSTRAINT IF EXISTS fk_tenant_features_plan_id;

DROP INDEX IF EXISTS clients.idx_tenant_features_plan;

ALTER TABLE clients."tenantFeatures"
    DROP COLUMN IF EXISTS "planId";

ALTER TABLE clients.tenants
    DROP CONSTRAINT IF EXISTS fk_tenant_admins_plan_id;

DROP INDEX IF EXISTS clients.idx_tenant_admins_plan;

ALTER TABLE clients.tenants
    DROP COLUMN IF EXISTS "planId";

ALTER TABLE clients."provisioningStepDefs"
    DROP CONSTRAINT IF EXISTS fk_provisioning_step_defs_plan_id;

ALTER TABLE clients."provisioningStepDefs"
    DROP COLUMN IF EXISTS "planId";

DROP TABLE IF EXISTS master."planFeatures";
DROP TABLE IF EXISTS master.plans;

-- ----------------------------------------------------------
-- 4) Rewrite master.features to V146 product catalog
-- ----------------------------------------------------------

DELETE FROM clients."tenantFeatures";

DELETE FROM master.features;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'master'
          AND table_name = 'features'
          AND column_name = 'order'
    ) THEN
        ALTER TABLE master.features ADD COLUMN "order" INTEGER NOT NULL DEFAULT 0;
    END IF;
END $$;

INSERT INTO master.features
(
    "featureName",
    "featureCode",
    description,
    "isActive",
    "order"
)
SELECT
    v.name,
    v.code,
    v.description,
    TRUE,
    v.ord
FROM
(
    VALUES
        ('Overview', 'overview', 'Platform overview and dashboard', 1),
        ('Procurement', 'procurement', 'RFP and proposal management', 2),
        ('Contract Management', 'contract_management', 'Contract lifecycle and repository', 3),
        ('Finance', 'finance', 'Contracts, investment, and reimbursement', 4),
        ('AI', 'ai', 'AI insights and add-ons', 5),
        ('Vendor', 'vendor', 'Vendor management and feedback', 6),
        ('Customization', 'customization', 'Form, workflow, and notification builders', 7),
        ('Settings', 'settings', 'User management, configuration, connectors', 8)
) AS v(name, code, description, ord);

-- ----------------------------------------------------------
-- 5) master.modules (product entitlement modules)
-- ----------------------------------------------------------

CREATE TABLE IF NOT EXISTS master.modules
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "featureId" UUID NOT NULL,
    name VARCHAR(150) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "isAddon" BOOLEAN NOT NULL DEFAULT FALSE,
    "parentModuleId" UUID,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_master_modules_feature_id
        FOREIGN KEY ("featureId")
        REFERENCES master.features(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_master_modules_parent_module_id
        FOREIGN KEY ("parentModuleId")
        REFERENCES master.modules(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT chk_master_modules_addon_parent
        CHECK (
            ("isAddon" = FALSE AND "parentModuleId" IS NULL)
            OR ("isAddon" = TRUE AND "parentModuleId" IS NOT NULL)
        )
);

CREATE INDEX IF NOT EXISTS idx_master_modules_feature
    ON master.modules("featureId");

CREATE INDEX IF NOT EXISTS idx_master_modules_active
    ON master.modules("isActive");

CREATE INDEX IF NOT EXISTS idx_master_modules_addon
    ON master.modules("isAddon");

-- Non-addon modules
INSERT INTO master.modules
(
    "featureId",
    name,
    code,
    description,
    "order",
    "isActive",
    "isAddon"
)
SELECT
    f.id,
    v.name,
    v.code,
    v.description,
    v.ord,
    TRUE,
    FALSE
FROM master.features f
INNER JOIN
(
    VALUES
        ('overview', 'Dashboard', 'dashboard', 'Overview dashboard', 1),
        ('procurement', 'RFP Management', 'rfp_management', 'Create and manage RFPs', 1),
        ('procurement', 'Proposals Management', 'proposals_management', 'Review and manage proposals', 2),
        ('contract_management', 'Contract Lifecycle', 'contract_lifecycle', 'Contract lifecycle activities', 1),
        ('contract_management', 'Contract Repository', 'contract_repository', 'Contract repository', 2),
        ('finance', 'Contracts', 'contracts', 'Finance contracts', 1),
        ('finance', 'Investment', 'investment', 'Investment activities', 2),
        ('finance', 'Reimbursement', 'reimbursement', 'Reimbursement activities', 3),
        ('ai', 'AI Insights', 'ai_insights', 'AI-generated insights', 1),
        ('vendor', 'Vendor Management', 'vendor_management', 'Vendor lifecycle', 1),
        ('vendor', 'Vendor Feedback', 'vendor_feedbacks', 'Vendor feedback', 2),
        ('customization', 'Form Builder', 'form_builder', 'Dynamic forms', 1),
        ('customization', 'Workflow Builder', 'workflow_builder', 'Approval workflows', 2),
        ('customization', 'Notifications Builder', 'notification_builder', 'Notification templates', 3),
        ('settings', 'User Management', 'user_management', 'Users and roles', 1),
        ('settings', 'Configuration', 'configurations', 'Platform configuration', 2),
        ('settings', 'Connectors', 'connectors', 'External connectors', 3)
) AS v(feature_code, name, code, description, ord)
    ON f."featureCode" = v.feature_code
WHERE NOT EXISTS
(
    SELECT 1 FROM master.modules m WHERE m.code = v.code
);

-- Addon modules (parent must exist)
INSERT INTO master.modules
(
    "featureId",
    name,
    code,
    description,
    "order",
    "isActive",
    "isAddon",
    "parentModuleId"
)
SELECT
    f.id,
    v.name,
    v.code,
    v.description,
    v.ord,
    TRUE,
    TRUE,
    p.id
FROM master.features f
INNER JOIN
(
    VALUES
        ('contract_management', 'AI Summary', 'add_on_ai_summary', 'AI Summary add-on', 3, 'contract_lifecycle'),
        ('ai', 'Ask AI', 'add_on_ask_ai', 'Ask AI add-on', 2, 'ai_insights')
) AS v(feature_code, name, code, description, ord, parent_code)
    ON f."featureCode" = v.feature_code
INNER JOIN master.modules p ON p.code = v.parent_code
WHERE NOT EXISTS
(
    SELECT 1 FROM master.modules m WHERE m.code = v.code
);

-- ----------------------------------------------------------
-- 6) clients.tenantModules
-- ----------------------------------------------------------

CREATE TABLE IF NOT EXISTS clients."tenantModules"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "tenantId" UUID NOT NULL,
    "moduleId" UUID NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
    "enabledAt" TIMESTAMPTZ,
    "disabledAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_tenant_modules_tenant_id
        FOREIGN KEY ("tenantId")
        REFERENCES clients.tenants(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    CONSTRAINT fk_tenant_modules_module_id
        FOREIGN KEY ("moduleId")
        REFERENCES master.modules(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT uq_tenant_modules_tenant_module
        UNIQUE ("tenantId", "moduleId")
);

CREATE INDEX IF NOT EXISTS idx_tenant_modules_tenant
    ON clients."tenantModules"("tenantId");

CREATE INDEX IF NOT EXISTS idx_tenant_modules_module
    ON clients."tenantModules"("moduleId");

CREATE INDEX IF NOT EXISTS idx_tenant_modules_enabled
    ON clients."tenantModules"("tenantId", "isEnabled");

-- ----------------------------------------------------------
-- 7) Migrate entitlements from old feature codes + force Settings
-- ----------------------------------------------------------

-- Map legacy codes → new feature codes
CREATE TEMP TABLE tmp_feature_map
(
    old_code TEXT,
    new_code TEXT
);

INSERT INTO tmp_feature_map (old_code, new_code)
VALUES
    ('overview', 'overview'),
    ('procurement', 'procurement'),
    ('contract_lifecycle', 'contract_management'),
    ('contract_management', 'contract_management'),
    ('finance', 'finance'),
    ('intelligence', 'ai'),
    ('settings', 'settings');

INSERT INTO clients."tenantFeatures"
(
    "tenantId",
    "featureId",
    "isEnabled",
    "enabledAt"
)
SELECT DISTINCT
    t."tenantId",
    f.id,
    TRUE,
    NOW()
FROM tmp_tenant_old_features t
JOIN tmp_feature_map m ON m.old_code = t."featureCode"
JOIN master.features f ON f."featureCode" = m.new_code;

-- Always enable Settings for every existing tenant
INSERT INTO clients."tenantFeatures"
(
    "tenantId",
    "featureId",
    "isEnabled",
    "enabledAt"
)
SELECT
    ten.id,
    f.id,
    TRUE,
    NOW()
FROM clients.tenants ten
CROSS JOIN master.features f
WHERE f."featureCode" = 'settings'
  AND NOT EXISTS
(
    SELECT 1
    FROM clients."tenantFeatures" tf
    WHERE tf."tenantId" = ten.id
      AND tf."featureId" = f.id
);

-- Enable all non-addon modules for each enabled feature
INSERT INTO clients."tenantModules"
(
    "tenantId",
    "moduleId",
    "isEnabled",
    "enabledAt"
)
SELECT
    tf."tenantId",
    m.id,
    TRUE,
    NOW()
FROM clients."tenantFeatures" tf
JOIN master.modules m ON m."featureId" = tf."featureId"
WHERE tf."isEnabled" = TRUE
  AND m."isAddon" = FALSE
  AND m."isActive" = TRUE
  AND NOT EXISTS
(
    SELECT 1
    FROM clients."tenantModules" tm
    WHERE tm."tenantId" = tf."tenantId"
      AND tm."moduleId" = m.id
);

-- ----------------------------------------------------------
-- 8) Support tickets
-- ----------------------------------------------------------

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'support_ticket_status'
          AND n.nspname = 'clients'
    ) THEN
        CREATE TYPE clients.support_ticket_status AS ENUM (
            'RAISED',
            'CLAIMED',
            'ESCALATED',
            'RESOLVED'
        );
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS clients."supportTickets"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "tenantId" UUID NOT NULL,
    subject VARCHAR(300) NOT NULL,
    description TEXT NOT NULL,
    status clients.support_ticket_status NOT NULL DEFAULT 'RAISED',
    "raisedBy" UUID,
    "claimedBy" UUID,
    "claimedAt" TIMESTAMPTZ,
    "escalatedBy" UUID,
    "escalatedAt" TIMESTAMPTZ,
    "escalateReason" VARCHAR(2000),
    "resolvedBy" UUID,
    "resolvedAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_support_tickets_tenant
        FOREIGN KEY ("tenantId")
        REFERENCES clients.tenants(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_tenant
    ON clients."supportTickets"("tenantId");

CREATE INDEX IF NOT EXISTS idx_support_tickets_status
    ON clients."supportTickets"(status);

CREATE TABLE IF NOT EXISTS clients."supportTicketComments"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "ticketId" UUID NOT NULL,
    "authorId" UUID,
    body TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_support_ticket_comments_ticket
        FOREIGN KEY ("ticketId")
        REFERENCES clients."supportTickets"(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_support_ticket_comments_ticket
    ON clients."supportTicketComments"("ticketId");

-- ----------------------------------------------------------
-- 9) adminAccess: Tenant Workspace
-- ----------------------------------------------------------

INSERT INTO "adminAccess".features
(
    name,
    code,
    description,
    "order",
    "isActive"
)
SELECT
    'Tenant Workspace',
    'tenant_workspace',
    'Tenant onboarding and support',
    50,
    TRUE
WHERE NOT EXISTS
(
    SELECT 1 FROM "adminAccess".features WHERE code = 'tenant_workspace'
);

INSERT INTO "adminAccess".modules
(
    "featureId",
    name,
    code,
    description,
    "order",
    "pageUrl",
    "isActive"
)
SELECT
    f.id,
    v.name,
    v.code,
    v.description,
    v.ord,
    v.page_url,
    TRUE
FROM "adminAccess".features f
CROSS JOIN
(
    VALUES
        ('Onboarding', 'onboarding', 'Tenant onboarding form and welcome', 10, '/workspace/onboarding'),
        ('Support', 'support', 'Raise and track support tickets', 20, '/workspace/support')
) AS v(name, code, description, ord, page_url)
WHERE f.code = 'tenant_workspace'
  AND NOT EXISTS
(
    SELECT 1 FROM "adminAccess".modules m WHERE m.code = v.code
);

-- Guest-facing components live under Tenant Workspace modules.
INSERT INTO "adminAccess".components
(
    "moduleId",
    name,
    code,
    description,
    "order",
    "isActive"
)
SELECT
    m.id,
    v.name,
    v.code,
    v.description,
    v.ord,
    TRUE
FROM "adminAccess".modules m
CROSS JOIN
(
    VALUES
        ('onboarding', 'View Onboarding', 'view_onboarding', 'View onboarding module', 10),
        ('onboarding', 'Edit Onboarding', 'edit_onboarding', 'Edit onboarding form', 20),
        ('support', 'View Support', 'view_support', 'View support tickets', 10),
        ('support', 'Raise Ticket', 'raise_ticket', 'Raise a support ticket', 20)
) AS v(module_code, name, code, description, ord)
WHERE m.code = v.module_code
  AND NOT EXISTS
(
    SELECT 1 FROM "adminAccess".components c WHERE c.code = v.code
);

-- Staff ticket ops live under Tenants (not Tenant Workspace).
INSERT INTO "adminAccess".components
(
    "moduleId",
    name,
    code,
    description,
    "order",
    "isActive"
)
SELECT
    m.id,
    v.name,
    v.code,
    v.description,
    v.ord,
    TRUE
FROM "adminAccess".modules m
CROSS JOIN
(
    VALUES
        ('Claim Ticket', 'claim_ticket', 'Claim a support ticket', 80),
        ('Escalate Ticket', 'escalate_ticket', 'Escalate a support ticket', 90),
        ('Resolve Ticket', 'resolve_ticket', 'Resolve a support ticket', 100)
) AS v(name, code, description, ord)
WHERE m.code = 'tenants'
  AND NOT EXISTS
(
    SELECT 1 FROM "adminAccess".components c WHERE c.code = v.code
);

-- Guest only: Tenant Workspace modules (no Tenants nav for guests).
INSERT INTO "adminAccess"."rolePermissions"
(
    "roleId",
    "moduleId",
    "componentId",
    "isActive"
)
SELECT
    r.id,
    c."moduleId",
    c.id,
    TRUE
FROM "adminAccess".roles r
CROSS JOIN "adminAccess".components c
WHERE r.code = 'guest'
  AND c.code IN ('view_onboarding', 'edit_onboarding', 'view_support', 'raise_ticket')
  AND NOT EXISTS
(
    SELECT 1
    FROM "adminAccess"."rolePermissions" rp
    WHERE rp."roleId" = r.id
      AND rp."componentId" = c.id
);

-- Monitoring: claim + escalate from tenant detail Tickets tab.
INSERT INTO "adminAccess"."rolePermissions"
(
    "roleId",
    "moduleId",
    "componentId",
    "isActive"
)
SELECT
    r.id,
    c."moduleId",
    c.id,
    TRUE
FROM "adminAccess".roles r
CROSS JOIN "adminAccess".components c
WHERE r.code = 'monitoring'
  AND c.code IN ('claim_ticket', 'escalate_ticket')
  AND NOT EXISTS
(
    SELECT 1
    FROM "adminAccess"."rolePermissions" rp
    WHERE rp."roleId" = r.id
      AND rp."componentId" = c.id
);

-- Guests use Tenant Workspace only — drop legacy Tenants module grants (V10).
DELETE FROM "adminAccess"."rolePermissions" rp
USING "adminAccess".roles r,
      "adminAccess".components c
WHERE rp."roleId" = r.id
  AND rp."componentId" = c.id
  AND r.code = 'guest'
  AND c.code IN ('view_tenants', 'edit_tenant');

-- ----------------------------------------------------------
-- 10) Provisioning: Connector Configs + SSO before handoff
-- ----------------------------------------------------------

INSERT INTO clients."provisioningStepDefs"
(
    code,
    name,
    description,
    "sortOrder",
    "isActive"
)
SELECT
    v.code,
    v.name,
    v.description,
    v.ord,
    TRUE
FROM
(
    VALUES
        (
            'connector_configs',
            'Connector Configs',
            'Configure tenant connectors and integrations',
            72
        ),
        (
            'sso_integration',
            'SSO integration',
            'Configure single sign-on for the tenant',
            74
        )
) AS v(code, name, description, ord)
WHERE NOT EXISTS
(
    SELECT 1 FROM clients."provisioningStepDefs" d WHERE d.code = v.code
);

--------------------------------------------------------------------------------
-- ORIGINAL: V17__tenant_workspace_module_icons.sql  (Flyway V17)
--------------------------------------------------------------------------------

-- Tenant Workspace module icons (Heroicon component names, same pattern as V13).

UPDATE "adminAccess".modules
SET "logoUrl" = v.logo, "updatedAt" = NOW()
FROM (VALUES
    ('onboarding', 'RocketLaunchIcon'),
    ('support', 'LifebuoyIcon')
) AS v(code, logo)
WHERE "adminAccess".modules.code = v.code;

--------------------------------------------------------------------------------
-- ORIGINAL: V18__tenant_infrastructure_secret_arns.sql  (Flyway V18)
--------------------------------------------------------------------------------

-- Add databaseSecretArn and applicationSecretArn to TenantInfrastructure
ALTER TABLE "TenantInfrastructure"
  ADD COLUMN IF NOT EXISTS "databaseSecretArn" TEXT,
  ADD COLUMN IF NOT EXISTS "applicationSecretArn" TEXT;

--------------------------------------------------------------------------------
-- ORIGINAL: V19__ask_ai_peer_module.sql  (Flyway V19)
--------------------------------------------------------------------------------

-- Ask AI becomes a peer module under feature `ai` (independent of AI Insights).
-- Code stays `add_on_ask_ai` for client component sync compatibility.
UPDATE master.modules
SET "isAddon" = FALSE,
    "parentModuleId" = NULL,
    "description" = 'Ask AI',
    "updatedAt" = NOW()
WHERE code = 'add_on_ask_ai';

--------------------------------------------------------------------------------
-- ORIGINAL: V20__deactivate_eu_west_1_region.sql  (Flyway V20)
--------------------------------------------------------------------------------

-- Remove Europe (Ireland). Reassign any tenants still on it to Sydney first (FK).
UPDATE clients."tenants" t
SET "regionId" = (SELECT id FROM master.regions WHERE code = 'ap-southeast-2' LIMIT 1),
    "updatedAt" = NOW()
WHERE t."regionId" = (SELECT id FROM master.regions WHERE code = 'eu-west-1' LIMIT 1)
  AND EXISTS (SELECT 1 FROM master.regions WHERE code = 'ap-southeast-2');

DELETE FROM master.regions
WHERE code = 'eu-west-1';

--------------------------------------------------------------------------------
-- ORIGINAL: V21__tenant_entitlements_pending_sync.sql  (Flyway V21)
--------------------------------------------------------------------------------

-- Track whether admin entitlements need a push to the client DB.
ALTER TABLE clients."tenants"
  ADD COLUMN IF NOT EXISTS "entitlementsPendingSync" BOOLEAN NOT NULL DEFAULT false;

-- Snapshot of codes last successfully synced to the client (for sync warning diffs).
ALTER TABLE clients."tenants"
  ADD COLUMN IF NOT EXISTS "lastSyncedEntitlements" JSONB NULL;

COMMENT ON COLUMN clients."tenants"."entitlementsPendingSync" IS
  'True after approve/save until a successful client feature sync.';
COMMENT ON COLUMN clients."tenants"."lastSyncedEntitlements" IS
  'Last successful sync payload: { featureCodes, moduleCodes, addonCodes }.';

