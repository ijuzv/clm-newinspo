-- V9__audit_approval_history.sql-- Theme: Audit, history, pending-everyone, views-- Original Flyway range: V50 through V57 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V50__audit_schema_changes.sql  (Flyway V50)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: Create Function admin.truncate_clm_data
-- Purpose  : Truncate all CLM transactional and configuration tables
-- ============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS admin;

DROP FUNCTION IF EXISTS admin.truncate_clm_data();

CREATE OR REPLACE FUNCTION admin.truncate_clm_data()
RETURNS TEXT
LANGUAGE plpgsql
AS
$$
BEGIN

    TRUNCATE TABLE workflow."submissionQuestionnairesHistory";
    TRUNCATE TABLE workflow."submissionApprovalsHistory";
    TRUNCATE TABLE workflow."submissionSubsetQuestionnaires";
    TRUNCATE TABLE workflow."submissionApprovalsSubset" CASCADE;
    TRUNCATE TABLE workflow."submissionQuestionnaires";
    TRUNCATE TABLE workflow."submissionApprovals" CASCADE;
    TRUNCATE TABLE workflow."workflowBusinessConditions";
    TRUNCATE TABLE workflow."workflowLevelOptions";
    TRUNCATE TABLE workflow."workflowLevels" CASCADE;
    TRUNCATE TABLE workflow."workflowSetups" CASCADE;

    TRUNCATE TABLE forms."formSubmissionResponsesHistory";
    TRUNCATE TABLE forms."formSubmissionsHistory";
    TRUNCATE TABLE forms."formSubmissionResponses";
    TRUNCATE TABLE forms."formSubmissions" CASCADE;
    TRUNCATE TABLE forms."fieldSetValueRuleConditions";
    TRUNCATE TABLE forms."fieldDependencies";
    TRUNCATE TABLE forms."fieldSetValueRules" CASCADE;
    TRUNCATE TABLE forms."formFieldInputOptions" CASCADE;
    TRUNCATE TABLE forms."formFields" CASCADE;
    TRUNCATE TABLE forms."formTemplates" CASCADE;

    RETURN 'CLM data truncated successfully.';

EXCEPTION
    WHEN OTHERS THEN
        RETURN 'Failed to truncate CLM data. Error: ' || SQLERRM;
END;
$$;

COMMIT;



-- ============================================================================
-- Migration: Create Delegate User Mapping
-- Purpose  : Stores delegate user mappings for workflow approvals.
-- Author   : Prakash
-- ============================================================================

BEGIN;

-- --------------------------------------------------------------------------
-- Create Enum Type
-- --------------------------------------------------------------------------
DO
$$
BEGIN
    IF NOT EXISTS
    (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n
            ON n.oid = t.typnamespace
        WHERE t.typname = 'delegate_type'
          AND n.nspname = 'userAccess'
    ) THEN
        CREATE TYPE "userAccess".delegate_type AS ENUM
        (
            'always',
            'until'
        );
    END IF;
END
$$;

-- --------------------------------------------------------------------------
-- Create Table
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "userAccess"."delegateUserMapping"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "userId" UUID NOT NULL,
    "delegateUserId" UUID NOT NULL,
    "roleId" UUID NOT NULL,

    "delegatesFrom" DATE NOT NULL,
    "delegatesTo" DATE NULL,

    "delegateType" "userAccess".delegate_type NOT NULL DEFAULT 'always',

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "createdBy" UUID,
    "updatedBy" UUID,

    --------------------------------------------------------------------------
    -- Foreign Keys
    --------------------------------------------------------------------------

    CONSTRAINT fk_delegate_mapping_user
        FOREIGN KEY ("userId")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

    CONSTRAINT fk_delegate_mapping_delegate_user
        FOREIGN KEY ("delegateUserId")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

    CONSTRAINT fk_delegate_mapping_role
        FOREIGN KEY ("roleId")
        REFERENCES "userAccess".roles(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_delegate_mapping_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_delegate_mapping_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    --------------------------------------------------------------------------
    -- Check Constraints
    --------------------------------------------------------------------------

    CONSTRAINT chk_delegate_not_self
        CHECK ("userId" <> "delegateUserId"),

    CONSTRAINT chk_delegate_dates
        CHECK
        (
            "delegateType" = 'always'

            OR

            (
                "delegateType" = 'until'
                AND
                (
                    "delegatesTo" IS NULL
                    OR "delegatesFrom" <= "delegatesTo"
                )
            )
        )
);

-- --------------------------------------------------------------------------
-- Indexes
-- --------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_delegate_mapping_user
ON "userAccess"."delegateUserMapping" ("userId");

CREATE INDEX IF NOT EXISTS idx_delegate_mapping_delegate_user
ON "userAccess"."delegateUserMapping" ("delegateUserId");

CREATE INDEX IF NOT EXISTS idx_delegate_mapping_role
ON "userAccess"."delegateUserMapping" ("roleId");

CREATE INDEX IF NOT EXISTS idx_delegate_mapping_active
ON "userAccess"."delegateUserMapping" ("isActive");

CREATE INDEX IF NOT EXISTS idx_delegate_mapping_delegate_type
ON "userAccess"."delegateUserMapping" ("delegateType");

CREATE INDEX IF NOT EXISTS idx_delegate_mapping_from_to
ON "userAccess"."delegateUserMapping"
(
    "delegatesFrom",
    "delegatesTo"
);

COMMIT;


-- ============================================================================
-- Migration : Create audit.audit_log table
-- Purpose   : Stores generic audit history for UPDATE and DELETE operations
-- Author    : <Your Name>
-- ============================================================================

-- Create audit schema
CREATE SCHEMA IF NOT EXISTS audit;

-- Create audit log table
CREATE TABLE IF NOT EXISTS audit.audit_log
(
    id BIGSERIAL PRIMARY KEY,

    schema_name VARCHAR(100) NOT NULL,
    table_name VARCHAR(100) NOT NULL,

    operation VARCHAR(10) NOT NULL, -- UPDATE / DELETE

    record_id TEXT,

    old_data JSONB,
    new_data JSONB,

    changed_columns TEXT[],

    changed_by UUID,
    changed_by_email VARCHAR(200),

    application_name TEXT,
    client_addr INET,

    transaction_id BIGINT,
    session_user_name TEXT,

    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Indexes
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_audit_log_schema_table
ON audit.audit_log(schema_name, table_name);

CREATE INDEX IF NOT EXISTS idx_audit_log_record
ON audit.audit_log(table_name, record_id);

CREATE INDEX IF NOT EXISTS idx_audit_log_changed_at
ON audit.audit_log(changed_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_operation
ON audit.audit_log(operation);

CREATE INDEX IF NOT EXISTS idx_audit_log_transaction
ON audit.audit_log(transaction_id);


-- ============================================================================
-- Migration: Add Changed Value Columns to audit.audit_log
-- Purpose  : Store old/new values only for changed columns
-- ============================================================================

BEGIN;

ALTER TABLE audit.audit_log
ADD COLUMN IF NOT EXISTS old_changed_data JSONB;

ALTER TABLE audit.audit_log
ADD COLUMN IF NOT EXISTS new_changed_data JSONB;

COMMIT;

-- ============================================================================
-- Migration: Update audit.fn_audit_trigger
-- Purpose  : Capture UPDATE and DELETE operations with changed column values.
--             Stores:
--               - Full OLD row
--               - Full NEW row
--               - Changed columns
--               - Old values of changed columns
--               - New values of changed columns
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION audit.fn_audit_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
AS
$$
DECLARE
    v_changed_columns TEXT[];
    v_old_changed JSONB := '{}'::JSONB;
    v_new_changed JSONB := '{}'::JSONB;
    v_column TEXT;
BEGIN

    --------------------------------------------------------------------------
    -- DELETE Audit
    --------------------------------------------------------------------------
    IF TG_OP = 'DELETE' THEN

        INSERT INTO audit.audit_log
        (
            schema_name,
            table_name,
            operation,
            record_id,
            old_data,
            transaction_id,
            session_user_name,
            application_name,
            client_addr,
            changed_at
        )
        VALUES
        (
            TG_TABLE_SCHEMA,
            TG_TABLE_NAME,
            TG_OP,
            OLD.id::TEXT,
            TO_JSONB(OLD),
            txid_current(),
            session_user,
            current_setting('application_name', TRUE),
            inet_client_addr(),
            NOW()
        );

        RETURN OLD;

    END IF;

    --------------------------------------------------------------------------
    -- UPDATE Audit
    --------------------------------------------------------------------------
    IF TG_OP = 'UPDATE' THEN

        SELECT ARRAY_AGG(pre.key)
        INTO v_changed_columns
        FROM jsonb_each(TO_JSONB(OLD)) pre
        FULL JOIN jsonb_each(TO_JSONB(NEW)) cur
               ON pre.key = cur.key
        WHERE pre.value IS DISTINCT FROM cur.value;

        IF v_changed_columns IS NOT NULL THEN

            FOREACH v_column IN ARRAY v_changed_columns
            LOOP

                v_old_changed :=
                    v_old_changed ||
                    jsonb_build_object(
                        v_column,
                        TO_JSONB(OLD) -> v_column
                    );

                v_new_changed :=
                    v_new_changed ||
                    jsonb_build_object(
                        v_column,
                        TO_JSONB(NEW) -> v_column
                    );

            END LOOP;

        END IF;

        INSERT INTO audit.audit_log
        (
            schema_name,
            table_name,
            operation,
            record_id,
            old_data,
            new_data,
            changed_columns,
            old_changed_data,
            new_changed_data,
            transaction_id,
            session_user_name,
            application_name,
            client_addr,
            changed_at
        )
        VALUES
        (
            TG_TABLE_SCHEMA,
            TG_TABLE_NAME,
            TG_OP,
            NEW.id::TEXT,
            TO_JSONB(OLD),
            TO_JSONB(NEW),
            v_changed_columns,
            v_old_changed,
            v_new_changed,
            txid_current(),
            session_user,
            current_setting('application_name', TRUE),
            inet_client_addr(),
            NOW()
        );

        RETURN NEW;

    END IF;

    RETURN NULL;

END;
$$;

COMMIT;


-- ============================================================================
-- Migration : Add Audit Triggers to Application Tables
-- Purpose   : Creates audit triggers for all application tables
-- Author    : <Your Name>
-- ============================================================================

DO
$$
DECLARE
    r RECORD;
BEGIN

    FOR r IN
    (
        SELECT
            schemaname,
            tablename
        FROM pg_tables
        WHERE schemaname IN
        (
            'forms',
            'workflow',
            'master',
            'userAccess',
            'notifications'
        )
        ORDER BY schemaname, tablename
    )
    LOOP

        -- Drop existing trigger if present
        EXECUTE format(
            'DROP TRIGGER IF EXISTS %I ON %I.%I;',
            'trg_' || r.tablename || '_audit',
            r.schemaname,
            r.tablename
        );

        -- Create audit trigger
        EXECUTE format(
            'CREATE TRIGGER %I
             AFTER UPDATE OR DELETE
             ON %I.%I
             FOR EACH ROW
             EXECUTE FUNCTION audit.fn_audit_trigger();',
            'trg_' || r.tablename || '_audit',
            r.schemaname,
            r.tablename
        );

    END LOOP;

END;
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V51__drop_alter_delegateuser.sql  (Flyway V51)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: Delegate mapping schema + form option labels
-- Purpose  : Drop userProfiles.delegate* ; point delegateUserMapping at
--            userMappings via userMappingId (replaces roleId); add isDelegateUser;
--            add formFieldInputOptions.optionLabel; drop unused option code.
-- ============================================================================

BEGIN;

-- --------------------------------------------------------------------------
-- userProfiles: drop legacy one-to-one delegate columns
-- --------------------------------------------------------------------------
DROP INDEX IF EXISTS "userAccess".idx_user_profiles_delegate_user;

ALTER TABLE "userAccess"."userProfiles"
    DROP CONSTRAINT IF EXISTS fk_user_profiles_delegate_user;

ALTER TABLE "userAccess"."userProfiles"
    DROP CONSTRAINT IF EXISTS chk_user_profiles_delegate_user_type;

ALTER TABLE "userAccess"."userProfiles"
    DROP COLUMN IF EXISTS "delegateUserId",
    DROP COLUMN IF EXISTS "delegateUserType",
    DROP COLUMN IF EXISTS "delegateFrom",
    DROP COLUMN IF EXISTS "delegateTo";

ALTER TABLE "userAccess"."userProfiles"
    ADD COLUMN IF NOT EXISTS "isDelegateUser" BOOLEAN NOT NULL DEFAULT FALSE;

-- --------------------------------------------------------------------------
-- delegateUserMapping: swap roleId for userMappingId
-- --------------------------------------------------------------------------
ALTER TABLE "userAccess"."delegateUserMapping"
    DROP CONSTRAINT IF EXISTS fk_delegate_mapping_role;

DROP INDEX IF EXISTS "userAccess".idx_delegate_mapping_role;

ALTER TABLE "userAccess"."delegateUserMapping"
    DROP COLUMN IF EXISTS "roleId";

ALTER TABLE "userAccess"."delegateUserMapping"
    ADD COLUMN IF NOT EXISTS "userMappingId" UUID;

DO
$$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_delegate_user_mapping_user_mapping'
    ) THEN
        ALTER TABLE "userAccess"."delegateUserMapping"
            ADD CONSTRAINT fk_delegate_user_mapping_user_mapping
            FOREIGN KEY ("userMappingId")
            REFERENCES "userAccess"."userMappings"(id)
            ON UPDATE CASCADE
            ON DELETE CASCADE;
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_delegate_mapping_user_mapping
ON "userAccess"."delegateUserMapping" ("userMappingId");

-- --------------------------------------------------------------------------
-- formFieldInputOptions: persist optionItems.label; drop unused code
-- --------------------------------------------------------------------------
ALTER TABLE forms."formFieldInputOptions"
    ADD COLUMN IF NOT EXISTS "optionLabel" VARCHAR(255);

ALTER TABLE forms."formFieldInputOptions"
    DROP COLUMN IF EXISTS code;

COMMIT;

--------------------------------------------------------------------------------
-- ORIGINAL: V52__levelorder_submisisonapprovals.sql  (Flyway V52)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: Add levelOrder column to workflow.submissionApprovals
-- Purpose  : Store the workflow level execution order for submission approvals.
-- ============================================================================

BEGIN;

ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "levelOrder" INT;

COMMENT ON COLUMN workflow."submissionApprovals"."levelOrder"
IS 'Stores the workflow level order for the approver.';

COMMIT;

-- ============================================================================
-- Migration: Freeze Workflow Level Order for Historical Contracts
-- Purpose  :
--   1. Replace unique constraint with a partial unique index for active levels.
--   2. Repair negative levelOrder values for inactive workflow levels.
--   3. Add runtime levelOrder to submissionApprovals.
--   4. Backfill and normalize levelOrder as dense values (1..N) per submission.
-- ============================================================================

BEGIN;

-- --------------------------------------------------------------------------
-- 1. Replace unique constraint with partial unique index
-- --------------------------------------------------------------------------

ALTER TABLE workflow."workflowLevels"
DROP CONSTRAINT IF EXISTS uq_workflow_levels_setup_order;

DROP INDEX IF EXISTS workflow.uq_workflow_levels_setup_order;
DROP INDEX IF EXISTS workflow.uq_workflow_levels_setup_order_active;

CREATE UNIQUE INDEX IF NOT EXISTS uq_workflow_levels_setup_order_active
ON workflow."workflowLevels"
(
    "workflowSetupId",
    "levelOrder"
)
WHERE "isActive" = TRUE;

-- --------------------------------------------------------------------------
-- 2. Repair inactive workflow levels with negative levelOrder values
-- --------------------------------------------------------------------------

WITH ranked AS
(
    SELECT
        id,
        ROW_NUMBER() OVER
        (
            PARTITION BY "workflowSetupId"
            ORDER BY "levelOrder" DESC,
                     id
        ) AS new_order
    FROM workflow."workflowLevels"
    WHERE "isActive" = FALSE
      AND "levelOrder" < 0
)
UPDATE workflow."workflowLevels" wl
SET
    "levelOrder" = ranked.new_order,
    "updatedAt" = NOW()
FROM ranked
WHERE wl.id = ranked.id;

-- --------------------------------------------------------------------------
-- 3. Add runtime levelOrder to submissionApprovals
-- --------------------------------------------------------------------------

ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "levelOrder" INTEGER;

COMMENT ON COLUMN workflow."submissionApprovals"."levelOrder"
IS 'Runtime workflow level order frozen at the time of submission creation.';

-- --------------------------------------------------------------------------
-- 4. Backfill levelOrder from workflowLevels
-- --------------------------------------------------------------------------

UPDATE workflow."submissionApprovals" sa
SET "levelOrder" = wl."levelOrder"
FROM workflow."workflowLevels" wl
WHERE sa."workflowLevelId" = wl.id
  AND sa."levelOrder" IS NULL;

-- --------------------------------------------------------------------------
-- 5. Assign levelOrder for orphaned approval records
-- --------------------------------------------------------------------------

WITH orphan_levels AS
(
    SELECT
        id,
        ROW_NUMBER() OVER
        (
            PARTITION BY "submissionId"
            ORDER BY
                "createdAt",
                id
        ) AS runtime_order
    FROM workflow."submissionApprovals"
    WHERE "levelOrder" IS NULL
)
UPDATE workflow."submissionApprovals" sa
SET "levelOrder" = orphan_levels.runtime_order
FROM orphan_levels
WHERE sa.id = orphan_levels.id;

ALTER TABLE workflow."submissionApprovals"
ALTER COLUMN "levelOrder" SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_submission_approvals_submission_level_order
ON workflow."submissionApprovals"
(
    "submissionId",
    "levelOrder"
);

-- --------------------------------------------------------------------------
-- 6. Normalize runtime level order (Dense 1..N per submission)
-- --------------------------------------------------------------------------

WITH ranked AS
(
    SELECT
        id,
        ROW_NUMBER() OVER
        (
            PARTITION BY "submissionId"
            ORDER BY
                "levelOrder",
                "createdAt",
                id
        ) AS runtime_order
    FROM workflow."submissionApprovals"
)
UPDATE workflow."submissionApprovals" sa
SET "levelOrder" = ranked.runtime_order
FROM ranked
WHERE sa.id = ranked.id;

COMMIT;



-- ============================================================================
-- Migration : Update reports.approvedRequestsSubmissionSummaryView
-- Purpose   : Return only the latest approved record for each approver
--             (submissionId + userEmail) from submission approval history.
-- ============================================================================
BEGIN;

CREATE OR REPLACE VIEW reports."approvedRequestsSubmissionSummaryView"
AS
SELECT
    x.*
FROM
(
    SELECT DISTINCT ON
    (
        s."submissionId",
        sh."userEmail"
    )
        s."submissionId",
        s."formTemplateId",
        s."formTemplateTitle",
        s."formTemplateCode",
        s."formTemplateVersion",
        s."formTypeId",
        s."formTypeName",
        s."formTypeCode",
        s."submissionStatus",
        s."vendorId",
        s."vendorName",
        s."vendorCode",
        s."departmentId",
        s."departmentName",
        s."departmentCode",
        s."formSubmittedBy",
        s."formSubmittedByEmail",
        s."formSubmittedAt",
        s."contractStartDate",
        s."contractEndDate",
        s."budgetCurrency",
        s."budgetValue",
        s."fieldCount",
        s."formTemplateFieldCount",
        s."formFields",
        s."roleName",
        sh."approvalStatus",
        sh."roleId",
        sh."userEmail"
    FROM reports."myRequestsSubmissionSummaryView" s
    INNER JOIN workflow."submissionApprovalsHistory" sh
        ON s."submissionId" = sh."submissionId"
    WHERE sh."approvalStatus" = 'approved'
    ORDER BY
        s."submissionId",
        sh."userEmail",
        sh."historyAt" DESC,
        sh.id DESC
) x;

COMMIT;

--------------------------------------------------------------------------------
-- ORIGINAL: V53__pendingapproval_everyone_update.sql  (Flyway V53)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: Fix pending approval visibility for role-based approvals
-- Purpose  : Exclude already approved users from Role Only pending approvals
--            by adding a NOT EXISTS check against
--            workflow."submissionApprovalsSubset".
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_pending_approval_submissions_by_email(
    VARCHAR,
    UUID,
    INT,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INT,
    INT
);

CREATE OR REPLACE FUNCTION reports.get_pending_approval_submissions_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value NUMERIC DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."pendingSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports."pendingSubmissionSummaryView" s
WHERE
(
    EXISTS
    (
        SELECT 1
        FROM "userAccess"."userMappings" um
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        INNER JOIN "userAccess".roles r
            ON r.id = um."roleId"
        WHERE lower(up.email) = lower(p_email)
          AND lower(r.name) = 'admin'
          AND um."isActive" = TRUE
    )

    OR

    s."submissionId" IN
    (
        -----------------------------------------------------------------------
        -- Direct Approver
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND lower(up.email) = lower(p_email)

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND lower(up.email) = lower(p_email)

        UNION

        -----------------------------------------------------------------------
        -- Reporting Manager
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" req
            ON req.id = sa."createdBy"
        LEFT JOIN "userAccess"."userProfiles" pm
            ON pm.id = req."primaryManagerId"
        LEFT JOIN "userAccess"."userProfiles" sm
            ON sm.id = req."secondaryManagerId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = TRUE
          AND (
                lower(pm.email) = lower(p_email)
             OR lower(sm.email) = lower(p_email)
          )

        UNION

        -----------------------------------------------------------------------
        -- Role Only
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = FALSE
          AND sa."departmentId" IS NULL
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" = 'approved'
          )

        UNION
        
        --------------------------------------------------------------------
        -- Department + Role Approval
        --------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" = 'approved'
          )
    )
)

AND
(
    (
        p_form_template_id IS NOT NULL
        AND s."formTemplateId" = p_form_template_id
        AND
        (
            p_form_template_version IS NULL
            OR s."formTemplateVersion" = p_form_template_version
        )
    )
    OR p_form_template_id IS NULL
)

AND
(
    p_contract_start_date IS NULL
    OR
    (
        p_contract_end_date IS NULL
        AND s."contractStartDate" = p_contract_start_date
    )
    OR
    (
        p_contract_end_date IS NOT NULL
        AND s."contractStartDate" >= p_contract_start_date
        AND s."contractEndDate" <= p_contract_end_date
    )
)

AND
(
    p_budget_currency IS NULL
    OR lower(trim(s."budgetCurrency")) = lower(trim(p_budget_currency))
)

AND
(
    p_budget_value IS NULL
    OR s."budgetValue" = p_budget_value
)

AND
(
    p_organisation_name IS NULL
    OR trim(p_organisation_name) = ''
    OR s."vendorName" ILIKE '%' || trim(p_organisation_name) || '%'
)

AND
(
    p_department_name IS NULL
    OR trim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || trim(p_department_name) || '%'
    OR lower(trim(s."departmentCode")) = lower(trim(p_department_name))
)

ORDER BY
    s."formSubmittedAt" DESC,
    s."submissionId"

LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;

-- ============================================================================
-- Seed Delegate User Notification Template Types
-- ============================================================================

INSERT INTO notifications."notificationTemplateTypes"
(
    name,
    code,
    description
)
VALUES
(
    'Delegate User Enabled',
    'delegate_user_enabled',
    'Sent when a delegate user is enabled for a user.'
),
(
    'Delegate User Disabled',
    'delegate_user_disabled',
    'Sent when a delegate user is disabled for a user.'
)
ON CONFLICT (code) DO NOTHING;

--------------------------------------------------------------------------------
-- ORIGINAL: V54__submission_approval_history.sql  (Flyway V54)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: workflow.get_submission_approval_history
-- Purpose  : Deduped approval/subset activity timeline with eSign-aware status
--            mapping and timestamps. Splits approval vs subset and eSign vs
--            non-eSign branches, then rank/LAG deduplication.
-- ============================================================================

DROP FUNCTION IF EXISTS workflow.get_submission_approval_history(UUID);

CREATE OR REPLACE FUNCTION workflow.get_submission_approval_history(
    p_submission_id UUID
)
RETURNS TABLE
(
    "sourceId"   UUID,
    status       VARCHAR,
    "userName"   VARCHAR,
    "userEmail"  VARCHAR,
    "updatedAt"  TIMESTAMPTZ,
    "Department" VARCHAR,
    "Role"       VARCHAR,
    "Vendor"     VARCHAR,
    comments     TEXT
)
LANGUAGE sql
STABLE
AS
$$

WITH history AS
(
    SELECT
        "sourceId",
        "sourceType",
        status,
        "userName",
        "userEmail",
        "updatedAt",
        "Department",
        "Role",
        "Vendor",
        comments,
        "workflowLevelId"
    FROM
    (
        SELECT DISTINCT
            x."sourceId",
            x."sourceType",
            x.status,
            x."userName",
            x."userEmail",
            x."updatedAt",
            x."Department",
            x."Role",
            x."Vendor",
            x.comments,
            x."esignInitiatedAt",
            x."esignCompletedAt",
            x."witnessSignInitiatedAt",
            x."witnessSignCompletedAt",
            x."witnessName",
            x."witnessEmail",
            RANK() OVER
            (
                PARTITION BY
                    x."sourceId",
                    x."sourceType",
                    x.status,
                    x."updatedAt"
                ORDER BY
                    x."updatedAt" DESC,
                    x."workflowLevelId",
                    x."userEmail"
            ) AS "rankOrder",
            x."workflowLevelId"
        FROM
        (
            ----------------------------------------------------------------------
            -- Approval (anyone) — non-eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'rejected' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'referback' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                a."userName",
                a."userEmail",
                a."actionAt" AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                o."organisationName" AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId"
            FROM workflow."submissionApprovalsHistory" a
            INNER JOIN workflow."submissionApprovals" b
                ON a."sourceId" = b.id
               AND a."sourceType" = 'approval'
            LEFT JOIN forms."formSubmissions" fs
                ON fs.id = a."submissionId"
            LEFT JOIN master.organisations o
                ON o.id = fs."vendorId"
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            WHERE a."sourceType" = 'approval'
              AND a."groupApprovalResolution" = 'anyone'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."submissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NULL
              AND a."actionAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Approval (anyone) — eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                a."userName",
                a."userEmail",
                CASE
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN a."witnessSignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN a."witnessSignInitiatedAt"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN a."esignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN a."esignInitiatedAt"
                    ELSE a."actionAt"
                END AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                o."organisationName" AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId"
            FROM workflow."submissionApprovalsHistory" a
            INNER JOIN workflow."submissionApprovals" b
                ON a."sourceId" = b.id
               AND a."sourceType" = 'approval'
            LEFT JOIN forms."formSubmissions" fs
                ON fs.id = a."submissionId"
            LEFT JOIN master.organisations o
                ON o.id = fs."vendorId"
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            WHERE a."sourceType" = 'approval'
              AND a."groupApprovalResolution" = 'anyone'
              AND a."approvalStatus" IN ('esign-initiated', 'approved')
              AND a."submissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Subset — non-eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'rejected' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'referback' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                a."userName",
                a."userEmail",
                a."actionAt" AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                o."organisationName" AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId"
            FROM workflow."submissionApprovalsHistory" a
            INNER JOIN workflow."submissionApprovalsSubset" b
                ON a."sourceId" = b.id
               AND a."sourceType" = 'subset'
            LEFT JOIN forms."formSubmissions" fs
                ON fs.id = a."submissionId"
            LEFT JOIN master.organisations o
                ON o.id = fs."vendorId"
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            WHERE a."sourceType" = 'subset'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."submissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NULL
              AND a."actionAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Subset — eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'rejected' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'referback' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                a."userName",
                a."userEmail",
                CASE
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN a."witnessSignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN a."witnessSignInitiatedAt"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN a."esignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN a."esignInitiatedAt"
                    ELSE a."actionAt"
                END AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                o."organisationName" AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId"
            FROM workflow."submissionApprovalsHistory" a
            INNER JOIN workflow."submissionApprovalsSubset" b
                ON a."sourceId" = b.id
               AND a."sourceType" = 'subset'
            LEFT JOIN forms."formSubmissions" fs
                ON fs.id = a."submissionId"
            LEFT JOIN master.organisations o
                ON o.id = fs."vendorId"
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            WHERE a."sourceType" = 'subset'
              AND a."approvalStatus" IN ('esign-initiated', 'approved')
              AND a."submissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NOT NULL
        ) x
        ORDER BY
            x."updatedAt",
            x."sourceId"
    ) ranked
    WHERE ranked."rankOrder" = 1
),
deduped AS
(
    SELECT
        h."sourceId",
        h."sourceType",
        h.status,
        h."userName",
        h."userEmail",
        h."updatedAt",
        h."Department",
        h."Role",
        h."Vendor",
        h.comments,
        h."workflowLevelId",
        LAG(h.status) OVER wnd AS prev_status,
        LAG(h."userEmail") OVER wnd AS prev_user_email,
        LAG(h."workflowLevelId") OVER wnd AS prev_workflow_level,
        LAG(h."sourceType") OVER wnd AS prev_source_type
    FROM history h
    WINDOW wnd AS
    (
        ORDER BY
            h."updatedAt",
            h."workflowLevelId",
            h."sourceType",
            h."sourceId"
    )
)
SELECT
    d."sourceId",
    d.status,
    d."userName",
    d."userEmail",
    d."updatedAt",
    d."Department",
    d."Role",
    d."Vendor",
    d.comments
FROM deduped d
WHERE NOT
(
    d.status = d.prev_status
    AND d."sourceType" = d.prev_source_type
    AND d."workflowLevelId" IS NOT DISTINCT FROM d.prev_workflow_level
    AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
)
ORDER BY
    d."updatedAt",
    d."sourceId";

$$;


-- ============================================================================
-- Migration: Update forms.get_submission_activity_history
-- Purpose  : Use workflow.get_submission_approval_history for approval timeline.
-- ============================================================================

DROP FUNCTION IF EXISTS forms.get_submission_activity_history(UUID);

CREATE OR REPLACE FUNCTION forms.get_submission_activity_history(
    p_submission_id UUID
)
RETURNS TABLE
(
    submissionid UUID,
    status VARCHAR,
    "userName" VARCHAR,
    "userEmail" VARCHAR,
    activity_on TIMESTAMPTZ,
    "Department" VARCHAR,
    "Role" VARCHAR,
    "Vendor" VARCHAR,
    "SortOrder" INTEGER
)
LANGUAGE sql
STABLE
AS
$$

    -- Submission History
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        "Vendor",
        1 AS "SortOrder"
    FROM forms.get_submission_audit_history(p_submission_id)
    WHERE status NOT IN ('completed', 'executed')

    UNION ALL

    -- Approval History
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        "Vendor",
        2 AS "SortOrder"
    FROM workflow.get_submission_approval_history(p_submission_id)
    WHERE status IS NOT NULL

    UNION ALL

    -- Submission Completed/Executed
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        "Vendor",
        3 AS "SortOrder"
    FROM forms.get_submission_audit_history(p_submission_id)
    WHERE status IN ('completed', 'executed')

    ORDER BY
        activity_on ASC,
        "SortOrder" ASC;

$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V55__submission_approval_history_changes.sql  (Flyway V55)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: Update workflow.get_submission_approval_history
-- Purpose  : Show witness name/email for witness eSign initiated and completed
--            events instead of the approver's userName/userEmail.
-- ============================================================================

DROP FUNCTION IF EXISTS workflow.get_submission_approval_history(UUID);

CREATE OR REPLACE FUNCTION workflow.get_submission_approval_history(p_submission_id uuid)
 RETURNS TABLE("sourceId" uuid, status character varying, "userName" character varying, "userEmail" character varying, "updatedAt" timestamp with time zone, "Department" character varying, "Role" character varying, "Vendor" character varying, comments text)
 LANGUAGE sql
 STABLE
AS $function$

WITH history AS
(
    SELECT
        "sourceId",
        "sourceType",
        status,
        "userName",
        "userEmail",
        "updatedAt",
        "Department",
        "Role",
        "Vendor",
        comments,
        "workflowLevelId"
    FROM
    (
        SELECT DISTINCT
            x."sourceId",
            x."sourceType",
            x.status,
            x."userName",
            x."userEmail",
            x."updatedAt",
            x."Department",
            case when x.status in ('witness esign-initiated','witness esign-completed') then 'Witness' else x."Role" end "Role",
            x."Vendor",
            x.comments,
            x."esignInitiatedAt",
            x."esignCompletedAt",
            x."witnessSignInitiatedAt",
            x."witnessSignCompletedAt",
            x."witnessName",
            x."witnessEmail",
            RANK() OVER
            (
                PARTITION BY
                    x."sourceId",
                    x."sourceType",
                    x.status,
                    x."updatedAt"
                ORDER BY
                    x."updatedAt" DESC,
                    x."workflowLevelId",
                    x."userEmail"
            ) AS "rankOrder",
            x."workflowLevelId"
        FROM
        (
            ----------------------------------------------------------------------
            -- Approval (anyone) — non-eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'rejected' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'referback' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessName"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessName"
                    ELSE a."userName"
                END AS "userName",
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessEmail"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessEmail"
                    ELSE a."userEmail"
                END AS "userEmail",
                a."actionAt" AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                o."organisationName" AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId"
            FROM workflow."submissionApprovalsHistory" a
            INNER JOIN workflow."submissionApprovals" b
                ON a."sourceId" = b.id
               AND a."sourceType" = 'approval'
            LEFT JOIN forms."formSubmissions" fs
                ON fs.id = a."submissionId"
            LEFT JOIN master.organisations o
                ON o.id = fs."vendorId"
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            WHERE a."sourceType" = 'approval'
              AND a."groupApprovalResolution" = 'anyone'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."submissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NULL
              AND a."actionAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Approval (anyone) — eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessName"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessName"
                    ELSE a."userName"
                END AS "userName",
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessEmail"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessEmail"
                    ELSE a."userEmail"
                END AS "userEmail",
                CASE
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN a."witnessSignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN a."witnessSignInitiatedAt"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN a."esignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN a."esignInitiatedAt"
                    ELSE a."actionAt"
                END AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                o."organisationName" AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId"
            FROM workflow."submissionApprovalsHistory" a
            INNER JOIN workflow."submissionApprovals" b
                ON a."sourceId" = b.id
               AND a."sourceType" = 'approval'
            LEFT JOIN forms."formSubmissions" fs
                ON fs.id = a."submissionId"
            LEFT JOIN master.organisations o
                ON o.id = fs."vendorId"
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            WHERE a."sourceType" = 'approval'
              AND a."groupApprovalResolution" = 'anyone'
              AND a."approvalStatus" IN ('esign-initiated', 'approved')
              AND a."submissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Subset — non-eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'rejected' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'referback' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessName"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessName"
                    ELSE a."userName"
                END AS "userName",
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessEmail"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessEmail"
                    ELSE a."userEmail"
                END AS "userEmail",
                a."actionAt" AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                o."organisationName" AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId"
            FROM workflow."submissionApprovalsHistory" a
            INNER JOIN workflow."submissionApprovalsSubset" b
                ON a."sourceId" = b.id
               AND a."sourceType" = 'subset'
            LEFT JOIN forms."formSubmissions" fs
                ON fs.id = a."submissionId"
            LEFT JOIN master.organisations o
                ON o.id = fs."vendorId"
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            WHERE a."sourceType" = 'subset'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."submissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NULL
              AND a."actionAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Subset — eSign actions
            ----------------------------------------------------------------------
            SELECT
                a."sourceId",
                a."sourceType",
                CASE
                    WHEN a."approvalStatus" = 'rejected' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'referback' THEN a."approvalStatus"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN 'witness esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN 'witness esign-initiated'
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN 'esign-completed'
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN 'esign-initiated'
                    ELSE a."approvalStatus"
                END AS status,
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessName"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessName"
                    ELSE a."userName"
                END AS "userName",
                CASE
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."approvalStatus" = 'esign-initiated'
                    THEN a."witnessEmail"
                    WHEN a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                         AND a."approvalStatus" = 'approved'
                    THEN a."witnessEmail"
                    ELSE a."userEmail"
                END AS "userEmail",
                CASE
                    WHEN a."approvalStatus" = 'approved'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NOT NULL
                    THEN a."witnessSignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."witnessEmail" IS NOT NULL
                         AND a."witnessSignInitiatedAt" IS NOT NULL
                         AND a."witnessSignCompletedAt" IS NULL
                    THEN a."witnessSignInitiatedAt"
                    WHEN a."approvalStatus" = 'approved'
                         AND a."esignCompletedAt" IS NOT NULL
                    THEN a."esignCompletedAt"
                    WHEN a."approvalStatus" = 'esign-initiated'
                         AND a."esignInitiatedAt" IS NOT NULL
                    THEN a."esignInitiatedAt"
                    ELSE a."actionAt"
                END AS "updatedAt",
                d.name AS "Department",
                r.name AS "Role",
                o."organisationName" AS "Vendor",
                a.comments,
                a."esignInitiatedAt",
                a."esignCompletedAt",
                a."witnessName",
                a."witnessEmail",
                a."witnessSignInitiatedAt",
                a."witnessSignCompletedAt",
                a."workflowLevelId"
            FROM workflow."submissionApprovalsHistory" a
            INNER JOIN workflow."submissionApprovalsSubset" b
                ON a."sourceId" = b.id
               AND a."sourceType" = 'subset'
            LEFT JOIN forms."formSubmissions" fs
                ON fs.id = a."submissionId"
            LEFT JOIN master.organisations o
                ON o.id = fs."vendorId"
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            WHERE a."sourceType" = 'subset'
              AND a."approvalStatus" IN ('esign-initiated', 'approved')
              AND a."submissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NOT NULL
        ) x
        ORDER BY
            x."updatedAt",
            x."sourceId"
    ) ranked
    WHERE ranked."rankOrder" = 1
),
deduped AS
(
    SELECT
        h."sourceId",
        h."sourceType",
        h.status,
        h."userName",
        h."userEmail",
        h."updatedAt",
        h."Department",
        h."Role",
        h."Vendor",
        h.comments,
        h."workflowLevelId",
        LAG(h.status) OVER wnd AS prev_status,
        LAG(h."userEmail") OVER wnd AS prev_user_email,
        LAG(h."workflowLevelId") OVER wnd AS prev_workflow_level,
        LAG(h."sourceType") OVER wnd AS prev_source_type
    FROM history h
    WINDOW wnd AS
    (
        ORDER BY
            h."updatedAt",
            h."workflowLevelId",
            h."sourceType",
            h."sourceId"
    )
)
SELECT
    d."sourceId",
    d.status,
    d."userName",
    d."userEmail",
    d."updatedAt",
    d."Department",
    d."Role",
    d."Vendor",
    d.comments
FROM deduped d
WHERE NOT
(
    d.status = d.prev_status
    AND d."sourceType" = d.prev_source_type
    AND d."workflowLevelId" IS NOT DISTINCT FROM d.prev_workflow_level
    AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
)
ORDER BY
    d."updatedAt",
    d."sourceId";

$function$
;



-- ============================================================
-- Flyway Migration
-- Version : V20260730_001
-- Description:
--   1. Add notification parameters column to notification template types.
--   2. Change SLA escalation notification sent columns to BOOLEAN.
--   3. Add delegate user tracking columns to approval tables.
-- ============================================================

-- ============================================================
-- Notification Template Types
-- ============================================================

ALTER TABLE notifications."notificationTemplateTypes"
ADD COLUMN IF NOT EXISTS "notificationParams" TEXT;

COMMENT ON COLUMN notifications."notificationTemplateTypes"."notificationParams"
IS 'Comma-separated or JSON list of dynamic notification parameters used in templates.';


-- ============================================================
-- Convert slaEsclateNotificationSent from INTEGER -> BOOLEAN
-- ============================================================

DO $$
	BEGIN
    -- submissionApprovals
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'workflow'
          AND table_name = 'submissionApprovals'
          AND column_name = 'slaEsclateNotificationSent'
          AND data_type IN ('integer', 'smallint', 'bigint')
    ) THEN

        ALTER TABLE workflow."submissionApprovals"
        ALTER COLUMN "slaEsclateNotificationSent" DROP DEFAULT;

        ALTER TABLE workflow."submissionApprovals"
        ALTER COLUMN "slaEsclateNotificationSent"
        TYPE BOOLEAN
        USING (
            CASE
                WHEN "slaEsclateNotificationSent" = 1 THEN TRUE
                ELSE FALSE
            END
        );

        ALTER TABLE workflow."submissionApprovals"
        ALTER COLUMN "slaEsclateNotificationSent"
        SET DEFAULT FALSE;

        ALTER TABLE workflow."submissionApprovals"
        ALTER COLUMN "slaEsclateNotificationSent"
        SET NOT NULL;

    END IF;

    -- submissionApprovalsSubset
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'workflow'
          AND table_name = 'submissionApprovalsSubset'
          AND column_name = 'slaEsclateNotificationSent'
          AND data_type IN ('integer', 'smallint', 'bigint')
    ) THEN

        ALTER TABLE workflow."submissionApprovalsSubset"
        ALTER COLUMN "slaEsclateNotificationSent" DROP DEFAULT;

        ALTER TABLE workflow."submissionApprovalsSubset"
        ALTER COLUMN "slaEsclateNotificationSent"
        TYPE BOOLEAN
        USING (
            CASE
                WHEN "slaEsclateNotificationSent" = 1 THEN TRUE
                ELSE FALSE
            END
        );

        ALTER TABLE workflow."submissionApprovalsSubset"
        ALTER COLUMN "slaEsclateNotificationSent"
        SET DEFAULT FALSE;

        ALTER TABLE workflow."submissionApprovalsSubset"
        ALTER COLUMN "slaEsclateNotificationSent"
        SET NOT NULL;

    END IF;
END $$;


-- ============================================================
-- Delegate User Columns
-- ============================================================

ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "delegateUserRootId" UUID;

ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "delegateUserId" UUID;

ALTER TABLE workflow."submissionApprovalsSubset"
ADD COLUMN IF NOT EXISTS "delegateRootUserId" UUID;


-- ============================================================
-- Foreign Keys
-- ============================================================

ALTER TABLE workflow."submissionApprovals"
DROP CONSTRAINT IF EXISTS fk_submission_approvals_delegate_root_user;

ALTER TABLE workflow."submissionApprovals"
ADD CONSTRAINT fk_submission_approvals_delegate_root_user
FOREIGN KEY ("delegateUserRootId")
REFERENCES "userAccess"."userProfiles"(id)
ON UPDATE CASCADE
ON DELETE SET NULL;


ALTER TABLE workflow."submissionApprovals"
DROP CONSTRAINT IF EXISTS fk_submission_approvals_delegate_user;

ALTER TABLE workflow."submissionApprovals"
ADD CONSTRAINT fk_submission_approvals_delegate_user
FOREIGN KEY ("delegateUserId")
REFERENCES "userAccess"."userProfiles"(id)
ON UPDATE CASCADE
ON DELETE SET NULL;


ALTER TABLE workflow."submissionApprovalsSubset"
DROP CONSTRAINT IF EXISTS fk_submission_approval_subset_delegate_root_user;

ALTER TABLE workflow."submissionApprovalsSubset"
ADD CONSTRAINT fk_submission_approval_subset_delegate_root_user
FOREIGN KEY ("delegateRootUserId")
REFERENCES "userAccess"."userProfiles"(id)
ON UPDATE CASCADE
ON DELETE SET NULL;


-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_submission_approvals_delegate_user
ON workflow."submissionApprovals"("delegateUserId");

CREATE INDEX IF NOT EXISTS idx_submission_approvals_delegate_root_user
ON workflow."submissionApprovals"("delegateUserRootId");

CREATE INDEX IF NOT EXISTS idx_submission_approval_subset_delegate_root_user
ON workflow."submissionApprovalsSubset"("delegateRootUserId");



-- ============================================================================
-- Migration: Pending approvals for delegate users
-- Purpose  : Add delegate approver visibility using userAccess.delegateUserMapping
--            with isDelegateUser, delegateType date window, matched the same way
--            as V53 direct, reporting manager, role only, and dept+role paths.
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_pending_approval_submissions_by_email(
    VARCHAR,
    UUID,
    INT,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INT,
    INT
);

CREATE OR REPLACE FUNCTION reports.get_pending_approval_submissions_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value NUMERIC DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."pendingSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports."pendingSubmissionSummaryView" s
WHERE
(
    EXISTS
    (
        SELECT 1
        FROM "userAccess"."userMappings" um
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        INNER JOIN "userAccess".roles r
            ON r.id = um."roleId"
        WHERE lower(up.email) = lower(p_email)
          AND lower(r.name) = 'admin'
          AND um."isActive" = TRUE
    )

    OR

    s."submissionId" IN
    (
        -----------------------------------------------------------------------
        -- Direct Approver
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND lower(up.email) = lower(p_email)

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Direct
        -- Owner = sa.userId; delegate acts via delegateUserMapping.
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = sa."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."userId" IS NOT NULL
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )

        UNION

        -----------------------------------------------------------------------
        -- Reporting Manager
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" req
            ON req.id = sa."createdBy"
        LEFT JOIN "userAccess"."userProfiles" pm
            ON pm.id = req."primaryManagerId"
        LEFT JOIN "userAccess"."userProfiles" sm
            ON sm.id = req."secondaryManagerId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = TRUE
          AND (
                lower(pm.email) = lower(p_email)
             OR lower(sm.email) = lower(p_email)
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Reporting Manager
        -- Owner = requestor primary/secondary manager; delegate via mapping.
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userProfiles" req
            ON req.id = sa."createdBy"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" IN (req."primaryManagerId", req."secondaryManagerId")
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = TRUE
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )

        UNION

        -----------------------------------------------------------------------
        -- Role Only
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = FALSE
          AND sa."departmentId" IS NULL
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" = 'approved'
          )

        UNION

        -----------------------------------------------------------------------
        -- Department + Role Approval
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" = 'approved'
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Role Only
        -- Logged-in delegate (isDelegateUser) acts for owner slot holders
        -- with the same role-only match as above.
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = um."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = FALSE
          AND sa."departmentId" IS NULL
          AND sa."roleId" IS NOT NULL
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = um."userId"
                AND sas."approvalStatus" = 'approved'
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Department + Role
        -- Owner userMappings must match sa role + department; delegate acts
        -- via delegateUserMapping for that owner.
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = um."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."roleId" IS NOT NULL
          AND sa."departmentId" IS NOT NULL
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = um."userId"
                AND sas."approvalStatus" = 'approved'
          )
    )
)

AND
(
    (
        p_form_template_id IS NOT NULL
        AND s."formTemplateId" = p_form_template_id
        AND
        (
            p_form_template_version IS NULL
            OR s."formTemplateVersion" = p_form_template_version
        )
    )
    OR p_form_template_id IS NULL
)

AND
(
    p_contract_start_date IS NULL
    OR
    (
        p_contract_end_date IS NULL
        AND s."contractStartDate" = p_contract_start_date
    )
    OR
    (
        p_contract_end_date IS NOT NULL
        AND s."contractStartDate" >= p_contract_start_date
        AND s."contractEndDate" <= p_contract_end_date
    )
)

AND
(
    p_budget_currency IS NULL
    OR lower(trim(s."budgetCurrency")) = lower(trim(p_budget_currency))
)

AND
(
    p_budget_value IS NULL
    OR s."budgetValue" = p_budget_value
)

AND
(
    p_organisation_name IS NULL
    OR trim(p_organisation_name) = ''
    OR s."vendorName" ILIKE '%' || trim(p_organisation_name) || '%'
)

AND
(
    p_department_name IS NULL
    OR trim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || trim(p_department_name) || '%'
    OR lower(trim(s."departmentCode")) = lower(trim(p_department_name))
)

ORDER BY
    s."formSubmittedAt" DESC,
    s."submissionId"

LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;



--------------------------------------------------------------------------------
-- ORIGINAL: V56__notification_type_parameters.sql  (Flyway V56)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: notification types + default templates
-- Purpose  : Reset notificationTemplateTypes / notificationTemplates to the
--            canonical set (uses notificationParams from V55) + seeded bodies.
-- ============================================================================

BEGIN;

-- Wipe existing rows (templates first — FK to types)
DELETE FROM notifications."notificationTemplates";
DELETE FROM notifications."notificationTemplateTypes";

INSERT INTO notifications."notificationTemplateTypes"
(
    name,
    code,
    description,
    "notificationParams",
    "isActive"
)
VALUES
(
    'Approved',
    'approved',
    'Sent when an approval level is approved.',
    '"{{contract_id}}", "{{vendor_name}}", "{{action_link}}", "{{submitted_date}}"',
    TRUE
),
(
    'Rejected',
    'rejected',
    'Sent when a request or submission is rejected.',
    '"{{contract_id}}", "{{reason}}", "{{submitted_date}}", "{{vendor_name}}"',
    TRUE
),
(
    'Completed',
    'completed',
    'Sent when a process or workflow is completed.',
    '"{{vendor_name}}", "{{action_link}}", "{{contract_id}}"',
    TRUE
),
(
    'Pending',
    'pending',
    'Notification when an item is awaiting approval or action.',
    '"{{contract_id}}", "{{vendor_name}}", "{{action_link}}", "{{sla}}", "{{submitted_date}}"',
    TRUE
),
(
    'Auto Approved',
    'auto_approved',
    'Notification when a request is automatically approved (e.g. SLA auto-approve).',
    '"{{contract_id}}", "{{submitted_date}}", "{{auto_approval_date}}", "{{redirect_link}}"',
    TRUE
),
(
    'Escalated',
    'escalated',
    'Notification when an approval is escalated (e.g. to reporting manager).',
    '"{{contract_id}}", "{{approver_name}}", "{{submitted_date}}", "{{expiration_date}}"',
    TRUE
),
(
    'Refer Back',
    'referback',
    'Sent when a process or workflow is referred back.',
    '"{{vendor_name}}", "{{submitted_date}}", "{{reason}}", "{{contract_id}}"',
    TRUE
),
(
    'E-sign Invite',
    'esign_invite',
    'Sent when a signer is invited to sign via DocuSeal.',
    '"{{contract_id}}", "{{requester_name}}", "{{request_date}}", "{{redirect_link}}", "{{signer_name}}"',
    TRUE
),
(
    'E-sign Declined',
    'esign_declined',
    'Sent when a signer declines an e-sign request.',
    '"{{contract_id}}", "{{signer_name}}", "{{declined_date}}", "{{decline_reason}}"',
    TRUE
),
(
    'Fulfilled',
    'fulfilled',
    'Sent when a process or workflow is fulfilled.',
    '"{{contract_id}}", "{{fulfilled_date}}", "{{action_link}}"',
    TRUE
),
(
    'Delegate Enabled (Always)',
    'delegate_user_enabled_always',
    'Sent when a permanent (always) delegate user is enabled.',
    '"{{contract_id}}", "{{actual_user_name}}", "{{delegate_user_name}}", "{{start_date}}"',
    TRUE
),
(
    'Delegate Enabled (Until)',
    'delegate_user_enabled_until',
    'Sent when a time-bound (until) delegate user is enabled.',
    '"{{contract_id}}", "{{actual_user_name}}", "{{delegate_user_name}}", "{{start_date}}", "{{end_date}}"',
    TRUE
),
(
    'Delegate Disabled',
    'delegate_user_disabled',
    'Sent when a delegate user is disabled for a user.',
    '"{{contract_id}}", "{{actual_user_name}}", "{{disabled_date}}"',
    TRUE
),
(
    'E-sign Trigger',
    'esign_trigger',
    'Sent when an e-sign action is triggered or retriggered.',
    '"{{vendor_name}}", "{{redirect_link}}", "{{contract_id}}", "{{requester_name}}", "{{request_date}}", "{{signer_name}}"',
    TRUE
);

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
    s.name,
    t.id,
    'automatic',
    s.subject,
    s.message,
    TRUE,
    TRUE
FROM (
    VALUES
    (
        'approved',
        'Approved Template',
        'Contract {{contract_id}} - Approved - {{vendor_name}}',
        $html$<div><span style="font-size: 14px;">Dear Requester,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">We are pleased to inform you that your contract ({{contract_id}}) with {{vendor_name}} has been reviewed and fully approved.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Submitted Date: {{submitted_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can view the contract using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'auto_approved',
        'Auto-Approved Template',
        'Contract Auto-Approved – {{contract_id}}',
        $html$<div><span style="font-size: 14px;">Dear User,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">The approval period for Contract {{contract_id}} has expired, and no action was taken by the assigned approver within the configured timeline.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">As per the organization's approval policy, the contract has been automatically approved by the system.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Submitted Date: {{submitted_date}}</span></div><div><span style="font-size: 14px;">Auto Approval Date: {{auto_approval_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can view the contract using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{redirect_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'completed',
        'Completed Template',
        'Contract {{contract_id}} - {{vendor_name}} - Completed',
        $html$<div><span style="font-size: 14px;">Dear Requester,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your contract ({{contract_id}}) with {{vendor_name}} has been reviewed and fully approved.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please upload the final contract using the link below.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'delegate_user_disabled',
        'Delegate Disabled Template',
        'Your delegate access for {{actual_user_name}} has been removed',
        $html$<div><span style="font-size: 14px;">Hello,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your delegate access for {{actual_user_name}} (Contract: {{contract_id}}) has been removed, effective {{disabled_date}}.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can no longer perform actions on behalf of {{actual_user_name}} in the Contract Lifecycle Management system.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">If you believe this change was made in error, please contact your system administrator.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'delegate_user_enabled_always',
        'Delegate Enabled (Always) Template',
        'You have been assigned as a permanent delegate for {{actual_user_name}}',
        $html$<div><span style="font-size: 14px;">Hello {{delegate_user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your delegate access has been enabled with no end date.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Delegation Details:</span></div><div><span style="font-size: 14px;">Contract: {{contract_id}}</span></div><div><span style="font-size: 14px;">Delegating User: {{actual_user_name}}</span></div><div><span style="font-size: 14px;">Effective From: {{start_date}}</span></div><div><span style="font-size: 14px;">Effective Until: Ongoing (no end date set)</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can perform actions on behalf of {{actual_user_name}} for the above contract according to the permissions and workflow rules configured in the Contract Lifecycle Management system.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">If you have any questions or believe this change was made in error, please contact your system administrator.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'delegate_user_enabled_until',
        'Delegate Enabled (Until) Template',
        'You have been assigned as a delegate for {{actual_user_name}}',
        $html$<div><span style="font-size: 14px;">Hello {{delegate_user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your delegate access has been enabled.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Delegation Details:</span></div><div><span style="font-size: 14px;">Contract: {{contract_id}}</span></div><div><span style="font-size: 14px;">Delegating User: {{actual_user_name}}</span></div><div><span style="font-size: 14px;">Effective From: {{start_date}}</span></div><div><span style="font-size: 14px;">Effective Until: {{end_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">During this period, you can perform actions on behalf of {{actual_user_name}} for the above contract according to the permissions and workflow rules configured in the Contract Lifecycle Management system.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">If you have any questions or believe this change was made in error, please contact your system administrator.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'escalated',
        'Contract Escalation Template',
        'Contract Approval Escalated – {{contract_id}}',
        $html$<div><span style="font-size: 14px;">Dear Manager,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">The approval period for Contract {{contract_id}} has expired, and the assigned approver did not take any action within the configured timeframe.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">As per the organization's escalation policy, this contract has now been escalated to you for review and approval.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Original Approver: {{approver_name}}</span></div><div><span style="font-size: 14px;">Submitted Date: {{submitted_date}}</span></div><div><span style="font-size: 14px;">Expiration Date: {{expiration_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><p>Please review the contract at your earliest convenience.</p></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Thank you for your prompt attention to this matter.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div>CLM</div>$html$
    ),
    (
        'esign_declined',
        'E-Sign Declined Template',
        'E-Signature Request Declined – {{contract_id}}',
        $html$<div><span style="font-size: 14px;">Dear User,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">We would like to inform you that the e-signature request for Contract ({{contract_id}}) has been declined.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Declined By: {{signer_name}}</span></div><div><span style="font-size: 14px;">Declined Date: {{declined_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please find the reason provided below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{decline_reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please review the comments, make any necessary updates if applicable, and initiate a new e-signature request.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'esign_invite',
        'E-Sign Invitation Template',
        'E-Signature Request for Contract – {{contract_id}}',
        $html$<div><span style="font-size: 14px;">Dear {{signer_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You have been requested to electronically sign the contract ({{contract_id}}).</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Requested By: {{requester_name}}</span></div><div><span style="font-size: 14px;">Request Date: {{request_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">To access and sign the document, please click the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{redirect_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Thank you for your prompt attention to this matter.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'esign_trigger',
        'E-Sign Trigger Template',
        'E-Signature Request Re-triggered – {{contract_id}}',
        $html$<div><span style="font-size: 14px;">Dear {{signer_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">This is a reminder that a new e-signature request has been re-triggered for the contract ({{contract_id}}) with {{vendor_name}}.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Requested By: {{requester_name}}</span></div><div><span style="font-size: 14px;">Request Date: {{request_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please click the link below to review and sign the document:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{redirect_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Thank you for your prompt attention to this matter.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'fulfilled',
        'Contract Fulfillment Template',
        'Contract Fulfilled – {{contract_id}}',
        $html$<div><span style="font-size: 14px;">Dear User,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">We are pleased to inform you that Contract ({{contract_id}}) has been successfully fulfilled.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">All contractual obligations and deliverables associated with this contract have been completed.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Fulfillment Date: {{fulfilled_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can view the contract details using the link below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Thank you for using the Contract Lifecycle Management (CLM) system.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$
    ),
    (
        'pending',
        'Approval Request Template',
        'Contract Approval Request – {{vendor_name}} ({{contract_id}})',
        $html$<div><span style="font-size: 14px;">Dear Approver,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You have been assigned a contract with {{vendor_name}} (Contract ID: {{contract_id}}) for your review and approval.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Submitted Date: {{submitted_date}}</span></div><div><span style="font-size: 14px;">Response Required By (SLA): {{sla}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><p>Please review the contract at your earliest convenience.</p></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{action_link}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your timely response is appreciated.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">Contract Approval System</span></div>$html$
    ),
    (
        'referback',
        'Contract Referred Back Template',
        'Contract Referred Back for Revision – {{vendor_name}} ({{contract_id}})',
        $html$<div><span style="font-size: 14px;">Dear Requester,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your contract ({{contract_id}}) with {{vendor_name}} has been referred back for revision.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Reason: {{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Submitted Date: {{submitted_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please review the comments provided, make the necessary updates, and resubmit the contract for approval.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">Contract Approval System</span></div>$html$
    ),
    (
        'rejected',
        'Contract Rejection Template',
        'Your Contract {{contract_id}} Has Been Rejected',
        $html$<div><span style="font-size: 14px;">Dear Requester,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">We regret to inform you that your contract ({{contract_id}}) with {{vendor_name}}, submitted on {{submitted_date}}, has been rejected.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Please find the reason for rejection below:</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">{{reason}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You may review the comments and take any necessary action as applicable.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">Contract Approval System</span></div>$html$
    )
) AS s(code, name, subject, message)
INNER JOIN notifications."notificationTemplateTypes" t
    ON t.code = s.code;

COMMIT;

--------------------------------------------------------------------------------
-- ORIGINAL: V57__added_code_for_view.sql  (Flyway V57)
--------------------------------------------------------------------------------

-- ============================================================================
-- Drop dependent functions before recreating views
-- (RETURNS SETOF these views blocks DROP VIEW)
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_my_request_submissions_summary_by_email(
    VARCHAR,
    UUID,
    INTEGER,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR
);

DROP FUNCTION IF EXISTS reports.get_pending_approval_submissions_by_email(
    VARCHAR,
    UUID,
    INTEGER,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INTEGER,
    INTEGER
);

DROP FUNCTION IF EXISTS reports.get_team_request_submissions_summary_by_email(
    VARCHAR,
    UUID,
    INTEGER,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INTEGER,
    INTEGER
);

DROP FUNCTION IF EXISTS reports.get_approved_request_submissions_summary_by_email(
    VARCHAR,
    UUID,
    INTEGER,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INTEGER,
    INTEGER
);

DROP FUNCTION IF EXISTS reports.get_esign_initiated_submissions_summary_by_email(
    VARCHAR,
    DATE,
    DATE,
    VARCHAR,
    NUMERIC,
    VARCHAR,
    VARCHAR,
    INTEGER,
    INTEGER
);

DROP FUNCTION IF EXISTS reports.get_team_requests_by_email(VARCHAR);

-- ============================================================================
-- Views
-- ============================================================================

DROP VIEW IF EXISTS reports."approvedRequestsSubmissionSummaryView";

DROP VIEW IF EXISTS reports."esignInitiatedSubmissionSummaryView";

DROP VIEW IF EXISTS reports."pendingSubmissionSummaryView";

DROP VIEW IF EXISTS reports."myRequestsSubmissionSummaryView";

DROP VIEW IF EXISTS reports."myRequestsView";

-- ============================================================================
-- Description:
--   Added formSubmissionsCode column to the existing My Requests view.
-- ============================================================================
DROP VIEW IF EXISTS reports."myRequestsView";

CREATE VIEW reports."myRequestsView"
AS SELECT fs.id AS "submissionId",
    fs."formSubmissionsCode",
    ft.id AS "formTemplateId",
    ft.title AS "formTemplateTitle",
    ft."formCode" AS "formTemplateCode",
    ft.version AS "formTemplateVersion",
    fty.id AS "formTypeId",
    fty.name AS "formTypeName",
    fty.code AS "formTypeCode",
    fs.status AS "submissionStatus",
    fs."vendorId",
    org."organisationName" AS "vendorName",
    org."organisationCode" AS "vendorCode",
    org.id AS "organisationId",
    org."organisationName",
    org."organisationCode",
    COALESCE(d.id, fs."departmentId", submitter_dept."departmentId") AS "departmentId",
    d.name AS "departmentName",
    d.code AS "departmentCode",
    fs."createdBy",
    TRIM(BOTH FROM concat(COALESCE(up."firstName", ''::character varying), ' ', COALESCE(up."lastName", ''::character varying))) AS "formSubmittedBy",
    up.email AS "formSubmittedByEmail",
    fs."createdAt" AS "formSubmittedAt",
    fs."updatedAt" AS "formUpdatedAt",
    fs."contractStartDate",
    fs."contractEndDate",
    fs."budgetCurrency",
    fs."budgetValue",
    ff.id AS "fieldId",
    COALESCE(NULLIF(ff.label, ''::text), NULLIF(ff."fieldKey", ''::text), ff.id::text) AS "fieldName",
    ff."fieldKey",
    ff.type AS "fieldType",
    ff."sortOrder" AS "fieldSortOrder",
        CASE
            WHEN ff.type = 'currency'::text AND fsr."valueNum" IS NOT NULL THEN concat(COALESCE(fsr."currencyCode", ff."currencyCode"::character varying, 'USD'::character varying), ' ', fsr."valueNum"::text)
            WHEN ff.type = 'phone'::text THEN NULLIF(TRIM(BOTH FROM concat(COALESCE(fsr."dialCode", ''::character varying), ' ', COALESCE(fsr."phoneNumber", ''::character varying))), ''::text)
            WHEN ff.type = 'daterange'::text THEN NULLIF(concat(COALESCE(fsr."dateFrom"::text, ''::text),
            CASE
                WHEN fsr."dateFrom" IS NOT NULL AND fsr."dateTo" IS NOT NULL THEN ' to '::text
                ELSE ''::text
            END, COALESCE(fsr."dateTo"::text, ''::text)), ''::text)
            WHEN ff.type = ANY (ARRAY['checkbox'::text, 'terms'::text, 'toggle'::text]) THEN
            CASE
                WHEN fsr."valueBool" IS TRUE THEN 'true'::text
                WHEN fsr."valueBool" IS FALSE THEN 'false'::text
                ELSE NULL::text
            END
            WHEN ff.type = ANY (ARRAY['number'::text, 'percentage'::text, 'formula'::text, 'total'::text]) THEN fsr."valueNum"::text
            WHEN ff.type = 'date'::text THEN fsr."valueDate"::text
            WHEN ff.type = ANY (ARRAY['timestamp'::text, 'datetime'::text]) THEN fsr."valueTs"::text
            WHEN ff.type = ANY (ARRAY['select'::text, 'radio'::text, 'dropdown'::text]) THEN COALESCE(opt."optionValue", fsr."valueText"::character varying)::text
            ELSE COALESCE(fsr."valueText", fsr."valueNum"::text,
            CASE
                WHEN fsr."valueBool" IS NOT NULL THEN fsr."valueBool"::text
                ELSE NULL::text
            END)
        END AS "fieldValue",
        r."roleName"
   FROM forms."formSubmissions" fs
     JOIN forms."formTemplates" ft ON ft.id = fs."formTemplateId"
     JOIN forms."formTypes" fty ON fty.id = ft."formTypeId"
     JOIN "userAccess"."userProfiles" up ON up.id = fs."createdBy"
     LEFT JOIN master.organisations org ON org.id = fs."vendorId"
     LEFT JOIN LATERAL ( SELECT um."departmentId"
           FROM "userAccess"."userMappings" um
          WHERE um."userId" = fs."createdBy" AND um."isActive" = true AND um."effectiveFrom" <= CURRENT_DATE AND (um."effectiveTo" IS NULL OR um."effectiveTo" >= CURRENT_DATE)
          ORDER BY um."effectiveFrom" DESC
         LIMIT 1) submitter_dept ON true
     LEFT JOIN "userAccess".departments d ON d.id = COALESCE(fs."departmentId", submitter_dept."departmentId")
     LEFT JOIN forms."formSubmissionResponses" fsr ON fsr."submissionId" = fs.id
     LEFT JOIN forms."formFields" ff ON ff.id = fsr."fieldId"
     LEFT JOIN forms."formFieldInputOptions" opt ON opt.id = fsr."optionValueRef"
     left join 
     (select a."submissionId",a."roleName" from 
(select sa.id,sa."submissionId",sa."approvalStatus",sa."roleId",sa."updatedAt",r.name as "roleName",
rank() over(partition by sa."submissionId" order by sa.id desc,sa."updatedAt" desc) rank_order
from workflow."submissionApprovals" sa 
join "userAccess".roles r on r.id=sa."roleId" 
where sa."approvalStatus" not in ('upcoming')) a where a.rank_order=1) r on r."submissionId"=fs.id
  WHERE up.email IS NOT NULL AND (ff.id IS NULL OR ff.type IS NULL OR (ff.type <> ALL (ARRAY['heading'::text, 'paragraph'::text, 'divider'::text, 'button'::text, 'banner'::text, 'spacer'::text])));

-- ============================================================================
-- Description:
--   Added formSubmissionsCode column to the existing My Requests Submission Summary view.
-- ============================================================================
DROP VIEW IF EXISTS reports."myRequestsSubmissionSummaryView";

CREATE VIEW reports."myRequestsSubmissionSummaryView" AS
SELECT
    v."submissionId",
    v."formSubmissionsCode",
    v."formTemplateId",
    v."formTemplateTitle",
    v."formTemplateCode",
    v."formTemplateVersion",
    v."formTypeId",
    v."formTypeName",
    v."formTypeCode",
    v."submissionStatus",
    v."vendorId",
    v."vendorName",
    v."vendorCode",
    v."departmentId",
    v."departmentName",
    v."departmentCode",
    MAX(v."formSubmittedBy") AS "formSubmittedBy",
    MAX(v."formSubmittedByEmail") AS "formSubmittedByEmail",
    MAX(v."formSubmittedAt") AS "formSubmittedAt",
    MAX(fs."contractStartDate") AS "contractStartDate",
    MAX(fs."contractEndDate") AS "contractEndDate",
    MAX(fs."budgetCurrency") AS "budgetCurrency",
    MAX(fs."budgetValue") AS "budgetValue",
    COUNT(v."fieldId") AS "fieldCount",
    (
        SELECT COUNT(*)::INT
        FROM forms."formFields" ff
        WHERE ff."formTemplateId" = v."formTemplateId"
    ) AS "formTemplateFieldCount",
    COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'fieldName', v."fieldName",
                'fieldValue', v."fieldValue"
            )
            ORDER BY v."fieldSortOrder" NULLS LAST, v."fieldName"
        ) FILTER (WHERE v."fieldId" IS NOT NULL),
        '[]'::jsonb
    ) AS "formFields",
    v."roleName"
FROM reports."myRequestsView" v
INNER JOIN forms."formSubmissions" fs
    ON fs.id = v."submissionId"
GROUP BY
    v."submissionId",
    v."formSubmissionsCode",
    v."formTemplateId",
    v."formTemplateTitle",
    v."formTemplateCode",
    v."formTemplateVersion",
    v."formTypeId",
    v."formTypeName",
    v."formTypeCode",
    v."submissionStatus",
    v."vendorId",
    v."vendorName",
    v."vendorCode",
    v."departmentId",
    v."departmentName",
    v."departmentCode",
	v."roleName"; 

-- ============================================================================
-- Migration: Create reports.pendingSubmissionSummaryView
-- Purpose  : View for pending approval submissions, added formSubmissionsCode column
-- ============================================================================

-- Drop the existing view if it exists
DROP VIEW IF EXISTS reports."pendingSubmissionSummaryView";

-- Create the view
CREATE OR REPLACE VIEW reports."pendingSubmissionSummaryView" AS
SELECT
    s."submissionId",
    s."formSubmissionsCode",
    s."formTemplateId",
    s."formTemplateTitle",
    s."formTemplateCode",
    s."formTemplateVersion",
    s."formTypeId",
    s."formTypeName",
    s."formTypeCode",
    s."submissionStatus",
    s."vendorId",
    s."vendorName",
    s."vendorCode",
    s."departmentId",
    s."departmentName",
    s."departmentCode",
    s."formSubmittedBy",
    s."formSubmittedByEmail",
    s."formSubmittedAt",
    s."contractStartDate",
    s."contractEndDate",
    s."budgetCurrency",
    s."budgetValue",
    s."fieldCount",
    s."formTemplateFieldCount",
    s."formFields",
    s."roleName",
    sh."approvalStatus",
    sh."roleId"
FROM reports."myRequestsSubmissionSummaryView" s
INNER JOIN workflow."submissionApprovals" sh
    ON sh."submissionId" = s."submissionId"
WHERE sh."approvalStatus" = 'pending';

-- ============================================================================
-- Migration: Recreate reports.esignInitiatedSubmissionSummaryView
-- Purpose  : Added formSubmissionsCode column to the eSign Initiated Submission Summary view.
-- ============================================================================

CREATE OR REPLACE VIEW reports."esignInitiatedSubmissionSummaryView" AS
SELECT
    s."submissionId",
    s."formSubmissionsCode",
    s."formTemplateId",
    s."formTemplateTitle",
    s."formTemplateCode",
    s."formTemplateVersion",
    s."formTypeId",
    s."formTypeName",
    s."formTypeCode",
    s."submissionStatus",
    s."vendorId",
    s."vendorName",
    s."vendorCode",
    s."departmentId",
    s."departmentName",
    s."departmentCode",
    s."formSubmittedBy",
    s."formSubmittedByEmail",
    s."formSubmittedAt",
    s."contractStartDate",
    s."contractEndDate",
    s."budgetCurrency",
    s."budgetValue",
    s."fieldCount",
    s."formTemplateFieldCount",
    s."formFields",
    s."roleName",
    sh."approvalStatus",
    sh."roleId",
    up.email AS "userEmail"
FROM reports."myRequestsSubmissionSummaryView" s
INNER JOIN workflow."submissionApprovals" sh
    ON s."submissionId" = sh."submissionId"
INNER JOIN "userAccess"."userProfiles" up
    ON up.id = sh."userId"
WHERE sh."approvalStatus" = 'esign-initiated';

-- ============================================================================
-- Migration: Recreate reports.approvedRequestsSubmissionSummaryView
-- Purpose  : Added formSubmissionsCode column to the Approved Requests Submission Summary view.
-- ============================================================================

CREATE OR REPLACE VIEW reports."approvedRequestsSubmissionSummaryView"
AS
SELECT
    x.*
FROM
(
    SELECT DISTINCT ON
    (
        s."submissionId",
        sh."userEmail"
    )
        s."submissionId",
        s."formSubmissionsCode",
        s."formTemplateId",
        s."formTemplateTitle",
        s."formTemplateCode",
        s."formTemplateVersion",
        s."formTypeId",
        s."formTypeName",
        s."formTypeCode",
        s."submissionStatus",
        s."vendorId",
        s."vendorName",
        s."vendorCode",
        s."departmentId",
        s."departmentName",
        s."departmentCode",
        s."formSubmittedBy",
        s."formSubmittedByEmail",
        s."formSubmittedAt",
        s."contractStartDate",
        s."contractEndDate",
        s."budgetCurrency",
        s."budgetValue",
        s."fieldCount",
        s."formTemplateFieldCount",
        s."formFields",
        s."roleName",
        sh."approvalStatus",
        sh."roleId",
        sh."userEmail"
    FROM reports."myRequestsSubmissionSummaryView" s
    INNER JOIN workflow."submissionApprovalsHistory" sh
        ON s."submissionId" = sh."submissionId"
    WHERE sh."approvalStatus" = 'approved'
    ORDER BY
        s."submissionId",
        sh."userEmail",
        sh."historyAt" DESC,
        sh.id DESC
) x;


-- ============================================================================
-- Recreate dependent functions after view column changes
-- ============================================================================

CREATE OR REPLACE FUNCTION reports.get_my_request_submissions_summary_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL
)
RETURNS SETOF reports."myRequestsSubmissionSummaryView"
LANGUAGE sql
STABLE
AS
$$
SELECT s.*
FROM reports."myRequestsSubmissionSummaryView" s
INNER JOIN forms."formTemplates" ft
    ON ft.id = s."formTemplateId"
WHERE lower(s."formSubmittedByEmail") = lower(p_email)
AND (
    (
        p_form_template_id IS NOT NULL
        AND s."formTemplateId" = p_form_template_id
        AND (
            p_form_template_version IS NULL
            OR s."formTemplateVersion" = p_form_template_version
        )
    )
    OR (
        p_form_template_id IS NULL
        AND ft.status = 'published'
    )
)
AND (
    p_contract_start_date IS NULL
    OR (
        p_contract_end_date IS NULL
        AND s."contractStartDate" = p_contract_start_date
    )
    OR (
        p_contract_end_date IS NOT NULL
        AND s."contractStartDate" >= p_contract_start_date
        AND s."contractEndDate" <= p_contract_end_date
    )
)
AND (
    p_budget_currency IS NULL
    OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
)
AND (
    p_budget_value IS NULL
    OR s."budgetValue" = p_budget_value
)
AND (
    p_organisation_name IS NULL
    OR btrim(p_organisation_name) = ''
    OR s."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
)
AND (
    p_department_name IS NULL
    OR btrim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
    OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
)
ORDER BY
    s."formSubmittedAt" DESC,
    s."submissionId";
$$;


CREATE OR REPLACE FUNCTION reports.get_pending_approval_submissions_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value NUMERIC DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."pendingSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports."pendingSubmissionSummaryView" s
WHERE
(
    EXISTS
    (
        SELECT 1
        FROM "userAccess"."userMappings" um
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        INNER JOIN "userAccess".roles r
            ON r.id = um."roleId"
        WHERE lower(up.email) = lower(p_email)
          AND lower(r.name) = 'admin'
          AND um."isActive" = TRUE
    )

    OR

    s."submissionId" IN
    (
        -----------------------------------------------------------------------
        -- Direct Approver
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND lower(up.email) = lower(p_email)

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Direct
        -- Owner = sa.userId; delegate acts via delegateUserMapping.
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = sa."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."userId" IS NOT NULL
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )

        UNION

        -----------------------------------------------------------------------
        -- Reporting Manager
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" req
            ON req.id = sa."createdBy"
        LEFT JOIN "userAccess"."userProfiles" pm
            ON pm.id = req."primaryManagerId"
        LEFT JOIN "userAccess"."userProfiles" sm
            ON sm.id = req."secondaryManagerId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = TRUE
          AND (
                lower(pm.email) = lower(p_email)
             OR lower(sm.email) = lower(p_email)
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Reporting Manager
        -- Owner = requestor primary/secondary manager; delegate via mapping.
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userProfiles" req
            ON req.id = sa."createdBy"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" IN (req."primaryManagerId", req."secondaryManagerId")
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = TRUE
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )

        UNION

        -----------------------------------------------------------------------
        -- Role Only
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = FALSE
          AND sa."departmentId" IS NULL
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" = 'approved'
          )

        UNION

        -----------------------------------------------------------------------
        -- Department + Role Approval
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE sa."approvalStatus" = 'pending'
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" = 'approved'
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Role Only
        -- Logged-in delegate (isDelegateUser) acts for owner slot holders
        -- with the same role-only match as above.
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = um."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = FALSE
          AND sa."departmentId" IS NULL
          AND sa."roleId" IS NOT NULL
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = um."userId"
                AND sas."approvalStatus" = 'approved'
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Department + Role
        -- Owner userMappings must match sa role + department; delegate acts
        -- via delegateUserMapping for that owner.
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = um."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sa."approvalStatus" = 'pending'
          AND sa."roleId" IS NOT NULL
          AND sa."departmentId" IS NOT NULL
          AND wl."delegationApproval" = TRUE
          AND up."isDelegateUser" = TRUE
          AND lower(up.email) = lower(p_email)
          AND (
                (
                    dum."delegateType" = 'always'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                )
                OR
                (
                    dum."delegateType" = 'until'
                    AND dum."delegatesFrom" <= CURRENT_DATE
                    AND dum."delegatesTo" IS NOT NULL
                    AND dum."delegatesTo" >= CURRENT_DATE
                )
              )
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              WHERE sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = um."userId"
                AND sas."approvalStatus" = 'approved'
          )
    )
)

AND
(
    (
        p_form_template_id IS NOT NULL
        AND s."formTemplateId" = p_form_template_id
        AND
        (
            p_form_template_version IS NULL
            OR s."formTemplateVersion" = p_form_template_version
        )
    )
    OR p_form_template_id IS NULL
)

AND
(
    p_contract_start_date IS NULL
    OR
    (
        p_contract_end_date IS NULL
        AND s."contractStartDate" = p_contract_start_date
    )
    OR
    (
        p_contract_end_date IS NOT NULL
        AND s."contractStartDate" >= p_contract_start_date
        AND s."contractEndDate" <= p_contract_end_date
    )
)

AND
(
    p_budget_currency IS NULL
    OR lower(trim(s."budgetCurrency")) = lower(trim(p_budget_currency))
)

AND
(
    p_budget_value IS NULL
    OR s."budgetValue" = p_budget_value
)

AND
(
    p_organisation_name IS NULL
    OR trim(p_organisation_name) = ''
    OR s."vendorName" ILIKE '%' || trim(p_organisation_name) || '%'
)

AND
(
    p_department_name IS NULL
    OR trim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || trim(p_department_name) || '%'
    OR lower(trim(s."departmentCode")) = lower(trim(p_department_name))
)

ORDER BY
    s."formSubmittedAt" DESC,
    s."submissionId"

LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;


CREATE OR REPLACE FUNCTION reports.get_team_request_submissions_summary_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."myRequestsSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports."myRequestsSubmissionSummaryView" s
INNER JOIN forms."formTemplates" ft
    ON ft.id = s."formTemplateId"
WHERE
(
    EXISTS (
        SELECT 1
        FROM "userAccess"."userMappings" um
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        INNER JOIN "userAccess".roles r
            ON r.id = um."roleId"
        WHERE lower(up.email) = lower(p_email)
          AND lower(r.name) = 'admin'
          AND um."isActive" = TRUE
    )

    OR

    s."departmentId" IN (
        SELECT um."departmentId"
        FROM "userAccess"."userMappings" um
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE lower(up.email) = lower(p_email)
          AND um."isActive" = TRUE
    )
)
AND (
      (
        p_form_template_id IS NOT NULL
        AND s."formTemplateId" = p_form_template_id
        AND (
            p_form_template_version IS NULL
            OR s."formTemplateVersion" = p_form_template_version
        )
      )
      OR (
        p_form_template_id IS NULL
        AND ft.status = 'published'
      )
)
AND (
      p_contract_start_date IS NULL
      OR (
            p_contract_end_date IS NULL
            AND s."contractStartDate" = p_contract_start_date
      )
      OR (
            p_contract_end_date IS NOT NULL
            AND s."contractStartDate" >= p_contract_start_date
            AND s."contractEndDate" <= p_contract_end_date
      )
)
AND (
      p_budget_currency IS NULL
      OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
)
AND (
      p_budget_value IS NULL
      OR s."budgetValue" = p_budget_value
)
AND (
      p_organisation_name IS NULL
      OR btrim(p_organisation_name) = ''
      OR s."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
)
AND (
      p_department_name IS NULL
      OR btrim(p_department_name) = ''
      OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
      OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
)
ORDER BY
    s."formSubmittedAt" DESC,
    s."submissionId"
LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;


CREATE OR REPLACE FUNCTION reports.get_approved_request_submissions_summary_by_email(
    p_email VARCHAR,
    p_form_template_id UUID DEFAULT NULL,
    p_form_template_version INT DEFAULT NULL,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."approvedRequestsSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
    SELECT s.*
    FROM reports."approvedRequestsSubmissionSummaryView" s
    INNER JOIN forms."formTemplates" ft
        ON ft.id = s."formTemplateId"
    WHERE lower(s."userEmail") = lower(p_email)
      AND (
            (
                p_form_template_id IS NOT NULL
                AND s."formTemplateId" = p_form_template_id
                AND (
                    p_form_template_version IS NULL
                    OR s."formTemplateVersion" = p_form_template_version
                )
            )
            OR (
                p_form_template_id IS NULL
                AND ft.status = 'published'
            )
      )
      AND (
            p_contract_start_date IS NULL
            OR (
                p_contract_end_date IS NULL
                AND s."contractStartDate" = p_contract_start_date
            )
            OR (
                p_contract_end_date IS NOT NULL
                AND s."contractStartDate" >= p_contract_start_date
                AND s."contractEndDate" <= p_contract_end_date
            )
      )
      AND (
            p_budget_currency IS NULL
            OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
      )
      AND (
            p_budget_value IS NULL
            OR s."budgetValue" = p_budget_value
      )
      AND (
            p_organisation_name IS NULL
            OR btrim(p_organisation_name) = ''
            OR s."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
      )
      AND (
            p_department_name IS NULL
            OR btrim(p_department_name) = ''
            OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
            OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
      )
    ORDER BY
        s."formSubmittedAt" DESC,
        s."submissionId"
    LIMIT p_page_size
    OFFSET ((p_page_number - 1) * p_page_size);
$$;


CREATE OR REPLACE FUNCTION reports.get_esign_initiated_submissions_summary_by_email(
    p_email VARCHAR,
    p_contract_start_date DATE DEFAULT NULL,
    p_contract_end_date DATE DEFAULT NULL,
    p_budget_currency VARCHAR DEFAULT NULL,
    p_budget_value DECIMAL DEFAULT NULL,
    p_organisation_name VARCHAR DEFAULT NULL,
    p_department_name VARCHAR DEFAULT NULL,
    p_page_number INT DEFAULT 1,
    p_page_size INT DEFAULT 20
)
RETURNS SETOF reports."esignInitiatedSubmissionSummaryView"
LANGUAGE sql
STABLE
AS $$
SELECT v.*
FROM reports."esignInitiatedSubmissionSummaryView" v
INNER JOIN forms."formTemplates" ft
    ON ft.id = v."formTemplateId"
WHERE
(
    EXISTS (
        SELECT 1
        FROM "userAccess"."userMappings" um
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        INNER JOIN "userAccess".roles r
            ON r.id = um."roleId"
        WHERE lower(up.email) = lower(p_email)
          AND lower(r.name) = 'admin'
          AND um."isActive" = TRUE
    )

    OR

    lower(v."userEmail") = lower(p_email)
)
AND ft.status = 'published'
AND (
      p_contract_start_date IS NULL
      OR (
            p_contract_end_date IS NULL
            AND v."contractStartDate" = p_contract_start_date
      )
      OR (
            p_contract_end_date IS NOT NULL
            AND v."contractStartDate" >= p_contract_start_date
            AND v."contractEndDate" <= p_contract_end_date
      )
)
AND (
      p_budget_currency IS NULL
      OR lower(btrim(v."budgetCurrency")) = lower(btrim(p_budget_currency))
)
AND (
      p_budget_value IS NULL
      OR v."budgetValue" = p_budget_value
)
AND (
      p_organisation_name IS NULL
      OR btrim(p_organisation_name) = ''
      OR v."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
)
AND (
      p_department_name IS NULL
      OR btrim(p_department_name) = ''
      OR v."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
      OR lower(btrim(v."departmentCode")) = lower(btrim(p_department_name))
)
ORDER BY
    v."formSubmittedAt" DESC,
    v."submissionId"
LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;


CREATE OR REPLACE FUNCTION reports.get_team_requests_by_email(
    p_email VARCHAR
)
RETURNS SETOF reports."myRequestsView"
LANGUAGE sql
STABLE
AS $$
    SELECT v.*
    FROM reports."myRequestsView" v
    WHERE v."departmentId" IN (
        SELECT um."departmentId"
        FROM "userAccess"."userMappings" um
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        WHERE lower(up.email) = lower(p_email)
          AND um."isActive" = TRUE
    );
$$;


--add and update permissions for form builder
UPDATE "userAccess".components
SET
    name = 'View Form Builder Active Tab',
    code = 'view_form_builder_active_tab',
    description = 'View active forms'
WHERE code = 'view_form_builder_published_tab';

UPDATE "userAccess".components
SET
    name = 'View Form Builder Working Tab',
    code = 'view_form_builder_working_tab',
    description = 'View working forms'
WHERE code = 'view_form_builder_draft_tab';

UPDATE "userAccess".components
SET
    name = 'View Form Builder History Tab',
    code = 'view_form_builder_history_tab',
    description = 'View form history'
WHERE code = 'view_form_builder_in_active_tab';

--workflow builder
INSERT INTO "userAccess".components
(
    "moduleId",
    name,
    code,
    description,
    "order"
)
SELECT
    m.id,
    v.name,
    v.code,
    v.description,
    v.ord
FROM "userAccess".modules m
CROSS JOIN (
    VALUES
        ('View Workflow Builder Active Tab', 'view_workflow_builder_active_tab', 'View active workflows', 4),
        ('View Workflow Builder Working Tab', 'view_workflow_builder_working_tab', 'View working workflows', 5),
        ('View Workflow Builder History Tab', 'view_workflow_builder_history_tab', 'View workflow history', 6)
) AS v(name, code, description, ord)
WHERE m.code = 'workflow_builder'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess".components c
      WHERE c.code = v.code
  );

--connector
INSERT INTO "userAccess".components
(
    "moduleId",
    name,
    code,
    description,
    "order"
)
SELECT
    m.id,
    v.name,
    v.code,
    v.description,
    v.ord
FROM "userAccess".modules m
CROSS JOIN (
    VALUES
        ('View Connector All Tab', 'view_connector_all_tab', 'View all connectors', 4),
        ('View Connector Notification Tab', 'view_connector_notification_tab', 'View notification connectors', 5),
        ('View Connector SAP Tab', 'view_connector_sap_tab', 'View SAP connectors', 6),
        ('View Connector Oracle Fusion Tab', 'view_connector_oracle_fusion_tab', 'View Oracle Fusion connectors', 7),
        ('View Connector Intra Tab', 'view_connector_intra_tab', 'View Intra connectors', 8)
) AS v(name, code, description, ord)
WHERE m.code = 'connectors'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess".components c
      WHERE c.code = v.code
  );

-- ============================================================================
-- Migration: Align slaEsclateNotificationSent on approval history
-- Purpose  : V55 converted submissionApprovals / Subset to BOOLEAN; history
--            stayed INTEGER, so approve UPDATE triggers fail with
--            "integer but expression is of type boolean".
-- ============================================================================

BEGIN;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'workflow'
          AND table_name = 'submissionApprovalsHistory'
          AND column_name = 'slaEsclateNotificationSent'
          AND data_type IN ('integer', 'smallint', 'bigint')
    ) THEN
        ALTER TABLE workflow."submissionApprovalsHistory"
        ALTER COLUMN "slaEsclateNotificationSent" DROP DEFAULT;

        ALTER TABLE workflow."submissionApprovalsHistory"
        ALTER COLUMN "slaEsclateNotificationSent"
        TYPE BOOLEAN
        USING (
            CASE
                WHEN "slaEsclateNotificationSent" = 1 THEN TRUE
                ELSE FALSE
            END
        );

        ALTER TABLE workflow."submissionApprovalsHistory"
        ALTER COLUMN "slaEsclateNotificationSent"
        SET DEFAULT FALSE;

        ALTER TABLE workflow."submissionApprovalsHistory"
        ALTER COLUMN "slaEsclateNotificationSent"
        SET NOT NULL;
    END IF;
END $$;

COMMIT;

-- Allow duplicate organisation codes (user-given, validated in app as A–Z max 10).
ALTER TABLE master.organisations
  DROP CONSTRAINT IF EXISTS "organisations_organisationCode_key";

-- Drop contract_id from delegate notification types + seeded templates.
UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{actual_user_name}}", "{{delegate_user_name}}", "{{start_date}}"',
    "updatedAt" = NOW()
WHERE code = 'delegate_user_enabled_always';

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{actual_user_name}}", "{{delegate_user_name}}", "{{start_date}}", "{{end_date}}"',
    "updatedAt" = NOW()
WHERE code = 'delegate_user_enabled_until';

UPDATE notifications."notificationTemplateTypes"
SET "notificationParams" = '"{{actual_user_name}}", "{{disabled_date}}"',
    "updatedAt" = NOW()
WHERE code = 'delegate_user_disabled';

UPDATE notifications."notificationTemplates" AS t
SET
    subject = 'You have been assigned as a permanent delegate for {{actual_user_name}}',
    message = $html$<div><span style="font-size: 14px;">Hello {{delegate_user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your delegate access has been enabled with no end date.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Delegation Details:</span></div><div><span style="font-size: 14px;">Delegating User: {{actual_user_name}}</span></div><div><span style="font-size: 14px;">Effective From: {{start_date}}</span></div><div><span style="font-size: 14px;">Effective Until: Ongoing (no end date set)</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can perform actions on behalf of {{actual_user_name}} according to the permissions and workflow rules configured in the Contract Lifecycle Management system.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">If you have any questions or believe this change was made in error, please contact your system administrator.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$,
    "updatedAt" = NOW()
FROM notifications."notificationTemplateTypes" AS ty
WHERE t."templateTypeId" = ty.id
  AND ty.code = 'delegate_user_enabled_always';

UPDATE notifications."notificationTemplates" AS t
SET
    subject = 'You have been assigned as a delegate for {{actual_user_name}}',
    message = $html$<div><span style="font-size: 14px;">Hello {{delegate_user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your delegate access has been enabled.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Delegation Details:</span></div><div><span style="font-size: 14px;">Delegating User: {{actual_user_name}}</span></div><div><span style="font-size: 14px;">Effective From: {{start_date}}</span></div><div><span style="font-size: 14px;">Effective Until: {{end_date}}</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">During this period, you can perform actions on behalf of {{actual_user_name}} according to the permissions and workflow rules configured in the Contract Lifecycle Management system.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">If you have any questions or believe this change was made in error, please contact your system administrator.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$,
    "updatedAt" = NOW()
FROM notifications."notificationTemplateTypes" AS ty
WHERE t."templateTypeId" = ty.id
  AND ty.code = 'delegate_user_enabled_until';

UPDATE notifications."notificationTemplates" AS t
SET
    subject = 'Your delegate access for {{actual_user_name}} has been removed',
    message = $html$<div><span style="font-size: 14px;">Hello,</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Your delegate access for {{actual_user_name}} has been removed, effective {{disabled_date}}.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You can no longer perform actions on behalf of {{actual_user_name}} in the Contract Lifecycle Management system.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">If you believe this change was made in error, please contact your system administrator.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">Regards,</span></div><div><span style="font-size: 14px;">CLM</span></div>$html$,
    "updatedAt" = NOW()
FROM notifications."notificationTemplateTypes" AS ty
WHERE t."templateTypeId" = ty.id
  AND ty.code = 'delegate_user_disabled';

-- Organisation codes are user-given A–Z (see parseOrganisationCode).
-- V43 lowercased seed codes; restore ACME / TCS / SST to uppercase.
UPDATE master.organisations
SET "organisationCode" = UPPER("organisationCode")
WHERE LOWER("organisationCode") IN ('acme', 'tcs', 'sst');
