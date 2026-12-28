-- V28__connectors_types_fk.sql
-- Drop unused connectors schema; add public.connectorTypes; FK Connector.connectorTypeId.

DROP SCHEMA IF EXISTS connectors CASCADE;

CREATE TABLE IF NOT EXISTS public."connectorTypes" (
    id                   UUID PRIMARY KEY DEFAULT uuidv7(),
    code                 VARCHAR(100) NOT NULL,
    category             VARCHAR(100) NOT NULL,
    label                VARCHAR(200) NOT NULL,
    description          TEXT,
    "hasDefaultConfig"   BOOLEAN NOT NULL DEFAULT FALSE,
    "isActive"           BOOLEAN NOT NULL DEFAULT FALSE,
    "sortOrder"          INTEGER NOT NULL DEFAULT 0,
    "createdAt"          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt"          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_public_connector_types_code UNIQUE (code)
);

CREATE INDEX IF NOT EXISTS idx_public_connector_types_category
  ON public."connectorTypes" (category);
CREATE INDEX IF NOT EXISTS idx_public_connector_types_active
  ON public."connectorTypes" ("isActive");

-- Stable IDs match admin connectors."connectorTypes" seed (V6).
INSERT INTO public."connectorTypes"
  (id, code, category, label, description, "hasDefaultConfig", "isActive", "sortOrder")
VALUES
  ('a1000000-0000-4000-8000-000000000001', 'email', 'notification', 'Email',
   'Send via AWS SES or SMTP.', FALSE, FALSE, 10),
  ('a1000000-0000-4000-8000-000000000002', 'teams', 'notification', 'Microsoft Teams',
   'Teams incoming webhook.', FALSE, FALSE, 20),
  ('a1000000-0000-4000-8000-000000000003', 'slack', 'notification', 'Slack',
   'Slack incoming webhook.', FALSE, FALSE, 30),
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
   'DocuSeal e-signature (template submissions, CLM magic links).', TRUE, FALSE, 110),
  ('a1000000-0000-4000-8000-00000000000c', 'docusign', 'esign', 'DocuSign',
   'DocuSign e-signature (PDF from CLM, CLM magic links).', TRUE, FALSE, 120)
ON CONFLICT (code) DO UPDATE SET
  category = EXCLUDED.category,
  label = EXCLUDED.label,
  description = EXCLUDED.description,
  "hasDefaultConfig" = EXCLUDED."hasDefaultConfig",
  "sortOrder" = EXCLUDED."sortOrder",
  "updatedAt" = NOW();

-- Migrate public."Connector" from string connectorType → connectorTypeId FK.
ALTER TABLE public."Connector"
  ADD COLUMN IF NOT EXISTS "connectorTypeId" UUID;

UPDATE public."Connector" AS c
SET "connectorTypeId" = t.id
FROM public."connectorTypes" AS t
WHERE c."connectorType" = t.code
  AND c."connectorTypeId" IS NULL;

-- Drop rows that cannot be mapped (orphan codes).
DELETE FROM public."Connector"
WHERE "connectorTypeId" IS NULL;

ALTER TABLE public."Connector"
  ALTER COLUMN "connectorTypeId" SET NOT NULL;

ALTER TABLE public."Connector"
  DROP CONSTRAINT IF EXISTS "Connector_connectorTypeId_fkey";

ALTER TABLE public."Connector"
  ADD CONSTRAINT "Connector_connectorTypeId_fkey"
  FOREIGN KEY ("connectorTypeId")
  REFERENCES public."connectorTypes" (id)
  ON UPDATE CASCADE
  ON DELETE RESTRICT;

DROP INDEX IF EXISTS public."Connector_default_per_type_uidx";
DROP INDEX IF EXISTS public."Connector_connectorType_idx";

ALTER TABLE public."Connector"
  DROP COLUMN IF EXISTS "connectorType";

CREATE UNIQUE INDEX IF NOT EXISTS "Connector_default_per_type_uidx"
  ON public."Connector" ("connectorTypeId")
  WHERE "isDefault" = TRUE AND "isActive" = TRUE;

CREATE INDEX IF NOT EXISTS "Connector_connectorTypeId_idx"
  ON public."Connector" ("connectorTypeId");
