-- ==========================================================
-- V23: Deactivate features/modules/components,
--      clear roles, keep only General department,
--      delete all users, seed New User Welcome Email template
-- ==========================================================

-- ----------------------------------------------------------
-- 1) Deactivate features, modules, components (where active)
-- ----------------------------------------------------------

UPDATE "userAccess".components
SET
    "isActive" = FALSE,
    "updatedAt" = NOW()
WHERE "isActive" = TRUE;

UPDATE "userAccess".modules
SET
    "isActive" = FALSE,
    "updatedAt" = NOW()
WHERE "isActive" = TRUE;

UPDATE "userAccess".features
SET
    "isActive" = FALSE,
    "updatedAt" = NOW()
WHERE "isActive" = TRUE;

-- ----------------------------------------------------------
-- 2) Clear roles (clear dependents first — FK-safe)
-- ----------------------------------------------------------
-- Use DELETE (not TRUNCATE): Postgres refuses TRUNCATE when other
-- tables hold FK references to the target, even if those tables are empty.

DELETE FROM "userAccess"."rolePermissions";

DELETE FROM "userAccess"."userMappings";

-- Null nullable FKs that reference roles
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT
            n.nspname AS schema_name,
            c.relname AS table_name,
            a.attname AS column_name
        FROM pg_constraint con
        JOIN pg_class c
            ON c.oid = con.conrelid
        JOIN pg_namespace n
            ON n.oid = c.relnamespace
        JOIN pg_class ref
            ON ref.oid = con.confrelid
        JOIN pg_namespace rn
            ON rn.oid = ref.relnamespace
        JOIN LATERAL unnest(con.conkey) WITH ORDINALITY AS ck(attnum, ord)
            ON TRUE
        JOIN pg_attribute a
            ON a.attrelid = c.oid
           AND a.attnum = ck.attnum
        WHERE con.contype = 'f'
          AND rn.nspname = 'userAccess'
          AND ref.relname = 'roles'
          AND NOT a.attnotnull
          AND NOT (n.nspname = 'userAccess' AND c.relname IN ('rolePermissions', 'userMappings'))
    LOOP
        EXECUTE format(
            'UPDATE %I.%I SET %I = NULL WHERE %I IS NOT NULL',
            r.schema_name,
            r.table_name,
            r.column_name,
            r.column_name
        );
    END LOOP;
END
$$;

DELETE FROM "userAccess".roles;

-- ----------------------------------------------------------
-- 3) Keep only General department; reassign FKs then delete others
-- ----------------------------------------------------------

DO $$
DECLARE
    v_general_id UUID;
    r RECORD;
BEGIN
    SELECT id
    INTO v_general_id
    FROM "userAccess".departments
    WHERE code = 'general'
    LIMIT 1;

    IF v_general_id IS NULL THEN
        INSERT INTO "userAccess".departments (name, code, description, "isActive")
        VALUES ('General', 'general', 'Default Department', TRUE)
        RETURNING id INTO v_general_id;
    END IF;

    -- Point every FK referencing departments at General (except departments itself)
    FOR r IN
        SELECT
            n.nspname AS schema_name,
            c.relname AS table_name,
            a.attname AS column_name
        FROM pg_constraint con
        JOIN pg_class c
            ON c.oid = con.conrelid
        JOIN pg_namespace n
            ON n.oid = c.relnamespace
        JOIN pg_class ref
            ON ref.oid = con.confrelid
        JOIN pg_namespace rn
            ON rn.oid = ref.relnamespace
        JOIN LATERAL unnest(con.conkey) WITH ORDINALITY AS ck(attnum, ord)
            ON TRUE
        JOIN pg_attribute a
            ON a.attrelid = c.oid
           AND a.attnum = ck.attnum
        WHERE con.contype = 'f'
          AND rn.nspname = 'userAccess'
          AND ref.relname = 'departments'
          AND NOT (n.nspname = 'userAccess' AND c.relname = 'departments')
    LOOP
        EXECUTE format(
            'UPDATE %I.%I SET %I = $1 WHERE %I IS DISTINCT FROM $1',
            r.schema_name,
            r.table_name,
            r.column_name,
            r.column_name
        )
        USING v_general_id;
    END LOOP;

    DELETE FROM "userAccess".departments
    WHERE code <> 'general';
END
$$;

-- ----------------------------------------------------------
-- 4) Truncate organisations (do not null linkedUserProfileId)
-- ----------------------------------------------------------

-- Null nullable FKs that reference organisations
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT
            n.nspname AS schema_name,
            c.relname AS table_name,
            a.attname AS column_name,
            a.attnotnull AS is_not_null
        FROM pg_constraint con
        JOIN pg_class c
            ON c.oid = con.conrelid
        JOIN pg_namespace n
            ON n.oid = c.relnamespace
        JOIN pg_class ref
            ON ref.oid = con.confrelid
        JOIN pg_namespace rn
            ON rn.oid = ref.relnamespace
        JOIN LATERAL unnest(con.conkey) WITH ORDINALITY AS ck(attnum, ord)
            ON TRUE
        JOIN pg_attribute a
            ON a.attrelid = c.oid
           AND a.attnum = ck.attnum
        WHERE con.contype = 'f'
          AND rn.nspname = 'master'
          AND ref.relname = 'organisations'
          AND NOT (n.nspname = 'master' AND c.relname = 'organisations')
          AND con.confdeltype IN ('a', 'r')
    LOOP
        IF r.is_not_null THEN
            EXECUTE format(
                'DELETE FROM %I.%I',
                r.schema_name,
                r.table_name
            );
        ELSE
            EXECUTE format(
                'UPDATE %I.%I SET %I = NULL WHERE %I IS NOT NULL',
                r.schema_name,
                r.table_name,
                r.column_name,
                r.column_name
            );
        END IF;
    END LOOP;
END
$$;

-- DELETE avoids TRUNCATE FK restriction (same as roles above)
DELETE FROM "master"."organisations";

-- ----------------------------------------------------------
-- 5) Delete all users (auth + userProfiles)
-- ----------------------------------------------------------

-- Known user-owned rows that block profile delete (NOT NULL + RESTRICT).
-- chatFeedback was dropped in V15 in favor of userFeedback.
DELETE FROM ai."chatMessages";
DELETE FROM ai."chatThreads";
DELETE FROM ai."userFeedback";

-- Forms uploads/awards with NOT NULL user FKs (children before parents)
DELETE FROM forms."proposalClarificationDocuments";
DELETE FROM forms."proposalClarifications";
DELETE FROM forms."proposalDocuments";
DELETE FROM forms."rfpVendorQuestionDocuments";
DELETE FROM forms."rfpDocuments";
DELETE FROM forms."rfpAwards";

-- Master geo rows must be kept; release NOT NULL audit FKs so profiles can be deleted.
ALTER TABLE master.countries
    ALTER COLUMN "createdBy" DROP NOT NULL,
    ALTER COLUMN "updatedBy" DROP NOT NULL;
UPDATE master.countries
SET "createdBy" = NULL,
    "updatedBy" = NULL
WHERE "createdBy" IS NOT NULL
   OR "updatedBy" IS NOT NULL;

ALTER TABLE master.states
    ALTER COLUMN "createdBy" DROP NOT NULL,
    ALTER COLUMN "updatedBy" DROP NOT NULL;
UPDATE master.states
SET "createdBy" = NULL,
    "updatedBy" = NULL
WHERE "createdBy" IS NOT NULL
   OR "updatedBy" IS NOT NULL;

ALTER TABLE master.cities
    ALTER COLUMN "createdBy" DROP NOT NULL,
    ALTER COLUMN "updatedBy" DROP NOT NULL;
UPDATE master.cities
SET "createdBy" = NULL,
    "updatedBy" = NULL
WHERE "createdBy" IS NOT NULL
   OR "updatedBy" IS NOT NULL;

-- For every FK to userProfiles(id):
--   CASCADE  → leave for profile delete
--   nullable → SET NULL
--   NOT NULL + RESTRICT/NO ACTION → DELETE referencing rows
--   Skip master geo tables (handled above — keep reference data)
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT
            n.nspname AS schema_name,
            c.relname AS table_name,
            a.attname AS column_name,
            a.attnotnull AS is_not_null,
            con.confdeltype AS delete_action
        FROM pg_constraint con
        JOIN pg_class c
            ON c.oid = con.conrelid
        JOIN pg_namespace n
            ON n.oid = c.relnamespace
        JOIN pg_class ref
            ON ref.oid = con.confrelid
        JOIN pg_namespace rn
            ON rn.oid = ref.relnamespace
        JOIN LATERAL unnest(con.conkey) WITH ORDINALITY AS ck(attnum, ord)
            ON TRUE
        JOIN pg_attribute a
            ON a.attrelid = c.oid
           AND a.attnum = ck.attnum
        JOIN LATERAL unnest(con.confkey) WITH ORDINALITY AS fk(attnum, ord)
            ON fk.ord = ck.ord
        JOIN pg_attribute ra
            ON ra.attrelid = ref.oid
           AND ra.attnum = fk.attnum
        WHERE con.contype = 'f'
          AND rn.nspname = 'userAccess'
          AND ref.relname = 'userProfiles'
          AND ra.attname = 'id'
          AND NOT (n.nspname = 'userAccess' AND c.relname = 'userProfiles')
          AND NOT (
              n.nspname = 'master'
              AND c.relname IN ('countries', 'states', 'cities')
          )
          AND con.confdeltype IN ('a', 'r') -- NO ACTION / RESTRICT
    LOOP
        IF r.is_not_null THEN
            EXECUTE format(
                'DELETE FROM %I.%I',
                r.schema_name,
                r.table_name
            );
        ELSE
            EXECUTE format(
                'UPDATE %I.%I SET %I = NULL WHERE %I IS NOT NULL',
                r.schema_name,
                r.table_name,
                r.column_name,
                r.column_name
            );
        END IF;
    END LOOP;
END
$$;

-- Clear self-references on profiles
UPDATE "userAccess"."userProfiles"
SET
    "primaryManagerId" = NULL,
    "secondaryManagerId" = NULL,
    "createdBy" = NULL,
    "updatedBy" = NULL;

DELETE FROM auth.session;
DELETE FROM auth.account;
DELETE FROM auth."user";
DELETE FROM "userAccess"."userProfiles";

-- ----------------------------------------------------------
-- 6) New User Welcome Email notification template
-- ----------------------------------------------------------

INSERT INTO notifications."notificationTemplates"
(
    name,
    "templateTypeId",
    "triggerType",
    subject,
    message,
    "isDefault",
    "isActive"
)
SELECT
    'New User Welcome Email',
    t.id,
    'automatic',
    'CLM — Your account is ready, {{user_name}}',
    $html$<div><ul><li>Hello {{user_name}}</li></ul></div><div><br></div><div>Your account has been created in the Contract Lifecycle Management (CLM) system.</div><div><br></div><div><span style="background-color: initial;"><b>&nbsp;Account Details:&nbsp;</b></span></div><div>&nbsp;</div><div>Name: {{user_name}}</div><div>Login Email: {{email}}</div><div>Sign In Link: {{login_link}}</div><div><br></div><div>You can use this account to access CLM based on the roles and permissions assigned to you by your administrator.</div><div>&nbsp;</div><div>If you have any questions or believe this account was created in error, please contact your system administrator.</div><div>&nbsp;</div><div>Regards,</div><div>CLM</div><div><br></div>$html$,
    NOT EXISTS (
        SELECT 1
        FROM notifications."notificationTemplates" nt0
        WHERE nt0."templateTypeId" = t.id
          AND nt0."isDefault" = TRUE
    ),
    TRUE
FROM notifications."notificationTemplateTypes" t
WHERE t.code = 'welcome'
  AND NOT EXISTS (
      SELECT 1
      FROM notifications."notificationTemplates" nt
      WHERE nt."templateTypeId" = t.id
        AND nt.name = 'New User Welcome Email'
  );
