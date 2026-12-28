-- V2__admin_catalog_notifications_infra.sql
-- Theme: Admin catalog, notification architecture v2, tenant infrastructure and costs
-- Original Flyway range: V7 through V9 (contiguous, original order)
-- Safe for a FRESH empty database only.

--------------------------------------------------------------------------------
-- ORIGINAL: V7__admin_tables.sql  (Flyway V7)
--------------------------------------------------------------------------------

-- ==========================================================
-- Schema
-- ==========================================================

CREATE SCHEMA IF NOT EXISTS admin;

-- ==========================================================
-- Countries
-- ==========================================================

CREATE TABLE IF NOT EXISTS admin.countries
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    iso3 VARCHAR(50),
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID
);

CREATE INDEX IF NOT EXISTS idx_admin_countries_name
ON admin.countries(name);

CREATE INDEX IF NOT EXISTS idx_admin_countries_active
ON admin.countries("isActive");

-- ==========================================================
-- States
-- ==========================================================

CREATE TABLE IF NOT EXISTS admin.states
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "countryId" UUID NOT NULL,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(150) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_admin_states_country_id
        FOREIGN KEY ("countryId")
        REFERENCES admin.countries(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT uq_admin_states_country_name
        UNIQUE ("countryId", name)
);

CREATE INDEX IF NOT EXISTS idx_admin_states_country
ON admin.states("countryId");

CREATE INDEX IF NOT EXISTS idx_admin_states_active
ON admin.states("isActive");

-- ==========================================================
-- Cities
-- ==========================================================

CREATE TABLE IF NOT EXISTS admin.cities
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "stateId" UUID,
    "countryId" UUID NOT NULL,
    name VARCHAR(150) NOT NULL,
    code VARCHAR(50),
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_admin_cities_state_id
        FOREIGN KEY ("stateId")
        REFERENCES admin.states(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,
    CONSTRAINT fk_admin_cities_country_id
        FOREIGN KEY ("countryId")
        REFERENCES admin.countries(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_admin_cities_country
ON admin.cities("countryId");

CREATE INDEX IF NOT EXISTS idx_admin_cities_state
ON admin.cities("stateId");

CREATE INDEX IF NOT EXISTS idx_admin_cities_active
ON admin.cities("isActive");

-- ==========================================================
-- Clients
-- ==========================================================

CREATE TABLE IF NOT EXISTS admin.clients
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "Name" VARCHAR(200) NOT NULL,
    "Code" VARCHAR(50) NOT NULL UNIQUE,    
    "legalName" VARCHAR(250),
    "tradeName" VARCHAR(200),
    email VARCHAR(150),
    phone VARCHAR(30),
    "websiteUrl" VARCHAR(500),
    "contactPersonName" VARCHAR(150),
    "countryId" UUID,
    "stateId" UUID,
    "cityId" UUID,
    "addressLine1" VARCHAR(255),
    "addressLine2" VARCHAR(255),
    "zipCode" VARCHAR(20),
    "dbHost" VARCHAR(255),
    "dbPort" INTEGER DEFAULT 5432,
    "dbName" VARCHAR(100),
    "dbRegion" VARCHAR(50),
    "dbUrl" VARCHAR(1000),
    "dbStatus" VARCHAR(30) DEFAULT 'provisioning',
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_clients_country_id
        FOREIGN KEY ("countryId")
        REFERENCES admin.countries(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,
    CONSTRAINT fk_clients_state_id
        FOREIGN KEY ("stateId")
        REFERENCES admin.states(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,
    CONSTRAINT fk_clients_city_id
        FOREIGN KEY ("cityId")
        REFERENCES admin.cities(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_clients_code
ON admin.clients("Code");

CREATE INDEX IF NOT EXISTS idx_clients_name
ON admin.clients("Name");

CREATE INDEX IF NOT EXISTS idx_clients_db_status
ON admin.clients("dbStatus");

CREATE INDEX IF NOT EXISTS idx_clients_active
ON admin.clients("isActive");

CREATE INDEX IF NOT EXISTS idx_clients_country
ON admin.clients("countryId");

CREATE INDEX IF NOT EXISTS idx_clients_state
ON admin.clients("stateId");

CREATE INDEX IF NOT EXISTS idx_clients_city
ON admin.clients("cityId");

CREATE INDEX IF NOT EXISTS idx_clients_created_by
ON admin.clients("createdBy");

CREATE INDEX IF NOT EXISTS idx_clients_updated_by
ON admin.clients("updatedBy");

-- ==========================================================
-- Features
-- ==========================================================

CREATE TABLE IF NOT EXISTS admin.features
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "featureName" VARCHAR(150) NOT NULL,
    "featureCode" VARCHAR(50) NOT NULL UNIQUE,    
    description TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID
);

CREATE INDEX IF NOT EXISTS idx_admin_features_code
ON admin.features("featureCode");

CREATE INDEX IF NOT EXISTS idx_admin_features_name
ON admin.features("featureName");

CREATE INDEX IF NOT EXISTS idx_admin_features_active
ON admin.features("isActive");

CREATE INDEX IF NOT EXISTS idx_admin_features_created_by
ON admin.features("createdBy");

CREATE INDEX IF NOT EXISTS idx_admin_features_updated_by
ON admin.features("updatedBy");

-- ==========================================================
-- Client Features
-- ==========================================================

CREATE TABLE IF NOT EXISTS admin."clientFeatures"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "clientId" UUID NOT NULL,
    "featureId" UUID NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
    "enabledAt" TIMESTAMPTZ,
    "disabledAt" TIMESTAMPTZ,
    remarks VARCHAR(1000),
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID,
    "updatedBy" UUID,
    CONSTRAINT fk_client_features_client_id
        FOREIGN KEY ("clientId")
        REFERENCES admin.clients(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT fk_client_features_feature_id
        FOREIGN KEY ("featureId")
        REFERENCES admin.features(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,
    CONSTRAINT uq_client_features_client_feature
        UNIQUE ("clientId", "featureId")
);

CREATE INDEX IF NOT EXISTS idx_client_features_client
ON admin."clientFeatures"("clientId");

CREATE INDEX IF NOT EXISTS idx_client_features_feature
ON admin."clientFeatures"("featureId");

CREATE INDEX IF NOT EXISTS idx_client_features_enabled
ON admin."clientFeatures"("isEnabled");

CREATE INDEX IF NOT EXISTS idx_client_features_client_enabled
ON admin."clientFeatures"("clientId", "isEnabled");

CREATE INDEX IF NOT EXISTS idx_client_features_created_by
ON admin."clientFeatures"("createdBy");

CREATE INDEX IF NOT EXISTS idx_client_features_updated_by
ON admin."clientFeatures"("updatedBy");

--------------------------------------------------------------------------------
-- ORIGINAL: V8__notification_architecture_v2.sql  (Flyway V8)
--------------------------------------------------------------------------------

-- ==========================================================
-- Flyway Migration V8: Admin Notification Architecture V2
-- ==========================================================

CREATE SCHEMA IF NOT EXISTS "notifications";

CREATE TABLE IF NOT EXISTS "notifications"."notificationEvents" (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    code VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(50) NOT NULL,
    description TEXT,
    "defaultChannels" VARCHAR(50)[] NOT NULL DEFAULT '{"email","in_app"}',
    "supportedRecipients" VARCHAR(50)[] NOT NULL DEFAULT '{"admin"}',
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "notifications"."notificationChannelPolicies" (
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "eventCode" VARCHAR(100) NOT NULL,
    channel VARCHAR(50) NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
    priority VARCHAR(20) NOT NULL DEFAULT 'normal',
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_admin_notification_channel_policy UNIQUE ("eventCode", channel)
);

INSERT INTO "notifications"."notificationEvents" (code, name, category, description, "defaultChannels", "supportedRecipients")
VALUES 
    ('admin.client.onboarded', 'Client Onboarded', 'tenant', 'Triggered when a new tenant client is onboarded', '{"email","in_app"}', '{"admin"}'),
    ('admin.license.expiring', 'License Expiring', 'license', 'Triggered when tenant license is near expiry', '{"email","in_app"}', '{"admin"}'),
    ('admin.job.failed', 'System Job Failed', 'system', 'Triggered when a background worker job fails', '{"email","in_app"}', '{"admin"}'),
    ('admin.infra.alert', 'Infrastructure Alert', 'infra', 'Triggered when infra metric crosses threshold', '{"email","sms","in_app"}', '{"admin"}')
ON CONFLICT (code) DO NOTHING;

--------------------------------------------------------------------------------
-- ORIGINAL: V9__tenant_infrastructure_and_costs.sql  (Flyway V9)
--------------------------------------------------------------------------------

-- CreateTable: TenantInfrastructure
CREATE TABLE IF NOT EXISTS "TenantInfrastructure" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'prod',
    "awsRegion" TEXT NOT NULL DEFAULT 'ap-southeast-2',
    "ecsClusterName" TEXT,
    "ecsServiceName" TEXT,
    "apiGatewayId" TEXT,
    "apiGatewayStage" TEXT DEFAULT '$default',
    "apiFunctionName" TEXT,
    "dbClusterIdentifier" TEXT,
    "s3BucketName" TEXT,
    "sqsQueueName" TEXT,
    "sqsDlqName" TEXT,
    "cloudfrontDistributionId" TEXT,
    "bedrockInferenceProfileArn" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TenantInfrastructure_pkey" PRIMARY KEY ("id")
);

-- CreateTable: TenantAwsCostDaily
CREATE TABLE IF NOT EXISTS "TenantAwsCostDaily" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "tenantSlug" TEXT NOT NULL,
    "usageDate" DATE NOT NULL,
    "service" VARCHAR(255) NOT NULL,
    "amount" DECIMAL(14,6) NOT NULL,
    "currency" VARCHAR(10) NOT NULL DEFAULT 'USD',
    "syncedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TenantAwsCostDaily_pkey" PRIMARY KEY ("id")
);

-- Indexes & Constraints for TenantInfrastructure
CREATE UNIQUE INDEX IF NOT EXISTS "TenantInfrastructure_clientId_stage_key" ON "TenantInfrastructure"("clientId", "stage");
CREATE INDEX IF NOT EXISTS "TenantInfrastructure_clientId_idx" ON "TenantInfrastructure"("clientId");

-- Indexes & Constraints for TenantAwsCostDaily
CREATE UNIQUE INDEX IF NOT EXISTS "TenantAwsCostDaily_tenantSlug_usageDate_service_key" ON "TenantAwsCostDaily"("tenantSlug", "usageDate", "service");
CREATE INDEX IF NOT EXISTS "TenantAwsCostDaily_clientId_usageDate_idx" ON "TenantAwsCostDaily"("clientId", "usageDate");
CREATE INDEX IF NOT EXISTS "TenantAwsCostDaily_tenantSlug_usageDate_idx" ON "TenantAwsCostDaily"("tenantSlug", "usageDate");

-- Foreign Keys
ALTER TABLE "TenantInfrastructure" 
    ADD CONSTRAINT "TenantInfrastructure_clientId_fkey" 
    FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TenantAwsCostDaily" 
    ADD CONSTRAINT "TenantAwsCostDaily_clientId_fkey" 
    FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

