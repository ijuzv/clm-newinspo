-- V14__vendor_signature.sql-- Theme: Vendor, signature, invitations-- Original Flyway range: V86 through V92 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V86__vendor_module_update.sql  (Flyway V86)
--------------------------------------------------------------------------------


-- ============================================================
-- Migration 8 - Workflow / RFP / Proposal Updates
-- ============================================================

-- ============================================================
-- 1. Module Prefix Settings
-- ============================================================

ALTER TABLE admin."modulePrefixSettings"
ADD COLUMN IF NOT EXISTS "skipWorkflowApprovals" BOOLEAN DEFAULT FALSE;


-- ============================================================
-- 2. Form Submission Prefix Configuration
-- ============================================================

INSERT INTO admin."modulePrefixSettings"
(
    module,
    "systemPrefix",
    "organizationPrefix",
    "codePart",
    "sequenceCode",
    "timestampFormat",
    "lastGeneratedCode"
)
SELECT
    'formsubmissions',
    'FSB',
    'ACNE',
    'sequence',
    1,
    '0000',
    NULL
WHERE NOT EXISTS (
    SELECT 1
    FROM admin."modulePrefixSettings"
    WHERE module = 'formsubmissions'
);


-- ============================================================
-- 3. Vendor - View Proposals Permission
-- ============================================================

INSERT INTO "userAccess"."rolePermissions"
(
    "roleId",
    "moduleId",
    "componentId"
)
SELECT
    r.id,
    c."moduleId",
    c.id
FROM "userAccess".roles r
CROSS JOIN "userAccess".components c
WHERE r.name = 'Vendor'
  AND c.name = 'View Proposals Page'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess"."rolePermissions" rp
      WHERE rp."roleId" = r.id
        AND rp."moduleId" = c."moduleId"
        AND rp."componentId" = c.id
  );


-- ============================================================
-- 4. RFP Management - Vendor Invited RFP Component
-- ============================================================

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
    'Vendor Invited RFP',
    'view_vendor_invited_rfp',
    'View vendor invited RFPs',
    6
FROM "userAccess".modules m
WHERE m.name = 'RFP Management'
  AND NOT EXISTS (
      SELECT 1
      FROM "userAccess".components c
      WHERE c."moduleId" = m.id
        AND c.code = 'view_vendor_invited_rfp'
  );


-- ============================================================
-- 5. Submission Approvals
-- ============================================================

ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "isCompleteStep" BOOLEAN DEFAULT FALSE;


-- ============================================================
-- 6. Submission Approvals Subset
-- ============================================================

ALTER TABLE workflow."submissionApprovalsSubset"
ADD COLUMN IF NOT EXISTS "isCompleteStep" BOOLEAN DEFAULT FALSE;


-- ============================================================
-- 7. Submission Approvals History
-- ============================================================

ALTER TABLE workflow."submissionApprovalsHistory"
ADD COLUMN IF NOT EXISTS "formTypeId" UUID;

ALTER TABLE workflow."submissionApprovalsHistory"
ADD COLUMN IF NOT EXISTS "rfpSubmissionId" UUID;

ALTER TABLE workflow."submissionApprovalsHistory"
ADD COLUMN IF NOT EXISTS "proposalSubmissionId" UUID;

ALTER TABLE workflow."submissionApprovalsHistory"
ADD COLUMN IF NOT EXISTS "isCompleteStep" BOOLEAN DEFAULT FALSE;


-- ============================================================
-- 8. Foreign Keys - Submission Approvals History
-- ============================================================

DO $$
BEGIN

    -- RFP Submission FK
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_submission_approvals_history_rfp_submission'
    ) THEN

        ALTER TABLE workflow."submissionApprovalsHistory"
        ADD CONSTRAINT "fk_submission_approvals_history_rfp_submission"
        FOREIGN KEY ("rfpSubmissionId")
        REFERENCES forms."rfpSubmissions"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;


    -- Proposal Submission FK
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_submission_approvals_history_proposal_submission'
    ) THEN

        ALTER TABLE workflow."submissionApprovalsHistory"
        ADD CONSTRAINT "fk_submission_approvals_history_proposal_submission"
        FOREIGN KEY ("proposalSubmissionId")
        REFERENCES forms."proposalSubmissions"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;

END $$;


-- ============================================================
-- 9. Indexes - Submission Approvals History
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_submission_approvals_history_rfp_submission
ON workflow."submissionApprovalsHistory" ("rfpSubmissionId");

CREATE INDEX IF NOT EXISTS idx_submission_approvals_history_proposal_submission
ON workflow."submissionApprovalsHistory" ("proposalSubmissionId");

CREATE INDEX IF NOT EXISTS idx_submission_approvals_history_form_type
ON workflow."submissionApprovalsHistory" ("formTypeId");

--------------------------------------------------------------------------------
-- ORIGINAL: V87__module_settings_vendor_onboard.sql  (Flyway V87)
--------------------------------------------------------------------------------

-- ============================================================================
-- Module settings, vendor onboard, geo seed, upcoming contract status.
-- ============================================================================

BEGIN;

-- ============================================================
-- user_account_type enum + userProfiles.userAccountType
-- ponytail: DEFAULT internal backfills all existing rows on ADD COLUMN
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'user_account_type'
          AND n.nspname = 'master'
    ) THEN
        CREATE TYPE master.user_account_type AS ENUM (
            'internal',
            'external'
        );
    END IF;
END
$$;

ALTER TABLE "userAccess"."userProfiles"
    ADD COLUMN IF NOT EXISTS "userAccountType" master.user_account_type NOT NULL DEFAULT 'internal';

-- ============================================================
-- organisations.linkedUserProfileId → userProfiles
-- ============================================================

ALTER TABLE master.organisations
    ADD COLUMN IF NOT EXISTS "linkedUserProfileId" UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_organisations_linked_user_profile'
    ) THEN
        ALTER TABLE master.organisations
            ADD CONSTRAINT fk_organisations_linked_user_profile
            FOREIGN KEY ("linkedUserProfileId")
            REFERENCES "userAccess"."userProfiles"(id)
            ON UPDATE CASCADE
            ON DELETE RESTRICT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_organisations_linked_user_profile
    ON master.organisations ("linkedUserProfileId");

-- ============================================================
-- Module prefix seeds: evaluation, contract_repository
-- ============================================================

INSERT INTO admin."modulePrefixSettings"
(
    module,
    "systemPrefix",
    "organizationPrefix",
    "codePart",
    "sequenceStart",
    "sequenceCode",
    "timestampFormat",
    "lastGeneratedCode",
    "isActive"
)
SELECT
    v.module,
    v."systemPrefix",
    v."organizationPrefix",
    v."codePart",
    v."sequenceStart",
    v."sequenceCode",
    v."timestampFormat",
    v."lastGeneratedCode",
    TRUE
FROM (
    VALUES
        (
            'evaluation',
            'EVA',
            'ACNE',
            'sequence'::admin.code_part,
            1,
            '0000',
            'YYYYMMDD',
            NULL::varchar
        ),
        (
            'contract_repository',
            'CTRREP',
            'ACNE',
            'sequence'::admin.code_part,
            1,
            '0000',
            'YYYYMMDD',
            NULL::varchar
        )
) AS v(
    module,
    "systemPrefix",
    "organizationPrefix",
    "codePart",
    "sequenceStart",
    "sequenceCode",
    "timestampFormat",
    "lastGeneratedCode"
)
WHERE NOT EXISTS (
    SELECT 1
    FROM admin."modulePrefixSettings" m
    WHERE m.module = v.module
);

-- ============================================================
-- Vendor notification types + default templates
-- ============================================================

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
    'Vendor Onboard',
    'vendor_onboard',
    'Sent when a vendor organisation is created with login credentials.',
    '"{{user_name}}", "{{email}}", "{{password}}", "{{login_link}}", "{{organisation_name}}"',
    TRUE
),
(
    'Vendor Invite',
    'vendor_invite',
    'Future: invite vendor to an RFP.',
    '"{{user_name}}", "{{email}}", "{{login_link}}", "{{organisation_name}}", "{{rfp_title}}"',
    TRUE
),
(
    'Vendor Clarification',
    'vendor_clarification',
    'Future: vendor clarification request.',
    '"{{user_name}}", "{{email}}", "{{login_link}}", "{{organisation_name}}", "{{clarification_subject}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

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
        'vendor_onboard',
        'Vendor Onboard Template',
        'Welcome to CLM — your vendor login',
        $html$
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#111;">
  <p>Dear {{user_name}},</p>
  <p>Your vendor account for <strong>{{organisation_name}}</strong> has been successfully created.</p>
  <p><strong>Account Details</strong></p>
  <ul>
    <li><strong>Email:</strong> <a href="mailto:{{email}}">{{email}}</a></li>
    <li><strong>Password:</strong> {{password}}</li>
  </ul>
  <p>You can sign in to your account using the button below:</p>
  <p><a href="{{login_link}}">Sign in</a></p>
  <p>Regards,<br><strong>CLM Team</strong></p>
</div>
$html$
    ),
    (
        'vendor_invite',
        'Vendor Invite Template',
        'RFP invitation — {{rfp_title}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">You are invited to respond to {{rfp_title}} for {{organisation_name}}.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;"><a href="{{login_link}}">Sign in</a></span></div>$html$
    ),
    (
        'vendor_clarification',
        'Vendor Clarification Template',
        'Clarification request — {{clarification_subject}}',
        $html$<div><span style="font-size: 14px;">Dear {{user_name}},</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;">A clarification is requested regarding {{clarification_subject}} for {{organisation_name}}.</span></div><div><span style="font-size: 14px;"><br></span></div><div><span style="font-size: 14px;"><a href="{{login_link}}">Sign in</a></span></div>$html$
    )
) AS s(code, name, subject, message)
INNER JOIN notifications."notificationTemplateTypes" t
    ON t.code = s.code
WHERE NOT EXISTS (
    SELECT 1
    FROM notifications."notificationTemplates" nt
    WHERE nt."templateTypeId" = t.id
      AND nt."isDefault" = TRUE
);

-- ============================================================
-- Seed sample countries / states / cities for vendor address dropdowns.
-- Idempotent: skips rows that already exist by code (or country+name for cities).
-- ============================================================

DO $$
DECLARE
    v_actor UUID;
    v_in_id UUID;
    v_ae_id UUID;
    v_us_id UUID;
    v_au_id UUID;
    v_tn_id UUID;
    v_ka_id UUID;
    v_mh_id UUID;
    v_du_id UUID;
    v_az_id UUID;
    v_ca_id UUID;
    v_ny_id UUID;
    v_nsw_id UUID;
    v_vic_id UUID;
BEGIN
    SELECT id INTO v_actor
    FROM "userAccess"."userProfiles"
    WHERE email = 'admin@sstcloud.com.au'
    LIMIT 1;

    IF v_actor IS NULL THEN
        SELECT id INTO v_actor
        FROM "userAccess"."userProfiles"
        ORDER BY "createdAt" ASC
        LIMIT 1;
    END IF;

    IF v_actor IS NULL THEN
        RAISE EXCEPTION 'No userProfiles row available to seed geo master data';
    END IF;

    -- ---------- Countries ----------
    INSERT INTO master.countries (code, name, iso3, "isActive", "createdBy", "updatedBy")
    SELECT 'IN', 'India', 'IND', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (SELECT 1 FROM master.countries WHERE code = 'IN');

    INSERT INTO master.countries (code, name, iso3, "isActive", "createdBy", "updatedBy")
    SELECT 'AE', 'United Arab Emirates', 'ARE', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (SELECT 1 FROM master.countries WHERE code = 'AE');

    INSERT INTO master.countries (code, name, iso3, "isActive", "createdBy", "updatedBy")
    SELECT 'US', 'United States', 'USA', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (SELECT 1 FROM master.countries WHERE code = 'US');

    INSERT INTO master.countries (code, name, iso3, "isActive", "createdBy", "updatedBy")
    SELECT 'AU', 'Australia', 'AUS', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (SELECT 1 FROM master.countries WHERE code = 'AU');

    SELECT id INTO v_in_id FROM master.countries WHERE code = 'IN';
    SELECT id INTO v_ae_id FROM master.countries WHERE code = 'AE';
    SELECT id INTO v_us_id FROM master.countries WHERE code = 'US';
    SELECT id INTO v_au_id FROM master.countries WHERE code = 'AU';

    -- ---------- States (India) ----------
    INSERT INTO master.states ("countryId", code, name, "isActive", "createdBy", "updatedBy")
    SELECT v_in_id, 'TN', 'Tamil Nadu', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.states WHERE "countryId" = v_in_id AND code = 'TN'
    );

    INSERT INTO master.states ("countryId", code, name, "isActive", "createdBy", "updatedBy")
    SELECT v_in_id, 'KA', 'Karnataka', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.states WHERE "countryId" = v_in_id AND code = 'KA'
    );

    INSERT INTO master.states ("countryId", code, name, "isActive", "createdBy", "updatedBy")
    SELECT v_in_id, 'MH', 'Maharashtra', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.states WHERE "countryId" = v_in_id AND code = 'MH'
    );

    -- ---------- States (UAE) ----------
    INSERT INTO master.states ("countryId", code, name, "isActive", "createdBy", "updatedBy")
    SELECT v_ae_id, 'DU', 'Dubai', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.states WHERE "countryId" = v_ae_id AND code = 'DU'
    );

    INSERT INTO master.states ("countryId", code, name, "isActive", "createdBy", "updatedBy")
    SELECT v_ae_id, 'AZ', 'Abu Dhabi', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.states WHERE "countryId" = v_ae_id AND code = 'AZ'
    );

    -- ---------- States (US) ----------
    INSERT INTO master.states ("countryId", code, name, "isActive", "createdBy", "updatedBy")
    SELECT v_us_id, 'CA', 'California', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.states WHERE "countryId" = v_us_id AND code = 'CA'
    );

    INSERT INTO master.states ("countryId", code, name, "isActive", "createdBy", "updatedBy")
    SELECT v_us_id, 'NY', 'New York', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.states WHERE "countryId" = v_us_id AND code = 'NY'
    );

    -- ---------- States (Australia) ----------
    INSERT INTO master.states ("countryId", code, name, "isActive", "createdBy", "updatedBy")
    SELECT v_au_id, 'NSW', 'New South Wales', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.states WHERE "countryId" = v_au_id AND code = 'NSW'
    );

    INSERT INTO master.states ("countryId", code, name, "isActive", "createdBy", "updatedBy")
    SELECT v_au_id, 'VIC', 'Victoria', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.states WHERE "countryId" = v_au_id AND code = 'VIC'
    );

    SELECT id INTO v_tn_id FROM master.states WHERE "countryId" = v_in_id AND code = 'TN';
    SELECT id INTO v_ka_id FROM master.states WHERE "countryId" = v_in_id AND code = 'KA';
    SELECT id INTO v_mh_id FROM master.states WHERE "countryId" = v_in_id AND code = 'MH';
    SELECT id INTO v_du_id FROM master.states WHERE "countryId" = v_ae_id AND code = 'DU';
    SELECT id INTO v_az_id FROM master.states WHERE "countryId" = v_ae_id AND code = 'AZ';
    SELECT id INTO v_ca_id FROM master.states WHERE "countryId" = v_us_id AND code = 'CA';
    SELECT id INTO v_ny_id FROM master.states WHERE "countryId" = v_us_id AND code = 'NY';
    SELECT id INTO v_nsw_id FROM master.states WHERE "countryId" = v_au_id AND code = 'NSW';
    SELECT id INTO v_vic_id FROM master.states WHERE "countryId" = v_au_id AND code = 'VIC';

    -- ---------- Cities (India) ----------
    INSERT INTO master.cities ("stateId", "countryId", name, code, "isActive", "createdBy", "updatedBy")
    SELECT v_tn_id, v_in_id, 'Chennai', 'MAA', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.cities c
        WHERE c."countryId" = v_in_id AND c."stateId" = v_tn_id AND c.name = 'Chennai'
    );

    INSERT INTO master.cities ("stateId", "countryId", name, code, "isActive", "createdBy", "updatedBy")
    SELECT v_tn_id, v_in_id, 'Coimbatore', 'CJB', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.cities c
        WHERE c."countryId" = v_in_id AND c."stateId" = v_tn_id AND c.name = 'Coimbatore'
    );

    INSERT INTO master.cities ("stateId", "countryId", name, code, "isActive", "createdBy", "updatedBy")
    SELECT v_ka_id, v_in_id, 'Bengaluru', 'BLR', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.cities c
        WHERE c."countryId" = v_in_id AND c."stateId" = v_ka_id AND c.name = 'Bengaluru'
    );

    INSERT INTO master.cities ("stateId", "countryId", name, code, "isActive", "createdBy", "updatedBy")
    SELECT v_mh_id, v_in_id, 'Mumbai', 'BOM', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.cities c
        WHERE c."countryId" = v_in_id AND c."stateId" = v_mh_id AND c.name = 'Mumbai'
    );

    INSERT INTO master.cities ("stateId", "countryId", name, code, "isActive", "createdBy", "updatedBy")
    SELECT v_mh_id, v_in_id, 'Pune', 'PNQ', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.cities c
        WHERE c."countryId" = v_in_id AND c."stateId" = v_mh_id AND c.name = 'Pune'
    );

    -- ---------- Cities (UAE) ----------
    INSERT INTO master.cities ("stateId", "countryId", name, code, "isActive", "createdBy", "updatedBy")
    SELECT v_du_id, v_ae_id, 'Dubai', 'DXB', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.cities c
        WHERE c."countryId" = v_ae_id AND c."stateId" = v_du_id AND c.name = 'Dubai'
    );

    INSERT INTO master.cities ("stateId", "countryId", name, code, "isActive", "createdBy", "updatedBy")
    SELECT v_az_id, v_ae_id, 'Abu Dhabi', 'AUH', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.cities c
        WHERE c."countryId" = v_ae_id AND c."stateId" = v_az_id AND c.name = 'Abu Dhabi'
    );

    -- ---------- Cities (US) ----------
    INSERT INTO master.cities ("stateId", "countryId", name, code, "isActive", "createdBy", "updatedBy")
    SELECT v_ca_id, v_us_id, 'San Francisco', 'SFO', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.cities c
        WHERE c."countryId" = v_us_id AND c."stateId" = v_ca_id AND c.name = 'San Francisco'
    );

    INSERT INTO master.cities ("stateId", "countryId", name, code, "isActive", "createdBy", "updatedBy")
    SELECT v_ca_id, v_us_id, 'Los Angeles', 'LAX', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.cities c
        WHERE c."countryId" = v_us_id AND c."stateId" = v_ca_id AND c.name = 'Los Angeles'
    );

    INSERT INTO master.cities ("stateId", "countryId", name, code, "isActive", "createdBy", "updatedBy")
    SELECT v_ny_id, v_us_id, 'New York City', 'NYC', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.cities c
        WHERE c."countryId" = v_us_id AND c."stateId" = v_ny_id AND c.name = 'New York City'
    );

    -- ---------- Cities (Australia) ----------
    INSERT INTO master.cities ("stateId", "countryId", name, code, "isActive", "createdBy", "updatedBy")
    SELECT v_nsw_id, v_au_id, 'Sydney', 'SYD', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.cities c
        WHERE c."countryId" = v_au_id AND c."stateId" = v_nsw_id AND c.name = 'Sydney'
    );

    INSERT INTO master.cities ("stateId", "countryId", name, code, "isActive", "createdBy", "updatedBy")
    SELECT v_vic_id, v_au_id, 'Melbourne', 'MEL', TRUE, v_actor, v_actor
    WHERE NOT EXISTS (
        SELECT 1 FROM master.cities c
        WHERE c."countryId" = v_au_id AND c."stateId" = v_vic_id AND c.name = 'Melbourne'
    );
END
$$;

ALTER TABLE contracts."contractDetails"
    DROP COLUMN IF EXISTS "isUpcoming";

COMMIT;

-- Outside the transaction: ADD VALUE cannot run inside a transaction on older PG.
ALTER TYPE contracts.contract_status
    ADD VALUE IF NOT EXISTS 'upcoming';

--------------------------------------------------------------------------------
-- ORIGINAL: V88__signature_schema.sql  (Flyway V88)
--------------------------------------------------------------------------------

-- E-sign connectors: rename docuseal schema → signature, vendor-neutral envelope columns.

CREATE SCHEMA IF NOT EXISTS signature;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'docuseal'
      AND table_name = 'contractSignatures'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'signature'
      AND table_name = 'contractSignatures'
  ) THEN
    ALTER TABLE docuseal."contractSignatures" SET SCHEMA signature;
  END IF;
END $$;

ALTER TABLE signature."contractSignatures"
  ADD COLUMN IF NOT EXISTS "provider" text,
  ADD COLUMN IF NOT EXISTS "connectorId" text;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'signature'
      AND table_name = 'contractSignatures'
      AND column_name = 'docusealSubmissionId'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'signature'
      AND table_name = 'contractSignatures'
      AND column_name = 'envelopeId'
  ) THEN
    ALTER TABLE signature."contractSignatures"
      RENAME COLUMN "docusealSubmissionId" TO "envelopeId";
  END IF;
END $$;

UPDATE signature."contractSignatures"
SET "provider" = 'docuseal'
WHERE "provider" IS NULL;

CREATE INDEX IF NOT EXISTS "contractSignatures_connectorId_idx"
  ON signature."contractSignatures" ("connectorId");

CREATE INDEX IF NOT EXISTS "contractSignatures_provider_idx"
  ON signature."contractSignatures" ("provider");

CREATE UNIQUE INDEX IF NOT EXISTS "Connector_default_per_esign_category_uidx"
  ON public."Connector" (category)
  WHERE category = 'esign' AND "isDefault" = true AND "isActive" = true;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'docuseal')
     AND NOT EXISTS (
       SELECT 1 FROM information_schema.tables WHERE table_schema = 'docuseal'
     ) THEN
    DROP SCHEMA docuseal;
  END IF;
END $$;

--------------------------------------------------------------------------------
-- ORIGINAL: V89__proposal_submission_responses_and_rfp_cron_seed.sql  (Flyway V89)
--------------------------------------------------------------------------------

-- ============================================================================
-- Proposal submission responses.
-- ============================================================================

CREATE TABLE IF NOT EXISTS forms."proposalSubmissionResponses"
(
    id                  UUID DEFAULT uuidv7() NOT NULL,
    "proposalSubmissionId" UUID NOT NULL,
    "fieldId"           UUID NOT NULL,
    "optionValueRef"    UUID NULL,
    "valueText"         TEXT NULL,
    "valueNum"          FLOAT8 NULL,
    "valueBool"         BOOLEAN NULL,
    "valueDate"         DATE NULL,
    "valueTs"           TIMESTAMP NULL,
    "dateFrom"          DATE NULL,
    "dateTo"            DATE NULL,
    "dialCode"          VARCHAR(5) NULL,
    "phoneNumber"       VARCHAR(20) NULL,
    "currencyCode"      VARCHAR(3) NULL,
    "createdAt"         TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    "updatedAt"         TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    "createdBy"         UUID NULL,
    "updatedBy"         UUID NULL,
    "valueAttachmentId" UUID NULL,
    "lookupOptionRef"   UUID NULL,

    CONSTRAINT "proposalSubmissionResponses_pkey"
        PRIMARY KEY (id),

    CONSTRAINT "uq_proposal_submission_field"
        UNIQUE ("proposalSubmissionId", "fieldId")
);

CREATE INDEX IF NOT EXISTS idx_proposal_submission_responses_field
ON forms."proposalSubmissionResponses" ("fieldId");

CREATE INDEX IF NOT EXISTS idx_proposal_submission_responses_lookup_option
ON forms."proposalSubmissionResponses" ("lookupOptionRef");

CREATE INDEX IF NOT EXISTS idx_proposal_submission_responses_option
ON forms."proposalSubmissionResponses" ("optionValueRef");

CREATE INDEX IF NOT EXISTS idx_proposal_submission_responses_submission
ON forms."proposalSubmissionResponses" ("proposalSubmissionId");

CREATE INDEX IF NOT EXISTS idx_proposal_submission_responses_value_attachment
ON forms."proposalSubmissionResponses" ("valueAttachmentId");

CREATE INDEX IF NOT EXISTS idx_proposal_submission_responses_created_by
ON forms."proposalSubmissionResponses" ("createdBy");

CREATE INDEX IF NOT EXISTS idx_proposal_submission_responses_updated_by
ON forms."proposalSubmissionResponses" ("updatedBy");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_proposal_submission_responses_created_by'
    ) THEN
        ALTER TABLE forms."proposalSubmissionResponses"
        ADD CONSTRAINT "fk_proposal_submission_responses_created_by"
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_proposal_submission_responses_field_id'
    ) THEN
        ALTER TABLE forms."proposalSubmissionResponses"
        ADD CONSTRAINT "fk_proposal_submission_responses_field_id"
        FOREIGN KEY ("fieldId")
        REFERENCES forms."formFields"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_proposal_submission_responses_option_id'
    ) THEN
        ALTER TABLE forms."proposalSubmissionResponses"
        ADD CONSTRAINT "fk_proposal_submission_responses_option_id"
        FOREIGN KEY ("optionValueRef")
        REFERENCES forms."formFieldInputOptions"(id)
        ON DELETE SET NULL
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_proposal_submission_responses_submission_id'
    ) THEN
        ALTER TABLE forms."proposalSubmissionResponses"
        ADD CONSTRAINT "fk_proposal_submission_responses_submission_id"
        FOREIGN KEY ("proposalSubmissionId")
        REFERENCES forms."proposalSubmissions"(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_proposal_submission_responses_updated_by'
    ) THEN
        ALTER TABLE forms."proposalSubmissionResponses"
        ADD CONSTRAINT "fk_proposal_submission_responses_updated_by"
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_proposal_submission_responses_value_attachment'
    ) THEN
        ALTER TABLE forms."proposalSubmissionResponses"
        ADD CONSTRAINT "fk_proposal_submission_responses_value_attachment"
        FOREIGN KEY ("valueAttachmentId")
        REFERENCES forms."fileAttachments"(id)
        ON DELETE SET NULL
        ON UPDATE CASCADE;
    END IF;
END $$;

DROP TRIGGER IF EXISTS "trg_proposalSubmissionResponses_audit"
ON forms."proposalSubmissionResponses";

CREATE TRIGGER "trg_proposalSubmissionResponses_audit"
AFTER DELETE OR UPDATE
ON forms."proposalSubmissionResponses"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();

--------------------------------------------------------------------------------
-- ORIGINAL: V90__vendor_invitation_pending.sql  (Flyway V90)
--------------------------------------------------------------------------------

-- Vendor invitation pending, user account type, org link, upcoming contract status.
-- Idempotent so a partial V87 apply is safe to complete here.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'user_account_type'
          AND n.nspname = 'master'
    ) THEN
        CREATE TYPE master.user_account_type AS ENUM (
            'internal',
            'external'
        );
    END IF;
END
$$;

ALTER TABLE "userAccess"."userProfiles"
    ADD COLUMN IF NOT EXISTS "userAccountType" master.user_account_type NOT NULL DEFAULT 'internal';

ALTER TABLE master.organisations
    ADD COLUMN IF NOT EXISTS "linkedUserProfileId" UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_organisations_linked_user_profile'
    ) THEN
        ALTER TABLE master.organisations
            ADD CONSTRAINT fk_organisations_linked_user_profile
            FOREIGN KEY ("linkedUserProfileId")
            REFERENCES "userAccess"."userProfiles"(id)
            ON UPDATE CASCADE
            ON DELETE RESTRICT;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_organisations_linked_user_profile
    ON master.organisations ("linkedUserProfileId");

ALTER TYPE forms.vendor_invitation_status
    ADD VALUE IF NOT EXISTS 'pending';

ALTER TYPE contracts.contract_status
    ADD VALUE IF NOT EXISTS 'upcoming';

--------------------------------------------------------------------------------
-- ORIGINAL: V91__workflow_history_referback_issue_fix.sql  (Flyway V91)
--------------------------------------------------------------------------------

-- DROP FUNCTION workflow.get_submission_approval_history_old(uuid);

CREATE OR REPLACE FUNCTION workflow.get_submission_approval_history_old(p_submission_id uuid)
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
            case when x."delegateUserId" is not null then concat(x."userName",' onbehalf ',x."onbehalfName")
            else x."userName" end "userName",
            case when x."delegateUserId" is not null then concat(x."userEmail",' onbehalf ',x."onbehalfEmail")
            else x."userEmail" end "userEmail",
            x."updatedAt",
            x."Department",
            case when x.status in ('witness esign-initiated','witness esign-completed') then 'Witness' 
			when x."delegateUserId" is not null then 'Delegated'
			else x."Role" end "Role",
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
            x."workflowLevelId",
			x."delegateUserId",
			x."onbehalfEmail",
			x."onbehalfName" 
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
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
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
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName"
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
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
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
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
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
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN a."esignCompletedAt"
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
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName"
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
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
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
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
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
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName"
            FROM workflow."submissionApprovalsHistory" a
            LEFT JOIN workflow."submissionApprovalsSubset" b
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
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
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
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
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
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN a."esignCompletedAt"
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
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName"
            FROM workflow."submissionApprovalsHistory" a
            LEFT JOIN workflow."submissionApprovalsSubset" b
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
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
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


-- DROP FUNCTION workflow.get_submission_approval_history(uuid);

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
            case 
	        when x."delegateUserId" is not null then concat(x."userName",' onbehalf ',x."onbehalfName")
            when x."isCompleteStep" is true then concat(x."userName",' Acted As Admin')
            else x."userName" end "userName",
            case when x."delegateUserId" is not null then concat(x."userEmail",' onbehalf ',x."onbehalfEmail")
            else x."userEmail" end "userEmail",
            x."updatedAt",
            x."Department",
            case when x.status in ('witness esign-initiated','witness esign-completed') then 'Witness' 
			when x."delegateUserId" is not null then 'Delegated'
			else x."Role" end "Role",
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
            x."workflowLevelId",
			x."delegateUserId",
			x."onbehalfEmail",
			x."onbehalfName",
			x."isCompleteStep"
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
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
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
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName",
				a."isCompleteStep"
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
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'approval'
              -- AND a."groupApprovalResolution" = 'anyone'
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
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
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
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN a."esignCompletedAt"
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
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName",
				a."isCompleteStep"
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
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'approval'
              -- AND a."groupApprovalResolution" = 'anyone'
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
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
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
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName",
				a."isCompleteStep"
            FROM workflow."submissionApprovalsHistory" a
            LEFT JOIN workflow."submissionApprovalsSubset" b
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
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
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
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN 'esign-completed'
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
                         AND a."witnessSignInitiatedAt" IS NULL
						 AND a."esignCompletedAt" is not null
                    THEN a."esignCompletedAt"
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
                a."workflowLevelId",
				a."delegateUserId",
				up.email as "onbehalfEmail",
				CONCAT_WS(' ', up."firstName", up."lastName") AS "onbehalfName",
				a."isCompleteStep"
            FROM workflow."submissionApprovalsHistory" a
            LEFT JOIN workflow."submissionApprovalsSubset" b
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
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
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


-- DROP FUNCTION forms.get_submission_audit_history_old(uuid);

CREATE OR REPLACE FUNCTION forms.get_submission_audit_history_old(p_source_id uuid)
 RETURNS TABLE("sourceId" uuid, status character varying, "userName" character varying, "userEmail" character varying, "updatedAt" timestamp with time zone, "Department" character varying, "Role" character varying, "Vendor" character varying)
 LANGUAGE sql
 STABLE
AS $function$

WITH history AS
(
    SELECT
        a."sourceId",

        CASE
            WHEN LAG(a.status) OVER
            (
                PARTITION BY a."sourceId"
                ORDER BY a."updatedAt"
            ) IN ('draft','submitted')
             AND a.status = 'pending'
            THEN 'initiated'

            WHEN LAG(a.status) OVER
            (
                PARTITION BY a."sourceId"
                ORDER BY a."updatedAt"
            ) = 'referback'
             AND a.status = 'pending'
            THEN 'reinitiated'

            ELSE a.status
        END AS status,

        a."userName",
        a."userEmail",
        a."updatedAt",
        d.name AS "Department",
        ''::varchar AS "Role",
        o."organisationName" AS "Vendor"

    FROM forms."formSubmissionsHistory" a

    INNER JOIN "userAccess".departments d
        ON d.id = a."departmentId"

    INNER JOIN master.organisations o
        ON o.id = a."vendorId"

    WHERE a."sourceId" = p_source_id
),

filtered AS
(
    SELECT *
    FROM history
    WHERE status NOT IN
    (
        'submitted',
        'pending',
        'referback',
        'esign-initiated',
        'rejected'
    )
),

deduped AS
(
    SELECT
        h.*,

        LAG(status) OVER
        (
            PARTITION BY "sourceId"
            ORDER BY "updatedAt"
        ) AS prev_status,

        LAG("userEmail") OVER
        (
            PARTITION BY "sourceId"
            ORDER BY "updatedAt"
        ) AS prev_user_email

    FROM filtered h
)

SELECT
    "sourceId",
    status,

    CASE
        WHEN status IN ('completed','executed')
        THEN ''
        ELSE "userName"
    END AS "userName",

    CASE
        WHEN status IN ('completed','executed')
        THEN ''
        ELSE "userEmail"
    END AS "userEmail",

    "updatedAt",
    "Department",
    "Role",
    "Vendor"

FROM deduped
WHERE NOT
(
    status = prev_status
    AND "userEmail" IS NOT DISTINCT FROM prev_user_email
)
ORDER BY
    "updatedAt";

$function$
;


DROP FUNCTION forms.get_submission_audit_history(uuid);

CREATE OR REPLACE FUNCTION forms.get_submission_audit_history(p_source_id uuid)
 RETURNS TABLE("sourceId" uuid, status character varying, "userName" character varying, "userEmail" character varying, "updatedAt" timestamp without time zone, "Department" character varying, "Role" character varying, "Vendor" character varying)
 LANGUAGE sql
AS $function$
  
    WITH history AS
    (
        SELECT
            a."sourceId",

            CASE
                WHEN LAG(a.status) OVER
                (
                    PARTITION BY a."sourceId"
                    ORDER BY a."updatedAt"
                ) IN ('draft', 'submitted')
                AND a.status = 'pending'
                THEN 'initiated'

                WHEN LAG(a.status) OVER
                (
                    PARTITION BY a."sourceId"
                    ORDER BY a."updatedAt"
                ) = 'referback'
                AND a.status = 'pending'
                THEN 'reinitiated'

                ELSE a.status
            END AS status,

            a."userName",
            a."userEmail",
            a."updatedAt",
            d.name AS "Department",
            ''::varchar AS "Role",
            o."organisationName" AS "Vendor"

        FROM forms."formSubmissionsHistory" a

        INNER JOIN "userAccess".departments d
            ON d.id = a."departmentId"

        INNER JOIN master.organisations o
            ON o.id = a."vendorId"

        WHERE a."sourceId" = p_source_id
    ),

    filtered AS
    (
        SELECT h.*
        FROM history h
        WHERE h.status NOT IN
        (
            'submitted',
            'pending',
            'esign-initiated',
            'rejected'
        )
    ),

    deduped AS
    (
        SELECT
            h.*,

            LAG(h.status) OVER
            (
                PARTITION BY h."sourceId"
                ORDER BY h."updatedAt"
            ) AS prev_status,

            LAG(h."userEmail") OVER
            (
                PARTITION BY h."sourceId"
                ORDER BY h."updatedAt"
            ) AS prev_user_email

        FROM filtered h
    )

    SELECT
        d."sourceId",
        d.status,

        CASE
            WHEN d.status IN ('completed', 'executed')
            THEN ''
            ELSE d."userName"
        END AS "userName",

        CASE
            WHEN d.status IN ('completed', 'executed')
            THEN ''
            ELSE d."userEmail"
        END AS "userEmail",

        d."updatedAt",
        d."Department",
        d."Role",
        d."Vendor"

    FROM deduped d

    WHERE NOT
    (
        d.status = d.prev_status
        AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
    )

    AND d.status NOT IN ('referback')

    ORDER BY d."updatedAt";

$function$
;


ALTER TABLE forms."rfpSubmissions"
ADD COLUMN "isWorkflowApprovalMapped" BOOLEAN NOT NULL DEFAULT FALSE;

--------------------------------------------------------------------------------
-- ORIGINAL: V92__esign_hosted_and_one_active.sql  (Flyway V92)
--------------------------------------------------------------------------------

-- E-sign: SST hosted credentials flag + at most one active e-sign connector.
-- Replaces unique-on-isDefault for category esign.

ALTER TABLE public."Connector"
  ADD COLUMN IF NOT EXISTS "useHostedCredentials" BOOLEAN NOT NULL DEFAULT FALSE;

-- Keep a single active e-sign row before the unique index.
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY "updatedAt" DESC) AS rn
  FROM public."Connector"
  WHERE category = 'esign' AND "isActive" = TRUE
)
UPDATE public."Connector" AS c
SET "isActive" = FALSE
FROM ranked AS r
WHERE c.id = r.id AND r.rn > 1;

DROP INDEX IF EXISTS public."Connector_default_per_esign_category_uidx";

CREATE UNIQUE INDEX IF NOT EXISTS "Connector_active_per_esign_category_uidx"
  ON public."Connector" (category)
  WHERE category = 'esign' AND "isActive" = TRUE;
