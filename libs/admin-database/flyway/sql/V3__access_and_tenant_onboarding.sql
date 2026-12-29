-- V3__access_and_tenant_onboarding.sql
-- Theme: Admin access RBAC, tenant admin/onboarding, provisioning, devops purge and icons
-- Original Flyway range: V10 through V13 (contiguous, original order)
-- Safe for a FRESH empty database only.

--------------------------------------------------------------------------------
-- ORIGINAL: V10__admin_access_schema.sql  (Flyway V10)
--------------------------------------------------------------------------------

-- ==========================================================
-- Admin access control (schema + seeds + bootstrap login)
-- Default login: admin@clm.com / admin123
-- ==========================================================

CREATE SCHEMA IF NOT EXISTS "adminAccess";

CREATE TABLE IF NOT EXISTS "adminAccess"."userProfiles"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "firstName" VARCHAR(100) NOT NULL,
    "lastName" VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    phone VARCHAR(20),
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "avatarUrl" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID
);

-- Backfill profiles for any existing auth users before enforcing the FK.
INSERT INTO "adminAccess"."userProfiles" ("firstName", "lastName", email, "isActive")
SELECT
    COALESCE(NULLIF(split_part(u.name, ' ', 1), ''), 'Admin'),
    COALESCE(NULLIF(substring(u.name FROM position(' ' IN u.name) + 1), ''), 'User'),
    u.email,
    TRUE
FROM auth."user" u
WHERE NOT EXISTS (
    SELECT 1 FROM "adminAccess"."userProfiles" p WHERE p.email = u.email
);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_auth_user_admin_profile_email'
    ) THEN
        ALTER TABLE auth."user"
            ADD CONSTRAINT fk_auth_user_admin_profile_email
            FOREIGN KEY (email)
            REFERENCES "adminAccess"."userProfiles"(email)
            ON UPDATE CASCADE
            ON DELETE RESTRICT;
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS "adminAccess".roles
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "isSystemRole" BOOLEAN NOT NULL DEFAULT FALSE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_roles_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "adminAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_roles_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "adminAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS "adminAccess".features
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "order" INT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_features_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "adminAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_features_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "adminAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS "adminAccess".modules
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "featureId" UUID,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "order" INT NOT NULL DEFAULT 0,
    "logoUrl" TEXT,
    "pageUrl" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_modules_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "adminAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_modules_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "adminAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_modules_feature_id
        FOREIGN KEY ("featureId")
        REFERENCES "adminAccess".features(id)
        ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS "adminAccess".components
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "moduleId" UUID NOT NULL,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "order" INT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_components_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "adminAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_components_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "adminAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_components_module_id
        FOREIGN KEY ("moduleId")
        REFERENCES "adminAccess".modules(id)
        ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS "adminAccess"."userMappings"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "userId" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "effectiveFrom" DATE NOT NULL DEFAULT CURRENT_DATE,
    "effectiveTo" DATE,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_user_mappings_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "adminAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_user_mappings_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "adminAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_user_mappings_user_id
        FOREIGN KEY ("userId")
        REFERENCES "adminAccess"."userProfiles"(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_user_mappings_role_id
        FOREIGN KEY ("roleId")
        REFERENCES "adminAccess".roles(id)
        ON DELETE RESTRICT,
    CONSTRAINT uq_user_role_effective
        UNIQUE ("userId", "roleId", "effectiveFrom")
);

CREATE TABLE IF NOT EXISTS "adminAccess"."rolePermissions"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "roleId" UUID NOT NULL,
    "moduleId" UUID NOT NULL,
    "componentId" UUID NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_role_permissions_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "adminAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_role_permissions_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "adminAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_role_permissions_role_id
        FOREIGN KEY ("roleId")
        REFERENCES "adminAccess".roles(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_role_permissions_module_id
        FOREIGN KEY ("moduleId")
        REFERENCES "adminAccess".modules(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_role_permissions_component_id
        FOREIGN KEY ("componentId")
        REFERENCES "adminAccess".components(id)
        ON DELETE RESTRICT,
    CONSTRAINT uq_role_module_component
        UNIQUE ("roleId", "moduleId", "componentId")
);

CREATE INDEX IF NOT EXISTS idx_modules_feature
    ON "adminAccess".modules("featureId");
CREATE INDEX IF NOT EXISTS idx_components_module
    ON "adminAccess".components("moduleId");
CREATE INDEX IF NOT EXISTS idx_user_mappings_user
    ON "adminAccess"."userMappings"("userId");
CREATE INDEX IF NOT EXISTS idx_user_mappings_role
    ON "adminAccess"."userMappings"("roleId");
CREATE INDEX IF NOT EXISTS idx_user_mappings_active
    ON "adminAccess"."userMappings"("userId", "isActive", "effectiveFrom", "effectiveTo");
CREATE INDEX IF NOT EXISTS idx_role_permissions_role
    ON "adminAccess"."rolePermissions"("roleId");
CREATE INDEX IF NOT EXISTS idx_role_permissions_active
    ON "adminAccess"."rolePermissions"("roleId", "moduleId", "componentId", "isActive");

-- ==========================================================
-- Seed roles, features, modules, components, role permissions
-- ==========================================================

INSERT INTO "adminAccess".roles (name, code, description, "isSystemRole", "isActive")
SELECT v.name, v.code, v.description, TRUE, TRUE
FROM (VALUES
    ('Super Admin', 'super_admin', 'Full platform access'),
    ('DevOps', 'devops', 'Provisioning and infrastructure operations'),
    ('Monitoring', 'monitoring', 'Read-only monitoring access'),
    ('Guest', 'guest', 'Tenant Invite form edit access')
) AS v(name, code, description)
WHERE NOT EXISTS (
    SELECT 1 FROM "adminAccess".roles r WHERE r.code = v.code
);

INSERT INTO "adminAccess".features (name, code, description, "order", "isActive")
SELECT v.name, v.code, v.description, v.ord, TRUE
FROM (VALUES
    ('Overview', 'overview', 'Admin dashboard', 10),
    ('Tenant Management', 'tenant_management', 'Tenant lifecycle', 20),
    ('DevOps', 'devops', 'DevOps portal', 30),
    ('Monitoring', 'monitoring', 'Monitoring portal', 40),
    ('Configurations', 'configurations', 'Platform configuration', 50)
) AS v(name, code, description, ord)
WHERE NOT EXISTS (
    SELECT 1 FROM "adminAccess".features f WHERE f.code = v.code
);

INSERT INTO "adminAccess".modules ("featureId", name, code, description, "order", "pageUrl", "isActive")
SELECT f.id, v.name, v.code, v.description, v.ord, v.page_url, TRUE
FROM (VALUES
    ('overview', 'Dashboard', 'dashboard', 'Overview dashboard', 10, '/'),
    ('tenant_management', 'Tenants', 'tenants', 'Tenant list and detail', 10, '/tenants'),
    ('tenant_management', 'Registrations', 'registrations', 'Registration review', 20, '/organizations/registrations'),
    ('tenant_management', 'Provisioning', 'provisioning', 'Provisioning dashboard', 30, '/organizations/provisioning'),
    ('tenant_management', 'Activation', 'activation', 'Tenant activation', 40, '/organizations/activation'),
    ('devops', 'Queue', 'devops_queue', 'DevOps queue', 10, '/devops/queue'),
    ('monitoring', 'Status', 'monitoring_status', 'Monitoring status', 10, '/monitoring/status'),
    ('configurations', 'User Management', 'user_management', 'Admin user management', 10, '/user-management')
) AS v(feature_code, name, code, description, ord, page_url)
JOIN "adminAccess".features f ON f.code = v.feature_code
WHERE NOT EXISTS (
    SELECT 1 FROM "adminAccess".modules m WHERE m.code = v.code
);

INSERT INTO "adminAccess".components ("moduleId", name, code, description, "order", "isActive")
SELECT m.id, v.name, v.code, v.description, v.ord, TRUE
FROM (VALUES
    ('dashboard', 'View Dashboard', 'view_dashboard', 'View overview dashboard', 10),
    ('tenants', 'View Tenants', 'view_tenants', 'View tenant list', 10),
    ('tenants', 'Create Tenant', 'create_tenant', 'Create tenant', 20),
    ('tenants', 'Edit Tenant', 'edit_tenant', 'Edit tenant', 30),
    ('tenants', 'Delete Tenant', 'delete_tenant', 'Deactivate tenant', 40),
    ('registrations', 'View Registrations', 'view_registrations', 'View registrations', 10),
    ('registrations', 'Approve Registration', 'approve_registration', 'Approve registration', 20),
    ('registrations', 'Edit Registration', 'edit_registration', 'Edit registration', 30),
    ('provisioning', 'View Provisioning', 'view_provisioning', 'View provisioning', 10),
    ('provisioning', 'Run Provisioning', 'run_provisioning', 'Trigger provisioning', 20),
    ('provisioning', 'Edit Provisioning', 'edit_provisioning', 'Edit provisioning', 30),
    ('activation', 'View Activation', 'view_activation', 'View activation', 10),
    ('activation', 'Activate Tenant', 'activate_tenant', 'Activate tenant', 20),
    ('activation', 'Edit Activation', 'edit_activation', 'Edit activation', 30),
    ('devops_queue', 'View DevOps Queue', 'view_devops_queue', 'View devops queue', 10),
    ('devops_queue', 'Edit DevOps Queue', 'edit_devops_queue', 'Edit devops jobs', 20),
    ('monitoring_status', 'View Monitoring', 'view_monitoring_status', 'View monitoring status', 10),
    ('user_management', 'View Users Tab', 'view_user_tab', 'UM users tab', 10),
    ('user_management', 'View Roles Tab', 'view_roles_tab', 'UM roles tab', 20),
    ('user_management', 'View Features Tab', 'view_feature_table', 'UM features tab', 30),
    ('user_management', 'View Modules Tab', 'view_modules_tab', 'UM modules tab', 40),
    ('user_management', 'View Permissions Tab', 'view_permission_tab', 'UM permissions tab', 50),
    ('user_management', 'View User Page', 'view_user_page', 'List users', 60),
    ('user_management', 'Add User', 'add_user_page', 'Create user', 70),
    ('user_management', 'Edit User', 'edit_user_page', 'Edit user', 80),
    ('user_management', 'Delete User', 'delete_user_page', 'Deactivate user', 90),
    ('user_management', 'Detailed User', 'detailed_user_page', 'User detail', 100),
    ('user_management', 'Add Roles', 'add_roles_page', 'Create role', 110),
    ('user_management', 'Edit Roles', 'edit_roles_page', 'Edit role', 120),
    ('user_management', 'Delete Roles', 'delete_roles_page', 'Delete role', 130),
    ('user_management', 'Detailed Roles', 'detailed_roles_page', 'Role detail', 140),
    ('user_management', 'Edit Features', 'edit_feature_page', 'Edit feature', 150),
    ('user_management', 'Edit Modules', 'edit_module_page', 'Edit module', 160),
    ('user_management', 'Edit Permissions', 'edit_permission_page', 'Edit role permissions', 170)
) AS v(module_code, name, code, description, ord)
JOIN "adminAccess".modules m ON m.code = v.module_code
WHERE NOT EXISTS (
    SELECT 1 FROM "adminAccess".components c WHERE c.code = v.code
);

INSERT INTO "adminAccess"."rolePermissions" ("roleId", "moduleId", "componentId", "isActive")
SELECT r.id, c."moduleId", c.id, TRUE
FROM "adminAccess".roles r
CROSS JOIN "adminAccess".components c
WHERE r.code = 'super_admin'
  AND c."isActive" = TRUE
  AND NOT EXISTS (
      SELECT 1 FROM "adminAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id AND rp."moduleId" = c."moduleId" AND rp."componentId" = c.id
  );

INSERT INTO "adminAccess"."rolePermissions" ("roleId", "moduleId", "componentId", "isActive")
SELECT r.id, c."moduleId", c.id, TRUE
FROM "adminAccess".roles r
JOIN "adminAccess".components c ON c.code IN (
    'view_dashboard',
    'view_provisioning', 'run_provisioning', 'edit_provisioning',
    'view_activation', 'activate_tenant', 'edit_activation',
    'view_devops_queue', 'edit_devops_queue'
)
WHERE r.code = 'devops'
  AND NOT EXISTS (
      SELECT 1 FROM "adminAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id AND rp."moduleId" = c."moduleId" AND rp."componentId" = c.id
  );

INSERT INTO "adminAccess"."rolePermissions" ("roleId", "moduleId", "componentId", "isActive")
SELECT r.id, c."moduleId", c.id, TRUE
FROM "adminAccess".roles r
JOIN "adminAccess".components c ON c.code IN (
    'view_monitoring_status'
)
WHERE r.code = 'monitoring'
  AND NOT EXISTS (
      SELECT 1 FROM "adminAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id AND rp."moduleId" = c."moduleId" AND rp."componentId" = c.id
  );

INSERT INTO "adminAccess"."rolePermissions" ("roleId", "moduleId", "componentId", "isActive")
SELECT r.id, c."moduleId", c.id, TRUE
FROM "adminAccess".roles r
JOIN "adminAccess".components c ON c.code IN (
    'view_tenants',
    'edit_tenant'
)
WHERE r.code = 'guest'
  AND NOT EXISTS (
      SELECT 1 FROM "adminAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id AND rp."moduleId" = c."moduleId" AND rp."componentId" = c.id
  );

-- ==========================================================
-- Bootstrap super_admin profile + role mapping + auth login
-- Default password: admin123 (same hash style as client V18)
-- ==========================================================

INSERT INTO "adminAccess"."userProfiles" ("firstName", "lastName", email, "isActive")
SELECT 'Super', 'Admin', 'admin@clm.com', TRUE
WHERE NOT EXISTS (
    SELECT 1 FROM "adminAccess"."userProfiles" WHERE email = 'admin@clm.com'
);

INSERT INTO "adminAccess"."userMappings" ("userId", "roleId", "effectiveFrom", "isActive")
SELECT u.id, r.id, CURRENT_DATE, TRUE
FROM "adminAccess"."userProfiles" u
JOIN "adminAccess".roles r ON r.code = 'super_admin'
WHERE u.email = 'admin@clm.com'
  AND NOT EXISTS (
      SELECT 1
      FROM "adminAccess"."userMappings" um
      WHERE um."userId" = u.id AND um."roleId" = r.id
  );

-- Auth user (must exist after profile — FK on email)
INSERT INTO auth."user"
(
    id,
    name,
    email,
    "emailVerified",
    "createdAt",
    "updatedAt"
)
SELECT
    'usr_admin_clm_001',
    'Super Admin',
    'admin@clm.com',
    TRUE,
    NOW(),
    NOW()
WHERE NOT EXISTS (
    SELECT 1 FROM auth."user" WHERE email = 'admin@clm.com'
);

-- Credential account — ponytail: precomputed better-auth hash for admin123
INSERT INTO auth.account
(
    id,
    "accountId",
    "providerId",
    "userId",
    password,
    "createdAt",
    "updatedAt"
)
SELECT
    gen_random_uuid()::text,
    'admin@clm.com',
    'credential',
    u.id,
    'fa1efb107e92b68285b4b9269cf2caae:c283d628e17a56dd8bb36a7cbef5af53c3efa4401cfd3ce45b9477e2e033b3985c771c5a93277c51e3a8837af2b54676820c6a05d4941ae90a009298ca13d869',
    NOW(),
    NOW()
FROM auth."user" u
WHERE u.email = 'admin@clm.com'
  AND NOT EXISTS (
      SELECT 1
      FROM auth.account a
      WHERE a."accountId" = 'admin@clm.com'
        AND a."providerId" = 'credential'
  );

--------------------------------------------------------------------------------
-- ORIGINAL: V11__tenant_admin.sql  (Flyway V11)
--------------------------------------------------------------------------------

-- ==========================================================
-- Tenant admin: catalogs (admin) + tenantAdmins (clients)
-- ==========================================================

CREATE SCHEMA IF NOT EXISTS clients;

-- ==========================================================
-- admin.regions
-- ==========================================================

CREATE TABLE IF NOT EXISTS admin.regions
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID
);

CREATE INDEX IF NOT EXISTS idx_admin_regions_active
ON admin.regions("isActive");

-- ==========================================================
-- admin.plans
-- ==========================================================

CREATE TABLE IF NOT EXISTS admin.plans
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID
);

CREATE INDEX IF NOT EXISTS idx_admin_plans_active
ON admin.plans("isActive");

-- ==========================================================
-- admin.planFeatures (maps to existing admin.features)
-- ==========================================================

CREATE TABLE IF NOT EXISTS admin."planFeatures"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "planId" UUID NOT NULL,
    "featureId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_plan_features_plan_id
        FOREIGN KEY ("planId")
        REFERENCES admin.plans(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    CONSTRAINT fk_plan_features_feature_id
        FOREIGN KEY ("featureId")
        REFERENCES admin.features(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT uq_plan_features_plan_feature
        UNIQUE ("planId", "featureId")
);

CREATE INDEX IF NOT EXISTS idx_plan_features_plan
ON admin."planFeatures"("planId");

CREATE INDEX IF NOT EXISTS idx_plan_features_feature
ON admin."planFeatures"("featureId");

-- ==========================================================
-- clients.tenantAdminDisplayIdSeq (for TRUFYRE-##### displayId)
-- ==========================================================

CREATE SEQUENCE IF NOT EXISTS clients."tenantAdminDisplayIdSeq"
    AS BIGINT
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

-- ==========================================================
-- clients.tenantAdmins
-- ==========================================================

CREATE TABLE IF NOT EXISTS clients."tenantAdmins"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "displayId" VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(200) NOT NULL,
    email VARCHAR(150) NOT NULL,
    slug VARCHAR(100) NOT NULL UNIQUE,
    domain VARCHAR(255),
    "logoId" VARCHAR(500),
    "planId" UUID NOT NULL,
    "regionId" UUID NOT NULL,
    "userSeats" INTEGER NOT NULL DEFAULT 0,
    "blobStorageGb" INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'draft',
    "termsAcceptedAt" TIMESTAMPTZ,
    "rejectionReason" VARCHAR(1000),
    "invitedBy" UUID,
    "invitedAt" TIMESTAMPTZ,
    "actionBy" UUID,
    "actionAt" TIMESTAMPTZ,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_tenant_admins_plan_id
        FOREIGN KEY ("planId")
        REFERENCES admin.plans(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_tenant_admins_region_id
        FOREIGN KEY ("regionId")
        REFERENCES admin.regions(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT chk_tenant_admins_status
        CHECK (status IN (
            'draft',
            'invited',
            'clarification',
            'pending_review',
            'approved',
            'rejected',
            'active'
        ))
);

CREATE INDEX IF NOT EXISTS idx_tenant_admins_status
ON clients."tenantAdmins"(status);

CREATE INDEX IF NOT EXISTS idx_tenant_admins_active
ON clients."tenantAdmins"("isActive");

CREATE INDEX IF NOT EXISTS idx_tenant_admins_plan
ON clients."tenantAdmins"("planId");

CREATE INDEX IF NOT EXISTS idx_tenant_admins_region
ON clients."tenantAdmins"("regionId");

CREATE INDEX IF NOT EXISTS idx_tenant_admins_email
ON clients."tenantAdmins"(email);

-- Drop legacy customized-feature table if present (use admin.clientFeatures instead)
DROP TABLE IF EXISTS clients."tenantAdminFeatures";

-- ==========================================================
-- Reuse admin.clientFeatures for customized tenant feature map
-- (clientId → clients.tenantAdmins.id)
-- ==========================================================

ALTER TABLE admin."clientFeatures"
    DROP CONSTRAINT IF EXISTS fk_client_features_client_id;

ALTER TABLE admin."clientFeatures"
    ADD CONSTRAINT fk_client_features_client_id
        FOREIGN KEY ("clientId")
        REFERENCES clients."tenantAdmins"(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE;

-- ==========================================================
-- clients.tenantAdminStatusHistory
-- ==========================================================

CREATE TABLE IF NOT EXISTS clients."tenantAdminStatusHistory"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "tenantAdminId" UUID NOT NULL,
    "fromStatus" VARCHAR(30),
    "toStatus" VARCHAR(30) NOT NULL,
    "actedBy" UUID,
    "actedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reason VARCHAR(1000),
    CONSTRAINT fk_tenant_admin_status_history_tenant
        FOREIGN KEY ("tenantAdminId")
        REFERENCES clients."tenantAdmins"(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tenant_admin_status_history_tenant
ON clients."tenantAdminStatusHistory"("tenantAdminId");

CREATE INDEX IF NOT EXISTS idx_tenant_admin_status_history_acted
ON clients."tenantAdminStatusHistory"("actedAt");

-- ==========================================================
-- Seeds: regions
-- ==========================================================

INSERT INTO admin.regions (code, name, "isActive")
SELECT v.code, v.name, TRUE
FROM (VALUES
    ('ap-southeast-2', 'Asia Pacific (Sydney)'),
    ('eu-west-1', 'Europe (Ireland)'),
    ('us-east-1', 'US East (N. Virginia)')
) AS v(code, name)
WHERE NOT EXISTS (
    SELECT 1 FROM admin.regions r WHERE r.code = v.code
);

-- ==========================================================
-- Seeds: plans
-- ==========================================================

INSERT INTO admin.plans (code, name, description, "isActive")
SELECT v.code, v.name, v.description, TRUE
FROM (VALUES
    ('starter', 'Starter', 'Entry-level plan'),
    ('standard', 'Standard', 'Standard plan'),
    ('enterprise', 'Enterprise', 'Full enterprise plan'),
    ('customized', 'Customized', 'Custom feature selection')
) AS v(code, name, description)
WHERE NOT EXISTS (
    SELECT 1 FROM admin.plans p WHERE p.code = v.code
);

-- ==========================================================
-- Seeds: product features (admin.features — reuse table)
-- ==========================================================

INSERT INTO admin.features ("featureName", "featureCode", description, "isActive")
SELECT v.name, v.code, v.description, TRUE
FROM (VALUES
    ('Overview', 'overview', 'Dashboards and summary metrics.'),
    ('Procurement', 'procurement', 'Vendor, RFP, and proposal management.'),
    ('Contract Lifecycle', 'contract_lifecycle', 'Contract creation and lifecycle.'),
    ('Finance', 'finance', 'Purchase orders and contract finance.'),
    ('Settings', 'settings', 'Form, workflow, user, and notification settings.')
) AS v(name, code, description)
WHERE NOT EXISTS (
    SELECT 1 FROM admin.features f WHERE f."featureCode" = v.code
);

-- ==========================================================
-- Seeds: planFeatures (starter ⊂ standard ⊂ enterprise)
-- ==========================================================

INSERT INTO admin."planFeatures" ("planId", "featureId")
SELECT p.id, f.id
FROM admin.plans p
CROSS JOIN admin.features f
WHERE p.code = 'starter'
  AND f."featureCode" IN ('overview', 'procurement')
  AND NOT EXISTS (
      SELECT 1 FROM admin."planFeatures" pf
      WHERE pf."planId" = p.id AND pf."featureId" = f.id
  );

INSERT INTO admin."planFeatures" ("planId", "featureId")
SELECT p.id, f.id
FROM admin.plans p
CROSS JOIN admin.features f
WHERE p.code = 'standard'
  AND f."featureCode" IN ('overview', 'procurement', 'contract_lifecycle', 'finance')
  AND NOT EXISTS (
      SELECT 1 FROM admin."planFeatures" pf
      WHERE pf."planId" = p.id AND pf."featureId" = f.id
  );

INSERT INTO admin."planFeatures" ("planId", "featureId")
SELECT p.id, f.id
FROM admin.plans p
CROSS JOIN admin.features f
WHERE p.code = 'enterprise'
  AND f."featureCode" IN ('overview', 'procurement', 'contract_lifecycle', 'finance', 'settings')
  AND NOT EXISTS (
      SELECT 1 FROM admin."planFeatures" pf
      WHERE pf."planId" = p.id AND pf."featureId" = f.id
  );

--------------------------------------------------------------------------------
-- ORIGINAL: V12__tenant_provisioning.sql  (Flyway V12)
--------------------------------------------------------------------------------

-- ==========================================================
-- Tenant provisioning jobs + status extensions + RBAC cleanup
-- ==========================================================

-- Extend tenantAdmins status CHECK: provisioned + suspended (future)
ALTER TABLE clients."tenantAdmins"
    DROP CONSTRAINT IF EXISTS chk_tenant_admins_status;

ALTER TABLE clients."tenantAdmins"
    ADD CONSTRAINT chk_tenant_admins_status
        CHECK (status IN (
            'draft',
            'invited',
            'clarification',
            'pending_review',
            'approved',
            'rejected',
            'provisioned',
            'active',
            'suspended'
        ));

-- ==========================================================
-- clients.provisioningStepDefs
-- ==========================================================

CREATE TABLE IF NOT EXISTS clients."provisioningStepDefs"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "planId" UUID,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_provisioning_step_defs_plan_id
        FOREIGN KEY ("planId")
        REFERENCES admin.plans(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_provisioning_step_defs_active
ON clients."provisioningStepDefs"("isActive", "sortOrder");

-- ==========================================================
-- clients.tenantProvisionings
-- ==========================================================

CREATE TABLE IF NOT EXISTS clients."tenantProvisionings"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "tenantAdminId" UUID NOT NULL UNIQUE,
    status VARCHAR(30) NOT NULL DEFAULT 'pending',
    "claimedBy" UUID,
    "claimedAt" TIMESTAMPTZ,
    "canComplete" BOOLEAN NOT NULL DEFAULT FALSE,
    "completedAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_tenant_provisionings_tenant
        FOREIGN KEY ("tenantAdminId")
        REFERENCES clients."tenantAdmins"(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    CONSTRAINT chk_tenant_provisionings_status
        CHECK (status IN (
            'pending',
            'inprogress',
            'clarification',
            'completed'
        ))
);

CREATE INDEX IF NOT EXISTS idx_tenant_provisionings_status
ON clients."tenantProvisionings"(status);

CREATE INDEX IF NOT EXISTS idx_tenant_provisionings_claimed
ON clients."tenantProvisionings"("claimedBy");

-- ==========================================================
-- clients.tenantProvisioningSteps
-- ==========================================================

CREATE TABLE IF NOT EXISTS clients."tenantProvisioningSteps"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "provisioningId" UUID NOT NULL,
    "stepDefId" UUID NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'pending',
    "issueNote" VARCHAR(2000),
    "completedAt" TIMESTAMPTZ,
    "completedBy" UUID,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_tenant_provisioning_steps_job
        FOREIGN KEY ("provisioningId")
        REFERENCES clients."tenantProvisionings"(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    CONSTRAINT fk_tenant_provisioning_steps_def
        FOREIGN KEY ("stepDefId")
        REFERENCES clients."provisioningStepDefs"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT uq_tenant_provisioning_steps_job_def
        UNIQUE ("provisioningId", "stepDefId"),
    CONSTRAINT chk_tenant_provisioning_steps_status
        CHECK (status IN (
            'pending',
            'in_progress',
            'blocked',
            'completed'
        ))
);

CREATE INDEX IF NOT EXISTS idx_tenant_provisioning_steps_job
ON clients."tenantProvisioningSteps"("provisioningId");

CREATE INDEX IF NOT EXISTS idx_tenant_provisioning_steps_status
ON clients."tenantProvisioningSteps"(status);

-- ==========================================================
-- clients.tenantProvisioningStepLogs
-- ==========================================================

CREATE TABLE IF NOT EXISTS clients."tenantProvisioningStepLogs"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "stepId" UUID NOT NULL,
    "provisioningId" UUID NOT NULL,
    "fromStatus" VARCHAR(30),
    "toStatus" VARCHAR(30) NOT NULL,
    "actedBy" UUID,
    reason VARCHAR(2000),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_tenant_provisioning_step_logs_step
        FOREIGN KEY ("stepId")
        REFERENCES clients."tenantProvisioningSteps"(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    CONSTRAINT fk_tenant_provisioning_step_logs_job
        FOREIGN KEY ("provisioningId")
        REFERENCES clients."tenantProvisionings"(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tenant_provisioning_step_logs_step
ON clients."tenantProvisioningStepLogs"("stepId");

CREATE INDEX IF NOT EXISTS idx_tenant_provisioning_step_logs_job
ON clients."tenantProvisioningStepLogs"("provisioningId", "createdAt");

-- ==========================================================
-- Seed global provisioning steps
-- ==========================================================

INSERT INTO clients."provisioningStepDefs" (code, name, description, "sortOrder", "isActive")
SELECT v.code, v.name, v.description, v.ord, TRUE
FROM (VALUES
    ('dns_setup', 'DNS setup', 'Configure DNS records for the tenant domain', 10),
    ('ssl_certs', 'SSL certificates', 'Issue and attach TLS certificates', 20),
    ('db_provision', 'Database provision', 'Provision tenant database / schema', 30),
    ('app_deploy', 'App deploy', 'Deploy application services', 40),
    ('s3_bucket', 'S3 bucket', 'Create and configure storage bucket', 50),
    ('ses_config', 'SES config', 'Configure email sending', 60),
    ('smoke_test', 'Smoke test', 'Run end-to-end smoke checks', 70),
    ('handoff_checklist', 'Handoff checklist', 'Final handoff before activation', 80)
) AS v(code, name, description, ord)
WHERE NOT EXISTS (
    SELECT 1 FROM clients."provisioningStepDefs" d WHERE d.code = v.code
);

-- ==========================================================
-- RBAC: deactivate devops / monitoring nav; grant monitoring tenants
-- ==========================================================

UPDATE "adminAccess".features
SET "isActive" = FALSE, "updatedAt" = NOW()
WHERE code IN ('devops', 'monitoring');

UPDATE "adminAccess".modules
SET "isActive" = FALSE, "updatedAt" = NOW()
WHERE code IN ('devops_queue', 'monitoring_status');

UPDATE "adminAccess".components
SET "isActive" = FALSE, "updatedAt" = NOW()
WHERE code IN (
    'view_devops_queue',
    'edit_devops_queue',
    'view_monitoring_status'
);

-- Monitoring: view tenants (read)
INSERT INTO "adminAccess"."rolePermissions" ("roleId", "moduleId", "componentId", "isActive")
SELECT r.id, c."moduleId", c.id, TRUE
FROM "adminAccess".roles r
JOIN "adminAccess".components c ON c.code = 'view_tenants'
WHERE r.code = 'monitoring'
  AND NOT EXISTS (
      SELECT 1 FROM "adminAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id AND rp."moduleId" = c."moduleId" AND rp."componentId" = c.id
  );

-- DevOps: provisioning only (drop activation + devops_queue grants if present)
UPDATE "adminAccess"."rolePermissions" rp
SET "isActive" = FALSE, "updatedAt" = NOW()
FROM "adminAccess".roles r,
     "adminAccess".components c
WHERE rp."roleId" = r.id
  AND rp."componentId" = c.id
  AND r.code = 'devops'
  AND c.code IN (
      'view_activation',
      'activate_tenant',
      'edit_activation',
      'view_devops_queue',
      'edit_devops_queue'
  );

-- Ensure devops has provisioning permissions
INSERT INTO "adminAccess"."rolePermissions" ("roleId", "moduleId", "componentId", "isActive")
SELECT r.id, c."moduleId", c.id, TRUE
FROM "adminAccess".roles r
JOIN "adminAccess".components c ON c.code IN (
    'view_dashboard',
    'view_provisioning',
    'run_provisioning',
    'edit_provisioning'
)
WHERE r.code = 'devops'
  AND NOT EXISTS (
      SELECT 1 FROM "adminAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id AND rp."moduleId" = c."moduleId" AND rp."componentId" = c.id
  );

--------------------------------------------------------------------------------
-- ORIGINAL: V13__purge_devops_monitoring_and_module_icons.sql  (Flyway V13)
--------------------------------------------------------------------------------

-- Purge removed DevOps / Monitoring portal catalog + seed module icons.
-- Roles `devops` / `monitoring` stay; portal features/modules/components go away.
-- Dashboard is super-admin only: revoke view_dashboard from non–super_admin roles.
-- logoUrl stores Heroicon component names (same pattern as client-web).

DELETE FROM "adminAccess"."rolePermissions" rp
USING "adminAccess".components c
WHERE rp."componentId" = c.id
  AND c.code IN (
    'view_devops_queue',
    'edit_devops_queue',
    'view_monitoring_status'
  );

DELETE FROM "adminAccess".components
WHERE code IN (
    'view_devops_queue',
    'edit_devops_queue',
    'view_monitoring_status'
);

DELETE FROM "adminAccess".modules
WHERE code IN ('devops_queue', 'monitoring_status');

DELETE FROM "adminAccess".features
WHERE code IN ('devops', 'monitoring');

DELETE FROM "adminAccess"."rolePermissions" rp
USING "adminAccess".roles r,
      "adminAccess".components c
WHERE rp."roleId" = r.id
  AND rp."componentId" = c.id
  AND c.code = 'view_dashboard'
  AND r.code <> 'super_admin';

UPDATE "adminAccess".modules
SET "logoUrl" = v.icon, "updatedAt" = NOW()
FROM (VALUES
    ('dashboard', 'HomeIcon'),
    ('tenants', 'BuildingOffice2Icon'),
    ('registrations', 'ClipboardDocumentCheckIcon'),
    ('provisioning', 'QueueListIcon'),
    ('activation', 'SparklesIcon'),
    ('user_management', 'UsersIcon')
) AS v(code, icon)
WHERE "adminAccess".modules.code = v.code;

