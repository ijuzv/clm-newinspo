-- Tenant UI brand colors on admin.platformSettings.
-- Defaults match the current ContractOS indigo palette so existing tenants stay unchanged.

ALTER TABLE admin."platformSettings"
    ADD COLUMN IF NOT EXISTS "primaryColor" VARCHAR(7) NOT NULL DEFAULT '#4f46e5';

ALTER TABLE admin."platformSettings"
    ADD COLUMN IF NOT EXISTS "secondaryColor" VARCHAR(7) NOT NULL DEFAULT '#3200b4';
