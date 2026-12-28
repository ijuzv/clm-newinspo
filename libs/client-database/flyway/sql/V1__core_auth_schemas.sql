-- V1__core_auth_schemas.sql-- Theme: Bootstrap, auth, CLM schemas-- Original Flyway range: V1 through V6 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V1__init.sql  (Flyway V1)
--------------------------------------------------------------------------------

-- CreateTable
CREATE TABLE "Contract" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Contract_pkey" PRIMARY KEY ("id")
);

--------------------------------------------------------------------------------
-- ORIGINAL: V2__test_client.sql  (Flyway V2)
--------------------------------------------------------------------------------

-- CreateTable
CREATE TABLE "testClient" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "counterparty" TEXT NOT NULL,
    "value" DECIMAL(12,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "testClient_pkey" PRIMARY KEY ("id")
);

-- Seed
INSERT INTO "testClient" ("id", "reference", "title", "counterparty", "value", "status", "createdAt", "updatedAt") VALUES
  ('tclt_seed001', 'CTR-2026-001', 'Master Services Agreement', 'Acme Corp', 250000.00, 'active', NOW(), NOW()),
  ('tclt_seed002', 'CTR-2026-002', 'Mutual NDA — Vendor onboarding', 'Globex Ltd', 0.00, 'review', NOW(), NOW()),
  ('tclt_seed003', 'CTR-2026-003', 'SaaS Platform Subscription', 'Internal IT', 48000.00, 'draft', NOW(), NOW()),
  ('tclt_seed004', 'CTR-2025-014', 'Data Processing Amendment', 'Acme Corp', 12000.00, 'active', NOW(), NOW()),
  ('tclt_seed005', 'CTR-2024-009', 'Legacy Support Renewal', 'OldVendor Inc', 8500.00, 'expired', NOW(), NOW());

--------------------------------------------------------------------------------
-- ORIGINAL: V3__auth_schema.sql  (Flyway V3)
--------------------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS auth;

--------------------------------------------------------------------------------
-- ORIGINAL: V4__auth_tables.sql  (Flyway V4)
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
-- ORIGINAL: V5__notification_tables.sql  (Flyway V5)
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

--------------------------------------------------------------------------------
-- ORIGINAL: V6__clm_schemas.sql  (Flyway V6)
--------------------------------------------------------------------------------


CREATE SCHEMA IF NOT EXISTS master;
CREATE SCHEMA IF NOT EXISTS "userAccess";
CREATE SCHEMA IF NOT EXISTS forms;
CREATE SCHEMA IF NOT EXISTS workflow;
CREATE SCHEMA IF NOT EXISTS audit;
CREATE SCHEMA IF NOT EXISTS reports;
