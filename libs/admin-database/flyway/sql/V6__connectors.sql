-- V6__connectors.sql
-- Admin catalog of connector types + per-tenant connector rows + nav.

CREATE SCHEMA IF NOT EXISTS connectors;

CREATE TABLE IF NOT EXISTS connectors."connectorTypes" (
    id                   UUID PRIMARY KEY DEFAULT uuidv7(),
    code                 VARCHAR(100) NOT NULL,
    category             VARCHAR(100) NOT NULL,
    label                VARCHAR(200) NOT NULL,
    description          TEXT,
    "hasDefaultConfig"   BOOLEAN NOT NULL DEFAULT FALSE,
    "isIntegrated"       BOOLEAN NOT NULL DEFAULT FALSE,
    "isActive"           BOOLEAN NOT NULL DEFAULT TRUE,
    "sortOrder"          INTEGER NOT NULL DEFAULT 0,
    "createdAt"          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt"          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_connector_types_code UNIQUE (code)
);

CREATE INDEX IF NOT EXISTS idx_connector_types_category
  ON connectors."connectorTypes" (category);
CREATE INDEX IF NOT EXISTS idx_connector_types_active
  ON connectors."connectorTypes" ("isActive");
CREATE INDEX IF NOT EXISTS idx_connector_types_integrated
  ON connectors."connectorTypes" ("isIntegrated");

CREATE TABLE IF NOT EXISTS connectors.connectors (
    id                       TEXT PRIMARY KEY,
    "clientId"               UUID NOT NULL,
    "connectorTypeId"        UUID NOT NULL,
    name                     TEXT NOT NULL,
    category                 TEXT NOT NULL,
    description              TEXT,
    config                   JSONB NOT NULL DEFAULT '{}'::jsonb,
    "isDefault"              BOOLEAN NOT NULL DEFAULT FALSE,
    "isActive"               BOOLEAN NOT NULL DEFAULT FALSE,
    "isSynced"               BOOLEAN NOT NULL DEFAULT FALSE,
    "useHostedCredentials"   BOOLEAN NOT NULL DEFAULT FALSE,
    "createdAt"              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt"              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdById"            TEXT,
    "updatedById"            TEXT,
    CONSTRAINT fk_connectors_client
      FOREIGN KEY ("clientId") REFERENCES clients.tenants (id)
      ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_connectors_type
      FOREIGN KEY ("connectorTypeId") REFERENCES connectors."connectorTypes" (id)
      ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_connectors_client
  ON connectors.connectors ("clientId");
CREATE INDEX IF NOT EXISTS idx_connectors_type
  ON connectors.connectors ("connectorTypeId");
CREATE INDEX IF NOT EXISTS idx_connectors_active
  ON connectors.connectors ("isActive");

CREATE UNIQUE INDEX IF NOT EXISTS uq_connectors_active_per_tenant_type
  ON connectors.connectors ("clientId", "connectorTypeId")
  WHERE "isActive" = TRUE;

-- Stable IDs so tenant public."connectorTypes" rows match admin catalog.
-- isIntegrated: tenant Activate/Sync UI only for email, slack, docuseal, docusign.
INSERT INTO connectors."connectorTypes"
  (id, code, category, label, description, "hasDefaultConfig", "isIntegrated", "sortOrder")
VALUES
  ('a1000000-0000-4000-8000-000000000001', 'email', 'notification', 'Email',
   'Send via AWS SES or SMTP.', FALSE, TRUE, 10),
  ('a1000000-0000-4000-8000-000000000002', 'teams', 'notification', 'Microsoft Teams',
   'Teams incoming webhook.', FALSE, FALSE, 20),
  ('a1000000-0000-4000-8000-000000000003', 'slack', 'notification', 'Slack',
   'Slack incoming webhook.', FALSE, TRUE, 30),
  ('a1000000-0000-4000-8000-000000000004', 'google_chat', 'notification', 'Google Chat',
   'Google Chat space webhook.', FALSE, FALSE, 40),
  ('a1000000-0000-4000-8000-000000000005', 'sms', 'notification', 'SMS',
   'Text message delivery.', FALSE, FALSE, 50),
  ('a1000000-0000-4000-8000-000000000006', 'webhook', 'notification', 'Custom webhook',
   'HTTP endpoint delivery.', FALSE, FALSE, 60),
  ('a1000000-0000-4000-8000-000000000007', 'push', 'notification', 'Push',
   'Mobile or browser push.', FALSE, FALSE, 70),
  ('a1000000-0000-4000-8000-000000000008', 'sap', 'sap', 'SAP',
   'SAP OData / RFC integration endpoint.', FALSE, FALSE, 80),
  ('a1000000-0000-4000-8000-000000000009', 'oracle_fusion', 'oracle_fusion', 'Oracle Fusion',
   'Oracle Fusion REST integration.', FALSE, FALSE, 90),
  ('a1000000-0000-4000-8000-00000000000a', 'intra', 'intra', 'Intra',
   'Internal integration platform.', FALSE, FALSE, 100),
  ('a1000000-0000-4000-8000-00000000000b', 'docuseal', 'esign', 'DocuSeal',
   'DocuSeal e-signature (template submissions, CLM magic links).', TRUE, TRUE, 110),
  ('a1000000-0000-4000-8000-00000000000c', 'docusign', 'esign', 'DocuSign',
   'DocuSign e-signature (PDF from CLM, CLM magic links).', TRUE, TRUE, 120)
ON CONFLICT (code) DO UPDATE SET
  category = EXCLUDED.category,
  label = EXCLUDED.label,
  description = EXCLUDED.description,
  "hasDefaultConfig" = EXCLUDED."hasDefaultConfig",
  "isIntegrated" = EXCLUDED."isIntegrated",
  "sortOrder" = EXCLUDED."sortOrder",
  "updatedAt" = NOW();

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM "adminAccess".features WHERE code = 'connector_management') THEN
        RETURN;
    END IF;

    INSERT INTO "adminAccess".features (name, code, description, "order", "isActive")
    VALUES ('Connector Management', 'connector_management', 'Platform connector catalog and tenant sync', 70, TRUE);

    INSERT INTO "adminAccess".modules ("featureId", name, code, description, "order", "pageUrl", "logoUrl", "isActive")
    SELECT f.id, 'Connectors', 'connectors', 'Connector types and tenant configuration', 10, '/connectors', 'PuzzlePieceIcon', TRUE
    FROM "adminAccess".features f
    WHERE f.code = 'connector_management';

    INSERT INTO "adminAccess".components ("moduleId", name, code, description, "order", "isActive")
    SELECT m.id, 'Manage Connectors', 'manage_connectors', 'Manage connector catalog and tenant sync', 10, TRUE
    FROM "adminAccess".modules m
    WHERE m.code = 'connectors';

    INSERT INTO "adminAccess"."rolePermissions" ("roleId", "moduleId", "componentId", "isActive")
    SELECT r.id, c."moduleId", c.id, TRUE
    FROM "adminAccess".roles r
    JOIN "adminAccess".components c ON c.code = 'manage_connectors'
    WHERE r.code = 'super_admin';
END $$;
