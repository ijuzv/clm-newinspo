-- V1__platform_bootstrap.sql
-- Theme: Platform bootstrap: client registry, test admin, auth, legacy notifications
-- Original Flyway range: V1 through V6 (contiguous, original order)
-- Safe for a FRESH empty database only.

--------------------------------------------------------------------------------
-- ORIGINAL: V1__init.sql  (Flyway V1)
--------------------------------------------------------------------------------

-- CreateTable
CREATE TABLE "Client" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Application" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Application_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientStack" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "stackName" TEXT NOT NULL,
    "apiUrl" TEXT,
    "webUrl" TEXT,
    "region" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientStack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeatureFlag" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL DEFAULT '{}',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeatureFlag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Metadata" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Metadata_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Client_slug_key" ON "Client"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Application_slug_key" ON "Application"("slug");

-- CreateIndex
CREATE INDEX "ClientStack_clientId_idx" ON "ClientStack"("clientId");

-- CreateIndex
CREATE UNIQUE INDEX "ClientStack_clientId_applicationId_stage_key" ON "ClientStack"("clientId", "applicationId", "stage");

-- CreateIndex
CREATE INDEX "FeatureFlag_clientId_applicationId_idx" ON "FeatureFlag"("clientId", "applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "FeatureFlag_clientId_applicationId_key_key" ON "FeatureFlag"("clientId", "applicationId", "key");

-- CreateIndex
CREATE INDEX "Metadata_clientId_applicationId_idx" ON "Metadata"("clientId", "applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "Metadata_clientId_applicationId_key_key" ON "Metadata"("clientId", "applicationId", "key");

-- AddForeignKey
ALTER TABLE "ClientStack" ADD CONSTRAINT "ClientStack_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientStack" ADD CONSTRAINT "ClientStack_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeatureFlag" ADD CONSTRAINT "FeatureFlag_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeatureFlag" ADD CONSTRAINT "FeatureFlag_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Metadata" ADD CONSTRAINT "Metadata_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Metadata" ADD CONSTRAINT "Metadata_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed applications
INSERT INTO "Application" ("id", "slug", "name", "createdAt", "updatedAt") VALUES
  ('app_web', 'web', 'Web', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('app_api', 'api', 'API', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('app_admin', 'admin', 'Admin', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

--------------------------------------------------------------------------------
-- ORIGINAL: V2__client_region.sql  (Flyway V2)
--------------------------------------------------------------------------------

-- AlterTable
ALTER TABLE "Client" ADD COLUMN "region" TEXT NOT NULL DEFAULT 'ap-southeast-2';

--------------------------------------------------------------------------------
-- ORIGINAL: V3__test_admin.sql  (Flyway V3)
--------------------------------------------------------------------------------

-- CreateTable
CREATE TABLE "testAdmin" (
    "id" TEXT NOT NULL,
    "task" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "testAdmin_pkey" PRIMARY KEY ("id")
);

-- Seed
INSERT INTO "testAdmin" ("id", "task", "category", "priority", "status", "createdAt", "updatedAt") VALUES
  ('tadm_seed001', 'Onboard acme tenant in ap-southeast-2', 'client', 'high', 'open', NOW(), NOW()),
  ('tadm_seed002', 'Deploy dev-apsoutheast2-acme-clm stack', 'stack', 'high', 'in_progress', NOW(), NOW()),
  ('tadm_seed003', 'Enable beta feature flags for globex', 'flag', 'normal', 'open', NOW(), NOW()),
  ('tadm_seed004', 'Sync metadata schema for client-web', 'metadata', 'low', 'done', NOW(), NOW()),
  ('tadm_seed005', 'Review prod admin DB backup policy', 'ops', 'normal', 'open', NOW(), NOW());

--------------------------------------------------------------------------------
-- ORIGINAL: V4__auth_schema.sql  (Flyway V4)
--------------------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS auth;

--------------------------------------------------------------------------------
-- ORIGINAL: V5__auth_tables.sql  (Flyway V5)
--------------------------------------------------------------------------------

CREATE TABLE auth.account (
    id text NOT NULL,
    "accountId" text NOT NULL,
    "providerId" text NOT NULL,
    "userId" text NOT NULL,
    "accessToken" text,
    "refreshToken" text,
    "idToken" text,
    "accessTokenExpiresAt" timestamp with time zone,
    "refreshTokenExpiresAt" timestamp with time zone,
    scope text,
    password text,
    "createdAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL,
    CONSTRAINT account_pkey PRIMARY KEY (id)
);

CREATE TABLE auth."user" (
    id text NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    "emailVerified" boolean NOT NULL,
    image text,
    "createdAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT user_pkey PRIMARY KEY (id),
    CONSTRAINT user_email_key UNIQUE (email)
);

CREATE TABLE auth.session (
    id text NOT NULL,
    "expiresAt" timestamp with time zone NOT NULL,
    token text NOT NULL,
    "createdAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp with time zone NOT NULL,
    "ipAddress" text,
    "userAgent" text,
    "userId" text NOT NULL,
    CONSTRAINT session_pkey PRIMARY KEY (id),
    CONSTRAINT session_token_key UNIQUE (token)
);

CREATE TABLE auth.verification (
    id text NOT NULL,
    identifier text NOT NULL,
    value text NOT NULL,
    "expiresAt" timestamp with time zone NOT NULL,
    "createdAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT verification_pkey PRIMARY KEY (id)
);

CREATE INDEX "account_userId_idx" ON auth.account USING btree ("userId");
CREATE INDEX "session_userId_idx" ON auth.session USING btree ("userId");
CREATE INDEX verification_identifier_idx ON auth.verification USING btree (identifier);

ALTER TABLE ONLY auth.account
    ADD CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES auth."user"(id) ON DELETE CASCADE;

ALTER TABLE ONLY auth.session
    ADD CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES auth."user"(id) ON DELETE CASCADE;

--------------------------------------------------------------------------------
-- ORIGINAL: V6__notification_tables.sql  (Flyway V6)
--------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "Notification" (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  priority TEXT NOT NULL DEFAULT 'normal',
  metadata JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "Notification_status_idx" ON "Notification" (status);
CREATE INDEX IF NOT EXISTS "Notification_createdAt_idx" ON "Notification" ("createdAt");

CREATE TABLE IF NOT EXISTS "NotificationRecipient" (
  id TEXT PRIMARY KEY,
  "notificationId" TEXT NOT NULL REFERENCES "Notification"(id) ON DELETE CASCADE,
  "recipientType" TEXT NOT NULL,
  "recipientRef" TEXT NOT NULL,
  "resolvedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "NotificationRecipient_notificationId_idx"
  ON "NotificationRecipient" ("notificationId");

CREATE TABLE IF NOT EXISTS "NotificationOutbox" (
  id TEXT PRIMARY KEY,
  "notificationId" TEXT NOT NULL UNIQUE REFERENCES "Notification"(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  "idempotencyKey" TEXT NOT NULL UNIQUE,
  "attemptCount" INT NOT NULL DEFAULT 0,
  "lastError" TEXT,
  "processedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "NotificationOutbox_status_idx" ON "NotificationOutbox" (status);

CREATE TABLE IF NOT EXISTS "NotificationDelivery" (
  id TEXT PRIMARY KEY,
  "notificationId" TEXT NOT NULL REFERENCES "Notification"(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  "resolvedAddress" TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  "externalId" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "NotificationDelivery_notificationId_idx"
  ON "NotificationDelivery" ("notificationId");
CREATE INDEX IF NOT EXISTS "NotificationDelivery_status_idx" ON "NotificationDelivery" (status);

CREATE TABLE IF NOT EXISTS "DeliveryAttempt" (
  id TEXT PRIMARY KEY,
  "deliveryId" TEXT NOT NULL REFERENCES "NotificationDelivery"(id) ON DELETE CASCADE,
  "attemptNumber" INT NOT NULL,
  status TEXT NOT NULL,
  error TEXT,
  "durationMs" INT,
  "attemptedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "DeliveryAttempt_deliveryId_idx" ON "DeliveryAttempt" ("deliveryId");

CREATE TABLE IF NOT EXISTS "NotificationPreference" (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "eventType" TEXT,
  channel TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("userId", "eventType", channel)
);

CREATE INDEX IF NOT EXISTS "NotificationPreference_userId_idx"
  ON "NotificationPreference" ("userId");

