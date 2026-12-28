-- V7__align_ask_ai_module_code.sql
-- Ask AI is a normal peer module (code ask_ai), not an add_on_* catalog/component code.
-- Tenant module rows keep the same module id; only the catalog code changes.
-- Client DB cleanup is libs/client-database/flyway/sql/V40__align_ask_ai_module_code.sql
-- (same change, separate Flyway project).

-- If a stray ask_ai row already exists, point tenant entitlements at it, then drop the old code.
DO $$
DECLARE
  old_id uuid;
  new_id uuid;
BEGIN
  SELECT id INTO old_id FROM master.modules WHERE code = 'add_on_ask_ai' LIMIT 1;
  SELECT id INTO new_id FROM master.modules WHERE code = 'ask_ai' LIMIT 1;

  IF old_id IS NULL THEN
    RETURN;
  END IF;

  IF new_id IS NOT NULL AND new_id IS DISTINCT FROM old_id THEN
    -- Move entitlements onto the existing ask_ai row.
    INSERT INTO clients."tenantModules" (
      id, "tenantId", "moduleId", "isEnabled", "enabledAt", "createdAt", "updatedAt"
    )
    SELECT
      uuidv7(),
      tm."tenantId",
      new_id,
      tm."isEnabled",
      tm."enabledAt",
      NOW(),
      NOW()
    FROM clients."tenantModules" tm
    WHERE tm."moduleId" = old_id
      AND NOT EXISTS (
        SELECT 1
        FROM clients."tenantModules" x
        WHERE x."tenantId" = tm."tenantId"
          AND x."moduleId" = new_id
      );

    DELETE FROM clients."tenantModules" WHERE "moduleId" = old_id;
    DELETE FROM master.modules WHERE id = old_id;
  ELSE
    UPDATE master.modules
    SET
      code = 'ask_ai',
      "isAddon" = FALSE,
      "parentModuleId" = NULL,
      name = 'Ask AI',
      description = 'Ask AI',
      "updatedAt" = NOW()
    WHERE id = old_id;
  END IF;
END $$;

-- Force a client entitlements re-sync so Ask AI is pushed as a module, not an addon.
UPDATE clients.tenants
SET
  "entitlementsPendingSync" = true,
  "updatedAt" = NOW()
WHERE "isActive" = true;
