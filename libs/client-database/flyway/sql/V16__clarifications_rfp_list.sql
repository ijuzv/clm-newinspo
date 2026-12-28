-- V16__clarifications_rfp_list.sql-- Theme: Clarifications, list pages, RFP history, notif types-- Original Flyway range: V101 through V106 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V101__vendor_clarifications.sql  (Flyway V101)
--------------------------------------------------------------------------------

-- ============================================================================
-- RFP vendor questions (vendor Q&A against an RFP)
-- ============================================================================

CREATE TABLE IF NOT EXISTS forms."rfpVendorQuestions"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    "vendorId" UUID,
    "rfpSubmissionId" UUID,
    "questionText" TEXT,
    "questionOrder" INT,
    "rfpRequesterId" UUID,
    "responseText" TEXT,

    "isActive" BOOLEAN DEFAULT TRUE,

    "createdBy" UUID,
    "updatedBy" UUID,
    "createdAt" TIMESTAMPTZ DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT "rfpVendorQuestions_pkey"
        PRIMARY KEY (id)
);

ALTER TABLE forms."rfpVendorQuestions"
    ADD CONSTRAINT fk_rfp_vendor_questions_vendor
    FOREIGN KEY ("vendorId")
    REFERENCES master.organisations(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

ALTER TABLE forms."rfpVendorQuestions"
    ADD CONSTRAINT fk_rfp_vendor_questions_rfp
    FOREIGN KEY ("rfpSubmissionId")
    REFERENCES forms."rfpSubmissions"(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE;

ALTER TABLE forms."rfpVendorQuestions"
    ADD CONSTRAINT fk_rfp_vendor_questions_requester
    FOREIGN KEY ("rfpRequesterId")
    REFERENCES "userAccess"."userProfiles"(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

ALTER TABLE forms."rfpVendorQuestions"
    ADD CONSTRAINT fk_rfp_vendor_questions_created_by
    FOREIGN KEY ("createdBy")
    REFERENCES "userAccess"."userProfiles"(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

ALTER TABLE forms."rfpVendorQuestions"
    ADD CONSTRAINT fk_rfp_vendor_questions_updated_by
    FOREIGN KEY ("updatedBy")
    REFERENCES "userAccess"."userProfiles"(id)
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_questions_vendor
    ON forms."rfpVendorQuestions" ("vendorId");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_questions_rfp
    ON forms."rfpVendorQuestions" ("rfpSubmissionId");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_questions_requester
    ON forms."rfpVendorQuestions" ("rfpRequesterId");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_questions_active
    ON forms."rfpVendorQuestions" ("isActive");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_questions_created_by
    ON forms."rfpVendorQuestions" ("createdBy");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_questions_updated_by
    ON forms."rfpVendorQuestions" ("updatedBy");

DROP TRIGGER IF EXISTS "trg_rfpVendorQuestions_audit"
    ON forms."rfpVendorQuestions";

CREATE TRIGGER "trg_rfpVendorQuestions_audit"
AFTER DELETE OR UPDATE
ON forms."rfpVendorQuestions"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();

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

DROP VIEW IF EXISTS reports."approvedRequestsSubmissionSummaryView" CASCADE;

DROP VIEW IF EXISTS reports."esignInitiatedSubmissionSummaryView" CASCADE;

DROP VIEW IF EXISTS reports."pendingSubmissionSummaryView" CASCADE;

DROP VIEW IF EXISTS reports."myRequestsSubmissionSummaryView" CASCADE;

DROP VIEW IF EXISTS reports."myRequestsView" CASCADE;

DROP VIEW IF EXISTS reports.pendingrfpsubmission CASCADE;

DROP VIEW IF EXISTS reports.pendingrfpview CASCADE;

DROP VIEW IF EXISTS reports.approvedrfpsubmission CASCADE;

DROP VIEW IF EXISTS reports.approvedrfpview CASCADE;

DROP VIEW IF EXISTS reports.myrfprequestssummaryview CASCADE;

DROP VIEW IF EXISTS reports.myrfprequestsview CASCADE;

DROP VIEW IF EXISTS reports.myrequestrfpview CASCADE;



-- ============================================================================
-- Widen submission codes, unique formSubmissionsCode, lastGeneratedCode as int
-- ============================================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'admin'
          AND table_name = 'modulePrefixSettings'
          AND column_name = 'lastGeneratedCode'
    ) THEN
        ALTER TABLE admin."modulePrefixSettings"
            ALTER COLUMN "lastGeneratedCode" TYPE INTEGER
            USING CASE
                WHEN "lastGeneratedCode" IS NULL
                     OR btrim("lastGeneratedCode"::text) = '' THEN 0
                WHEN "lastGeneratedCode"::text ~ '^[0-9]+$' THEN "lastGeneratedCode"::text::INTEGER
                ELSE 0
            END;

        ALTER TABLE admin."modulePrefixSettings"
            ALTER COLUMN "lastGeneratedCode" SET DEFAULT 0;
    END IF;
END
$$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'forms'
          AND table_name = 'formSubmissions'
          AND column_name = 'formSubmissionsCode'
    ) THEN
        ALTER TABLE forms."formSubmissions"
            ALTER COLUMN "formSubmissionsCode" TYPE VARCHAR(50);
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'uq_form_submissions_code'
          AND conrelid = 'forms."formSubmissions"'::regclass
    ) THEN
        ALTER TABLE forms."formSubmissions"
            ADD CONSTRAINT uq_form_submissions_code
            UNIQUE ("formSubmissionsCode");
    END IF;
END
$$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'forms'
          AND table_name = 'rfpSubmissions'
          AND column_name = 'rfpNumber'
    ) THEN
        ALTER TABLE forms."rfpSubmissions"
            ALTER COLUMN "rfpNumber" TYPE VARCHAR(50);
    END IF;
END
$$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'forms'
          AND table_name = 'rfpSubmissionsHistory'
          AND column_name = 'rfpNumber'
    ) THEN
        ALTER TABLE forms."rfpSubmissionsHistory"
            ALTER COLUMN "rfpNumber" TYPE VARCHAR(50);
    END IF;
END
$$;


-------------------- 

-- Live table: widen code
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'forms'
          AND table_name = 'formSubmissions'
          AND column_name = 'formSubmissionsCode'
    ) THEN
        ALTER TABLE forms."formSubmissions"
            ALTER COLUMN "formSubmissionsCode" TYPE VARCHAR(50);
    END IF;
END
$$;

-- Live table: unique (fails if duplicate non-null codes exist)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'uq_form_submissions_code'
          AND conrelid = 'forms."formSubmissions"'::regclass
    ) THEN
        ALTER TABLE forms."formSubmissions"
            ADD CONSTRAINT uq_form_submissions_code
            UNIQUE ("formSubmissionsCode");
    END IF;
END
$$;



-- ============================================================================
-- 1. Add missing snapshot columns on formSubmissionsHistory
-- ============================================================================

ALTER TABLE forms."formSubmissionsHistory"
    ADD COLUMN IF NOT EXISTS "requestorName" VARCHAR(100),
    ADD COLUMN IF NOT EXISTS "requestorEmail" VARCHAR(100),
    ADD COLUMN IF NOT EXISTS "contractStartDate" DATE,
    ADD COLUMN IF NOT EXISTS "contractEndDate" DATE,
    ADD COLUMN IF NOT EXISTS "budgetCurrency" VARCHAR(3),
    ADD COLUMN IF NOT EXISTS "budgetValue" NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS "formSubmissionsCode" VARCHAR(50),
    ADD COLUMN IF NOT EXISTS "parentContractId" UUID,
    ADD COLUMN IF NOT EXISTS "createdSource" VARCHAR(20) DEFAULT 'form';

-- ============================================================================
-- 2. Update history trigger function
-- ============================================================================

CREATE OR REPLACE FUNCTION forms.fn_form_submissions_history()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
    v_actor UUID;
    v_name VARCHAR(200);
    v_email VARCHAR(100);
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_actor := COALESCE(NEW."createdBy", NEW."updatedBy");
    ELSE
        v_actor := COALESCE(NEW."updatedBy", NEW."createdBy");
    END IF;

    SELECT s."userName", s."userEmail"
    INTO v_name, v_email
    FROM forms.resolve_user_audit_snapshot(v_actor) s;

    INSERT INTO forms."formSubmissionsHistory"
    (
        "sourceId", "actionType", "historyAt",
        "formTemplateId", "vendorId", status, "isActive", "departmentId",
        "msaDocumentGenerated", "msadocumentUrl", "signedDocumentUrl",
        "msaAttachmentId", "msaGeneratedAttachmentId", "signedAttachmentId",
        "counterPartySignRequired", "counterpartySignType",
        "primaryCounterPartyName", "primaryCounterPartyEmail",
        "secondaryCounterPartyName", "secondaryCounterPartyEmail",
        "counterpartySignInitiatedAt", "counterpartySignCompletedAt",
        "counterpartySignStatus", "envelopeId",
        "requestorName", "requestorEmail",
        "contractStartDate", "contractEndDate",
        "budgetCurrency", "budgetValue",
        "formSubmissionsCode", "parentContractId", "createdSource",
        "createdAt", "updatedAt", "createdBy", "updatedBy",
        "userName", "userEmail"
    )
    VALUES
    (
        NEW.id, TG_OP, NOW(),
        NEW."formTemplateId", NEW."vendorId", NEW.status, NEW."isActive", NEW."departmentId",
        NEW."msaDocumentGenerated", NULL, NULL,
        NEW."msaAttachmentId", NEW."msaGeneratedAttachmentId", NEW."signedAttachmentId",
        NEW."counterPartySignRequired", NEW."counterpartySignType",
        NEW."primaryCounterPartyName", NEW."primaryCounterPartyEmail",
        NEW."secondaryCounterPartyName", NEW."secondaryCounterPartyEmail",
        NEW."counterpartySignInitiatedAt", NEW."counterpartySignCompletedAt",
        NEW."counterpartySignStatus", NEW."envelopeId",
        NEW."requestorName", NEW."requestorEmail",
        NEW."contractStartDate", NEW."contractEndDate",
        NEW."budgetCurrency", NEW."budgetValue",
        NEW."formSubmissionsCode", NEW."parentContractId", NEW."createdSource",
        NEW."createdAt", NEW."updatedAt", NEW."createdBy", NEW."updatedBy",
        v_name, v_email
    );

    RETURN NEW;
END;
$function$;

--------------------------------------------------------------------------------
-- ORIGINAL: V102__formsubmissioncode_length_update.sql  (Flyway V102)
--------------------------------------------------------------------------------

 -- reports."myRequestsView" source

CREATE OR REPLACE VIEW reports."myRequestsView"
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
     LEFT JOIN ( SELECT a."submissionId",
            a."roleName"
           FROM ( SELECT sa.id,
                    sa."submissionId",
                    sa."approvalStatus",
                    sa."roleId",
                    sa."updatedAt",
                    r_1.name AS "roleName",
                    rank() OVER (PARTITION BY sa."submissionId" ORDER BY sa.id DESC, sa."updatedAt" DESC) AS rank_order
                   FROM workflow."submissionApprovals" sa
                     JOIN "userAccess".roles r_1 ON r_1.id = sa."roleId"
                  WHERE sa."approvalStatus"::text <> 'upcoming'::text) a
          WHERE a.rank_order = 1) r ON r."submissionId" = fs.id
  WHERE up.email IS NOT NULL AND (ff.id IS NULL OR ff.type IS NULL OR (ff.type <> ALL (ARRAY['heading'::text, 'paragraph'::text, 'divider'::text, 'button'::text, 'banner'::text, 'spacer'::text])));


  -- reports."myRequestsSubmissionSummaryView" source

CREATE OR REPLACE VIEW reports."myRequestsSubmissionSummaryView"
AS SELECT v."submissionId",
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
    max(v."formSubmittedBy") AS "formSubmittedBy",
    max(v."formSubmittedByEmail"::text) AS "formSubmittedByEmail",
    max(v."formSubmittedAt") AS "formSubmittedAt",
    max(fs."contractStartDate") AS "contractStartDate",
    max(fs."contractEndDate") AS "contractEndDate",
    max(fs."budgetCurrency"::text) AS "budgetCurrency",
    max(fs."budgetValue") AS "budgetValue",
    count(v."fieldId") AS "fieldCount",
    ( SELECT count(*)::integer AS count
           FROM forms."formFields" ff
          WHERE ff."formTemplateId" = v."formTemplateId") AS "formTemplateFieldCount",
    COALESCE(jsonb_agg(jsonb_build_object('fieldName', v."fieldName", 'fieldValue', v."fieldValue") ORDER BY v."fieldSortOrder", v."fieldName") FILTER (WHERE v."fieldId" IS NOT NULL), '[]'::jsonb) AS "formFields",
    v."roleName"
   FROM reports."myRequestsView" v
     JOIN forms."formSubmissions" fs ON fs.id = v."submissionId"
  GROUP BY v."submissionId", v."formSubmissionsCode", v."formTemplateId", v."formTemplateTitle", v."formTemplateCode", v."formTemplateVersion", v."formTypeId", v."formTypeName", v."formTypeCode", v."submissionStatus", v."vendorId", v."vendorName", v."vendorCode", v."departmentId", v."departmentName", v."departmentCode", v."roleName";

-- reports."pendingSubmissionSummaryView" source

CREATE OR REPLACE VIEW reports."pendingSubmissionSummaryView"
AS SELECT s."submissionId",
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
     JOIN workflow."submissionApprovals" sh ON sh."submissionId" = s."submissionId"
  WHERE sh."approvalStatus"::text = 'pending'::text;


  -- reports."esignInitiatedSubmissionSummaryView" source

CREATE OR REPLACE VIEW reports."esignInitiatedSubmissionSummaryView"
AS SELECT "submissionId",
    "formSubmissionsCode",
    "formTemplateId",
    "formTemplateTitle",
    "formTemplateCode",
    "formTemplateVersion",
    "formTypeId",
    "formTypeName",
    "formTypeCode",
    "submissionStatus",
    "vendorId",
    "vendorName",
    "vendorCode",
    "departmentId",
    "departmentName",
    "departmentCode",
    "formSubmittedBy",
    "formSubmittedByEmail",
    "formSubmittedAt",
    "contractStartDate",
    "contractEndDate",
    "budgetCurrency",
    "budgetValue",
    "fieldCount",
    "formTemplateFieldCount",
    "formFields",
    "roleName",
    "approvalStatus",
    "roleId",
    "userEmail"
   FROM ( SELECT s."submissionId",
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
            sa."approvalStatus",
            sa."roleId",
            up.email AS "userEmail"
           FROM reports."myRequestsSubmissionSummaryView" s
             JOIN workflow."submissionApprovals" sa ON sa."submissionId" = s."submissionId"
             JOIN "userAccess"."userProfiles" up ON up.id = COALESCE(sa."delegateUserId", sa."userId")
          WHERE sa."approvalStatus"::text = 'esign-initiated'::text
        UNION ALL
         SELECT s."submissionId",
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
            sas."approvalStatus",
            sas."roleId",
            up.email AS "userEmail"
           FROM reports."myRequestsSubmissionSummaryView" s
             JOIN workflow."submissionApprovalsSubset" sas ON sas."submissionId" = s."submissionId"
             JOIN "userAccess"."userProfiles" up ON up.id = COALESCE(sas."delegateUserId", sas."userId")
          WHERE sas."approvalStatus"::text = 'esign-initiated'::text AND sas."isActive" = true) u;


-- reports."approvedRequestsSubmissionSummaryView" source

CREATE OR REPLACE VIEW reports."approvedRequestsSubmissionSummaryView"
AS SELECT DISTINCT ON (s."submissionId") s."submissionId",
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
     JOIN workflow."submissionApprovalsHistory" sh ON s."submissionId" = sh."submissionId"
  WHERE sh."approvalStatus"::text = 'approved'::text
  ORDER BY s."submissionId", sh."historyAt" DESC, sh.id DESC;



-- DROP FUNCTION reports.get_my_request_submissions_summary_by_email(varchar, uuid, int4, date, date, varchar, numeric, varchar, varchar);

CREATE OR REPLACE FUNCTION reports.get_my_request_submissions_summary_by_email(p_email character varying, p_form_template_id uuid DEFAULT NULL::uuid, p_form_template_version integer DEFAULT NULL::integer, p_contract_start_date date DEFAULT NULL::date, p_contract_end_date date DEFAULT NULL::date, p_budget_currency character varying DEFAULT NULL::character varying, p_budget_value numeric DEFAULT NULL::numeric, p_organisation_name character varying DEFAULT NULL::character varying, p_department_name character varying DEFAULT NULL::character varying)
 RETURNS SETOF reports."myRequestsSubmissionSummaryView"
 LANGUAGE sql
 STABLE
AS $function$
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
$function$
;


-- DROP FUNCTION reports.get_pending_approval_submissions_by_email(varchar, uuid, int4, date, date, varchar, numeric, varchar, varchar, int4, int4);

CREATE OR REPLACE FUNCTION reports.get_pending_approval_submissions_by_email(p_email character varying, p_form_template_id uuid DEFAULT NULL::uuid, p_form_template_version integer DEFAULT NULL::integer, p_contract_start_date date DEFAULT NULL::date, p_contract_end_date date DEFAULT NULL::date, p_budget_currency character varying DEFAULT NULL::character varying, p_budget_value numeric DEFAULT NULL::numeric, p_organisation_name character varying DEFAULT NULL::character varying, p_department_name character varying DEFAULT NULL::character varying, p_page_number integer DEFAULT 1, p_page_size integer DEFAULT 20)
 RETURNS SETOF reports."pendingSubmissionSummaryView"
 LANGUAGE sql
 STABLE
AS $function$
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
        -- Role Only (everyone / majority)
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
                AND sas."approvalStatus" IN ('approved', 'esign-initiated')
          )

        UNION

        -----------------------------------------------------------------------
        -- Department + Role Approval (everyone / majority)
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
                AND sas."approvalStatus" IN ('approved', 'esign-initiated')
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Role Only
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
                AND sas."approvalStatus" IN ('approved', 'esign-initiated')
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Department + Role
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
                AND sas."approvalStatus" IN ('approved', 'esign-initiated')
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
$function$
;


-- DROP FUNCTION reports.get_team_request_submissions_summary_by_email(varchar, uuid, int4, date, date, varchar, numeric, varchar, varchar, int4, int4);

CREATE OR REPLACE FUNCTION reports.get_team_request_submissions_summary_by_email(p_email character varying, p_form_template_id uuid DEFAULT NULL::uuid, p_form_template_version integer DEFAULT NULL::integer, p_contract_start_date date DEFAULT NULL::date, p_contract_end_date date DEFAULT NULL::date, p_budget_currency character varying DEFAULT NULL::character varying, p_budget_value numeric DEFAULT NULL::numeric, p_organisation_name character varying DEFAULT NULL::character varying, p_department_name character varying DEFAULT NULL::character varying, p_page_number integer DEFAULT 1, p_page_size integer DEFAULT 20)
 RETURNS SETOF reports."myRequestsSubmissionSummaryView"
 LANGUAGE sql
 STABLE
AS $function$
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
$function$
;


-- DROP FUNCTION reports.get_approved_request_submissions_summary_by_email(varchar, uuid, int4, date, date, varchar, numeric, varchar, varchar, int4, int4);

CREATE OR REPLACE FUNCTION reports.get_approved_request_submissions_summary_by_email(p_email character varying, p_form_template_id uuid DEFAULT NULL::uuid, p_form_template_version integer DEFAULT NULL::integer, p_contract_start_date date DEFAULT NULL::date, p_contract_end_date date DEFAULT NULL::date, p_budget_currency character varying DEFAULT NULL::character varying, p_budget_value numeric DEFAULT NULL::numeric, p_organisation_name character varying DEFAULT NULL::character varying, p_department_name character varying DEFAULT NULL::character varying, p_page_number integer DEFAULT 1, p_page_size integer DEFAULT 20)
 RETURNS SETOF reports."approvedRequestsSubmissionSummaryView"
 LANGUAGE sql
 STABLE
AS $function$
SELECT s.*
FROM reports."approvedRequestsSubmissionSummaryView" s
INNER JOIN forms."formTemplates" ft
    ON ft.id = s."formTemplateId"
WHERE
s."submissionId" IN
(
    -----------------------------------------------------------------------
    -- Direct Approver
    -- Anyone / single level: owner approved themselves (history).
    -- Excludes everyone / majority (those votes live in subset below).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Delegate Approver
    -- Anyone / single level: delegate approved on behalf of owner (history).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Reporting Manager
    -- RM level: manager approved themselves (history).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."isReportingManager" = TRUE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Delegate Approver - Reporting Manager
    -- RM level: delegate approved on behalf of the manager (history).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."isReportingManager" = TRUE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Role Only
    -- Role pool, no department (anyone → history; everyone/majority → subset).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."submissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."userId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NULL
      AND sas."isActive" = TRUE
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."submissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."delegateUserId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NOT NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NULL
      AND sas."isActive" = TRUE
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Department + Role Approval
    -- Role + department (anyone → history; everyone/majority → subset).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NOT NULL
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NOT NULL
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."submissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."userId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NOT NULL
      AND sas."isActive" = TRUE
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."submissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."delegateUserId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NOT NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NOT NULL
      AND sas."isActive" = TRUE
      AND lower(up.email) = lower(p_email)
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
    OR
    (
        p_form_template_id IS NULL
        AND ft.status = 'published'
    )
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
    OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
)

AND
(
    p_budget_value IS NULL
    OR s."budgetValue" = p_budget_value
)

AND
(
    p_organisation_name IS NULL
    OR btrim(p_organisation_name) = ''
    OR s."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
)

AND
(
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
$function$
;


-- DROP FUNCTION reports.get_esign_initiated_submissions_summary_by_email(varchar, date, date, varchar, numeric, varchar, varchar, int4, int4);

CREATE OR REPLACE FUNCTION reports.get_esign_initiated_submissions_summary_by_email(p_email character varying, p_contract_start_date date DEFAULT NULL::date, p_contract_end_date date DEFAULT NULL::date, p_budget_currency character varying DEFAULT NULL::character varying, p_budget_value numeric DEFAULT NULL::numeric, p_organisation_name character varying DEFAULT NULL::character varying, p_department_name character varying DEFAULT NULL::character varying, p_page_number integer DEFAULT 1, p_page_size integer DEFAULT 20)
 RETURNS SETOF reports."esignInitiatedSubmissionSummaryView"
 LANGUAGE sql
 STABLE
AS $function$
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

    v."submissionId" IN
    (
        -------------------------------------------------------------------
        -- Direct Approver (anyone / single)
        -------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."userId"
        WHERE sa."approvalStatus" = 'esign-initiated'
          AND sa."userId" IS NOT NULL
          AND sa."delegateUserId" IS NULL
          AND lower(up.email) = lower(p_email)

        UNION

        -------------------------------------------------------------------
        -- Delegate Approver (anyone / single)
        -- Owner = sa.userId; delegate via delegateUserMapping (V57).
        -------------------------------------------------------------------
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
        WHERE sa."approvalStatus" = 'esign-initiated'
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

        -------------------------------------------------------------------
        -- Role Only — subset (everyone / majority), no delegate
        -------------------------------------------------------------------
        SELECT sas."submissionId"
        FROM workflow."submissionApprovalsSubset" sas
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sas."userId"
        WHERE sas."approvalStatus" = 'esign-initiated'
          AND sas."isActive" = TRUE
          AND sas."userId" IS NOT NULL
          AND sas."delegateUserId" IS NULL
          AND sas."roleId" IS NOT NULL
          AND sas."departmentId" IS NULL
          AND lower(up.email) = lower(p_email)

        UNION

        -------------------------------------------------------------------
        -- Delegate Approver — Role Only subset (V57 delegateUserMapping)
        -------------------------------------------------------------------
        SELECT sas."submissionId"
        FROM workflow."submissionApprovalsSubset" sas
        INNER JOIN workflow."submissionApprovals" sa
            ON sa."submissionId" = sas."submissionId"
           AND sa."workflowLevelId" = sas."workflowLevelId"
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."userId" = sas."userId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = um."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sas."approvalStatus" = 'esign-initiated'
          AND sas."isActive" = TRUE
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

        UNION

        -------------------------------------------------------------------
        -- Role + Department — subset (everyone / majority), no delegate
        -------------------------------------------------------------------
        SELECT sas."submissionId"
        FROM workflow."submissionApprovalsSubset" sas
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sas."userId"
        WHERE sas."approvalStatus" = 'esign-initiated'
          AND sas."isActive" = TRUE
          AND sas."userId" IS NOT NULL
          AND sas."delegateUserId" IS NULL
          AND sas."roleId" IS NOT NULL
          AND sas."departmentId" IS NOT NULL
          AND lower(up.email) = lower(p_email)

        UNION

        -------------------------------------------------------------------
        -- Delegate Approver — Role + Department subset (V57 mapping)
        -------------------------------------------------------------------
        SELECT sas."submissionId"
        FROM workflow."submissionApprovalsSubset" sas
        INNER JOIN workflow."submissionApprovals" sa
            ON sa."submissionId" = sas."submissionId"
           AND sa."workflowLevelId" = sas."workflowLevelId"
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
           AND um."userId" = sas."userId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = um."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        WHERE sas."approvalStatus" = 'esign-initiated'
          AND sas."isActive" = TRUE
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
    )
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
$function$
;

-- DROP FUNCTION reports.get_team_requests_by_email(varchar);

CREATE OR REPLACE FUNCTION reports.get_team_requests_by_email(p_email character varying)
 RETURNS SETOF reports."myRequestsView"
 LANGUAGE sql
 STABLE
AS $function$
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
$function$
;

--------------------------------------------------------------------------------
-- ORIGINAL: V103__listpage_submissionid_update.sql  (Flyway V103)
--------------------------------------------------------------------------------

-- Source: out/reports_functions.sql
-- Local artifact only. No database changes are made by this export.
-- Function: reports.get_team_requests_by_email(p_email character varying) RETURNS SETOF reports."myRequestsView" ---

CREATE OR REPLACE FUNCTION reports.get_team_requests_by_email(p_email character varying)
 RETURNS SETOF reports."myRequestsView"
 LANGUAGE sql
 STABLE
AS $function$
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
$function$;


-- Source: out/reports_functions.sql
-- Local artifact only. No database changes are made by this export.
-- Function: reports.get_team_request_submissions_summary_by_email(p_email character varying, p_form_template_id uuid, p_form_template_version integer, p_contract_start_date date, p_contract_end_date date, p_budget_currency character varying, p_budget_value numeric, p_organisation_name character varying, p_department_name character varying, p_page_number integer, p_page_size integer) RETURNS SETOF reports."myRequestsSubmissionSummaryView" ---

CREATE OR REPLACE FUNCTION reports.get_team_request_submissions_summary_by_email(p_email character varying, p_form_template_id uuid DEFAULT NULL::uuid, p_form_template_version integer DEFAULT NULL::integer, p_contract_start_date date DEFAULT NULL::date, p_contract_end_date date DEFAULT NULL::date, p_budget_currency character varying DEFAULT NULL::character varying, p_budget_value numeric DEFAULT NULL::numeric, p_organisation_name character varying DEFAULT NULL::character varying, p_department_name character varying DEFAULT NULL::character varying, p_page_number integer DEFAULT 1, p_page_size integer DEFAULT 20)
 RETURNS SETOF reports."myRequestsSubmissionSummaryView"
 LANGUAGE sql
 STABLE
AS $function$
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
$function$;


-- Source: out/reports_functions.sql
-- Local artifact only. No database changes are made by this export.
-- Function: reports.get_pending_approval_submissions_by_email(p_email character varying, p_form_template_id uuid, p_form_template_version integer, p_contract_start_date date, p_contract_end_date date, p_budget_currency character varying, p_budget_value numeric, p_organisation_name character varying, p_department_name character varying, p_page_number integer, p_page_size integer) RETURNS SETOF reports."pendingSubmissionSummaryView" ---

CREATE OR REPLACE FUNCTION reports.get_pending_approval_submissions_by_email(p_email character varying, p_form_template_id uuid DEFAULT NULL::uuid, p_form_template_version integer DEFAULT NULL::integer, p_contract_start_date date DEFAULT NULL::date, p_contract_end_date date DEFAULT NULL::date, p_budget_currency character varying DEFAULT NULL::character varying, p_budget_value numeric DEFAULT NULL::numeric, p_organisation_name character varying DEFAULT NULL::character varying, p_department_name character varying DEFAULT NULL::character varying, p_page_number integer DEFAULT 1, p_page_size integer DEFAULT 20)
 RETURNS SETOF reports."pendingSubmissionSummaryView"
 LANGUAGE sql
 STABLE
AS $function$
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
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
        -- Role Only (everyone / majority)
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
          AND sa."isReportingManager" = FALSE
          AND sa."departmentId" IS NULL
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              -- @ Form-submission guard: excludes RFP/proposal workflow rows.
              WHERE sas."submissionId" IS NOT NULL
                AND sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" IN ('approved', 'esign-initiated')
          )

        UNION

        -----------------------------------------------------------------------
        -- Department + Role Approval (everyone / majority)
        -----------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = um."userId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
          AND LOWER(up.email) = LOWER(p_email)
          AND NOT EXISTS
          (
              SELECT 1
              FROM workflow."submissionApprovalsSubset" sas
              -- @ Form-submission guard: excludes RFP/proposal workflow rows.
              WHERE sas."submissionId" IS NOT NULL
                AND sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = up.id
                AND sas."approvalStatus" IN ('approved', 'esign-initiated')
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Role Only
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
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
              -- @ Form-submission guard: excludes RFP/proposal workflow rows.
              WHERE sas."submissionId" IS NOT NULL
                AND sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = um."userId"
                AND sas."approvalStatus" IN ('approved', 'esign-initiated')
          )

        UNION

        -----------------------------------------------------------------------
        -- Delegate Approver - Department + Role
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'pending'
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
              -- @ Form-submission guard: excludes RFP/proposal workflow rows.
              WHERE sas."submissionId" IS NOT NULL
                AND sas."submissionId" = sa."submissionId"
                AND sas."workflowLevelId" = sa."workflowLevelId"
                AND sas."userId" = um."userId"
                AND sas."approvalStatus" IN ('approved', 'esign-initiated')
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
$function$;


-- Source: out/reports_functions.sql
-- Local artifact only. No database changes are made by this export.
-- Function: reports.get_my_request_submissions_summary_by_email(p_email character varying, p_form_template_id uuid, p_form_template_version integer, p_contract_start_date date, p_contract_end_date date, p_budget_currency character varying, p_budget_value numeric, p_organisation_name character varying, p_department_name character varying) RETURNS SETOF reports."myRequestsSubmissionSummaryView" ---

CREATE OR REPLACE FUNCTION reports.get_my_request_submissions_summary_by_email(p_email character varying, p_form_template_id uuid DEFAULT NULL::uuid, p_form_template_version integer DEFAULT NULL::integer, p_contract_start_date date DEFAULT NULL::date, p_contract_end_date date DEFAULT NULL::date, p_budget_currency character varying DEFAULT NULL::character varying, p_budget_value numeric DEFAULT NULL::numeric, p_organisation_name character varying DEFAULT NULL::character varying, p_department_name character varying DEFAULT NULL::character varying)
 RETURNS SETOF reports."myRequestsSubmissionSummaryView"
 LANGUAGE sql
 STABLE
AS $function$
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
$function$;


-- Source: out/reports_functions.sql
-- Local artifact only. No database changes are made by this export.
-- Function: reports.get_esign_initiated_submissions_summary_by_email(p_email character varying, p_contract_start_date date, p_contract_end_date date, p_budget_currency character varying, p_budget_value numeric, p_organisation_name character varying, p_department_name character varying, p_page_number integer, p_page_size integer) RETURNS SETOF reports."esignInitiatedSubmissionSummaryView" ---

CREATE OR REPLACE FUNCTION reports.get_esign_initiated_submissions_summary_by_email(p_email character varying, p_contract_start_date date DEFAULT NULL::date, p_contract_end_date date DEFAULT NULL::date, p_budget_currency character varying DEFAULT NULL::character varying, p_budget_value numeric DEFAULT NULL::numeric, p_organisation_name character varying DEFAULT NULL::character varying, p_department_name character varying DEFAULT NULL::character varying, p_page_number integer DEFAULT 1, p_page_size integer DEFAULT 20)
 RETURNS SETOF reports."esignInitiatedSubmissionSummaryView"
 LANGUAGE sql
 STABLE
AS $function$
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

    v."submissionId" IN
    (
        -------------------------------------------------------------------
        -- Direct Approver (anyone / single)
        -------------------------------------------------------------------
        SELECT sa."submissionId"
        FROM workflow."submissionApprovals" sa
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sa."userId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'esign-initiated'
          AND sa."userId" IS NOT NULL
          AND sa."delegateUserId" IS NULL
          AND lower(up.email) = lower(p_email)

        UNION

        -------------------------------------------------------------------
        -- Delegate Approver (anyone / single)
        -- Owner = sa.userId; delegate via delegateUserMapping (V57).
        -------------------------------------------------------------------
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
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sa."submissionId" IS NOT NULL
          AND sa."approvalStatus" = 'esign-initiated'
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

        -------------------------------------------------------------------
        -- Role Only ΓÇö subset (everyone / majority), no delegate
        -------------------------------------------------------------------
        SELECT sas."submissionId"
        FROM workflow."submissionApprovalsSubset" sas
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sas."userId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sas."submissionId" IS NOT NULL
          AND sas."approvalStatus" = 'esign-initiated'
          AND sas."isActive" = TRUE
          AND sas."userId" IS NOT NULL
          AND sas."delegateUserId" IS NULL
          AND sas."roleId" IS NOT NULL
          AND sas."departmentId" IS NULL
          AND lower(up.email) = lower(p_email)

        UNION

        -------------------------------------------------------------------
        -- Delegate Approver ΓÇö Role Only subset (V57 delegateUserMapping)
        -------------------------------------------------------------------
        SELECT sas."submissionId"
        FROM workflow."submissionApprovalsSubset" sas
        INNER JOIN workflow."submissionApprovals" sa
            ON sa."submissionId" = sas."submissionId"
           AND sa."workflowLevelId" = sas."workflowLevelId"
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."userId" = sas."userId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = um."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sas."submissionId" IS NOT NULL
          AND sas."approvalStatus" = 'esign-initiated'
          AND sas."isActive" = TRUE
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

        UNION

        -------------------------------------------------------------------
        -- Role + Department ΓÇö subset (everyone / majority), no delegate
        -------------------------------------------------------------------
        SELECT sas."submissionId"
        FROM workflow."submissionApprovalsSubset" sas
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = sas."userId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sas."submissionId" IS NOT NULL
          AND sas."approvalStatus" = 'esign-initiated'
          AND sas."isActive" = TRUE
          AND sas."userId" IS NOT NULL
          AND sas."delegateUserId" IS NULL
          AND sas."roleId" IS NOT NULL
          AND sas."departmentId" IS NOT NULL
          AND lower(up.email) = lower(p_email)

        UNION

        -------------------------------------------------------------------
        -- Delegate Approver ΓÇö Role + Department subset (V57 mapping)
        -------------------------------------------------------------------
        SELECT sas."submissionId"
        FROM workflow."submissionApprovalsSubset" sas
        INNER JOIN workflow."submissionApprovals" sa
            ON sa."submissionId" = sas."submissionId"
           AND sa."workflowLevelId" = sas."workflowLevelId"
        INNER JOIN workflow."workflowLevels" wl
            ON wl.id = sa."workflowLevelId"
        INNER JOIN "userAccess"."userMappings" um
            ON um."roleId" = sa."roleId"
           AND um."departmentId" = sa."departmentId"
           AND um."userId" = sas."userId"
        INNER JOIN "userAccess"."delegateUserMapping" dum
            ON dum."userId" = um."userId"
        INNER JOIN "userAccess"."userMappings" delegate_um
            ON delegate_um.id = dum."userMappingId"
        INNER JOIN "userAccess"."userProfiles" up
            ON up.id = dum."delegateUserId"
        -- @ Form-submission guard: excludes RFP/proposal workflow rows.
        WHERE sas."submissionId" IS NOT NULL
          AND sas."approvalStatus" = 'esign-initiated'
          AND sas."isActive" = TRUE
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
    )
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
$function$;


-- Source: out/reports_functions.sql
-- Local artifact only. No database changes are made by this export.
-- Function: ﻿--- reports.get_approved_request_submissions_summary_by_email(p_email character varying, p_form_template_id uuid, p_form_template_version integer, p_contract_start_date date, p_contract_end_date date, p_budget_currency character varying, p_budget_value numeric, p_organisation_name character varying, p_department_name character varying, p_page_number integer, p_page_size integer) RETURNS SETOF reports."approvedRequestsSubmissionSummaryView" ---

CREATE OR REPLACE FUNCTION reports.get_approved_request_submissions_summary_by_email(p_email character varying, p_form_template_id uuid DEFAULT NULL::uuid, p_form_template_version integer DEFAULT NULL::integer, p_contract_start_date date DEFAULT NULL::date, p_contract_end_date date DEFAULT NULL::date, p_budget_currency character varying DEFAULT NULL::character varying, p_budget_value numeric DEFAULT NULL::numeric, p_organisation_name character varying DEFAULT NULL::character varying, p_department_name character varying DEFAULT NULL::character varying, p_page_number integer DEFAULT 1, p_page_size integer DEFAULT 20)
 RETURNS SETOF reports."approvedRequestsSubmissionSummaryView"
 LANGUAGE sql
 STABLE
AS $function$
SELECT s.*
FROM reports."approvedRequestsSubmissionSummaryView" s
INNER JOIN forms."formTemplates" ft
    ON ft.id = s."formTemplateId"
WHERE
s."submissionId" IN
(
    -----------------------------------------------------------------------
    -- Direct Approver
    -- Anyone / single level: owner approved themselves (history).
    -- Excludes everyone / majority (those votes live in subset below).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sh."submissionId" IS NOT NULL
      AND sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Delegate Approver
    -- Anyone / single level: delegate approved on behalf of owner (history).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sh."submissionId" IS NOT NULL
      AND sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Reporting Manager
    -- RM level: manager approved themselves (history).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sh."submissionId" IS NOT NULL
      AND sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."isReportingManager" = TRUE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Delegate Approver - Reporting Manager
    -- RM level: delegate approved on behalf of the manager (history).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sh."submissionId" IS NOT NULL
      AND sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."isReportingManager" = TRUE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Role Only
    -- Role pool, no department (anyone ΓåÆ history; everyone/majority ΓåÆ subset).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sh."submissionId" IS NOT NULL
      AND sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sh."submissionId" IS NOT NULL
      AND sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."submissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."userId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sas."submissionId" IS NOT NULL
      AND sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NULL
      AND sas."isActive" = TRUE
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."submissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."delegateUserId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sas."submissionId" IS NOT NULL
      AND sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NOT NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NULL
      AND sas."isActive" = TRUE
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Department + Role Approval
    -- Role + department (anyone ΓåÆ history; everyone/majority ΓåÆ subset).
    -----------------------------------------------------------------------
    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sh."submissionId" IS NOT NULL
      AND sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NOT NULL
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sh."submissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sh."submissionId" IS NOT NULL
      AND sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NOT NULL
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."submissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."userId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sas."submissionId" IS NOT NULL
      AND sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NOT NULL
      AND sas."isActive" = TRUE
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."submissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."delegateUserId"
    -- @ Form-submission guard: excludes RFP/proposal workflow rows.
    WHERE sas."submissionId" IS NOT NULL
      AND sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NOT NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NOT NULL
      AND sas."isActive" = TRUE
      AND lower(up.email) = lower(p_email)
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
    OR
    (
        p_form_template_id IS NULL
        AND ft.status = 'published'
    )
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
    OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
)

AND
(
    p_budget_value IS NULL
    OR s."budgetValue" = p_budget_value
)

AND
(
    p_organisation_name IS NULL
    OR btrim(p_organisation_name) = ''
    OR s."vendorName" ILIKE '%' || btrim(p_organisation_name) || '%'
)

AND
(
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
$function$;

--------------------------------------------------------------------------------
-- ORIGINAL: V104__rfp_listpage.sql  (Flyway V104)
--------------------------------------------------------------------------------

-- ALTER TABLE workflow."submissionApprovalsSubset"
--     ALTER COLUMN "submissionId" DROP NOT NULL;

ALTER TABLE workflow."submissionApprovalsSubset"
    ADD COLUMN IF NOT EXISTS "rfpSubmissionId" UUID;

ALTER TABLE workflow."submissionApprovalsSubset"
    ADD COLUMN IF NOT EXISTS "proposalSubmissionId" UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_submission_approvals_subset_rfp_submission'
    ) THEN
        ALTER TABLE workflow."submissionApprovalsSubset"
            ADD CONSTRAINT fk_submission_approvals_subset_rfp_submission
            FOREIGN KEY ("rfpSubmissionId")
            REFERENCES forms."rfpSubmissions"(id)
            ON DELETE RESTRICT
            ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_submission_approvals_subset_proposal_submission'
    ) THEN
        ALTER TABLE workflow."submissionApprovalsSubset"
            ADD CONSTRAINT fk_submission_approvals_subset_proposal_submission
            FOREIGN KEY ("proposalSubmissionId")
            REFERENCES forms."proposalSubmissions"(id)
            ON DELETE RESTRICT
            ON UPDATE CASCADE;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_submission_approvals_subset_rfp_submission
    ON workflow."submissionApprovalsSubset" ("rfpSubmissionId");

CREATE INDEX IF NOT EXISTS idx_submission_approvals_subset_proposal_submission
    ON workflow."submissionApprovalsSubset" ("proposalSubmissionId");

-- ============================================================================
-- Drop current RFP list objects (V57 style: all functions first, then views)
-- Matches objects created later in this file.
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_rfp_myrequest(
    VARCHAR,
    UUID,
    INT,
    DATE,
    DATE,
    VARCHAR,
    DECIMAL,
    VARCHAR,
    VARCHAR
);

DROP FUNCTION IF EXISTS reports.get_rfp_teamrequest(
    VARCHAR,
    UUID,
    INT,
    DATE,
    DATE,
    VARCHAR,
    DECIMAL,
    VARCHAR,
    VARCHAR,
    INT,
    INT
);

DROP FUNCTION IF EXISTS reports.get_rfp_pendingrequest(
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

DROP FUNCTION IF EXISTS reports.get_rfp_approvedrequest(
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

-- Leaf views → summary → base (old + new names)
DROP VIEW IF EXISTS reports.pendingrfpsubmission;
DROP VIEW IF EXISTS reports.pendingrfpview;
DROP VIEW IF EXISTS reports.approvedrfpsubmission;
DROP VIEW IF EXISTS reports.approvedrfpview;
DROP VIEW IF EXISTS reports.myrfprequestssummaryview;
DROP VIEW IF EXISTS reports.myrfprequestsview;
DROP VIEW IF EXISTS reports.myrequestrfpview;

-- ============================================================================
-- Base view: one row per RFP field response (same shape as myRequestsView)
-- ============================================================================

CREATE VIEW reports.myrequestrfpview
AS SELECT
    rf.id AS "rfpSubmissionId",
    rf."rfpNumber",
    ft.id AS "formTemplateId",
    ft.title AS "formTemplateTitle",
    ft."formCode" AS "formTemplateCode",
    ft.version AS "formTemplateVersion",
    fty.id AS "formTypeId",
    fty.name AS "formTypeName",
    fty.code AS "formTypeCode",
    rf."rfpStatus"::text AS "rfpStatus",
    COALESCE(d.id, rf.department, submitter_dept."departmentId") AS "departmentId",
    d.name AS "departmentName",
    d.code AS "departmentCode",
    rf."createdBy",
    COALESCE(
        TRIM(BOTH FROM concat(
            COALESCE(up."firstName", ''::character varying),
            ' ',
            COALESCE(up."lastName", ''::character varying)
        )),
        rf."requesterName"
    ) AS "rfpSubmittedBy",
    COALESCE(up.email, rf."requesterEmail") AS "rfpSubmittedByEmail",
    rf."createdAt" AS "rfpSubmittedAt",
    rf."updatedAt" AS "rfpUpdatedAt",
    rf."submissionStartDate" AS "rfpStartDate",
    rf."submissionDeadline" AS "rfpEndDate",
    rf.currency AS "budgetCurrency",
    rf."maximumBudget" AS "budgetValue",
    ---------------------------------------------------------------------------
    -- forms.rfpSubmissions — remaining columns (no duplicates of aliases above)
    ---------------------------------------------------------------------------
    rf."rfpName",
    rf."rfpCategory"::text AS "rfpCategory",
    rf."rfpType"::text AS "rfpType",
    rf.priority::text AS priority,
    rf.description,
    rf."scopeOfWork",
    rf."businessRequirements",
    rf."expectedDeliverables",
    rf."requiredServices",
    rf."expectedOutcomes",
    rf."requesterName",
    rf."requesterEmail",
    rf.department,
    rf."evaluationStartDate",
    rf."budgetType"::text AS "budgetType",
    rf."taxIncluded",
    rf."evaluationComments",
    rf."isEvaluationCriteriaEnabled",
    rf."rfpTemplateId",
    rf."proposalTemplateId",
    rf."evaluationTemplateId",
    rf."isActive",
    rf."updatedBy",
    rf."isWorkflowApprovalMapped",
    ff.id AS "fieldId",
    COALESCE(NULLIF(ff.label, ''::text), NULLIF(ff."fieldKey", ''::text), ff.id::text) AS "fieldName",
    ff."fieldKey",
    ff.type AS "fieldType",
    ff."sortOrder" AS "fieldSortOrder",
    CASE
        WHEN ff.type = 'currency'::text AND rsr."valueNum" IS NOT NULL
            THEN concat(
                COALESCE(rsr."currencyCode", ff."currencyCode"::character varying, 'USD'::character varying),
                ' ',
                rsr."valueNum"::text
            )
        WHEN ff.type = 'phone'::text
            THEN NULLIF(
                TRIM(BOTH FROM concat(
                    COALESCE(rsr."dialCode", ''::character varying),
                    ' ',
                    COALESCE(rsr."phoneNumber", ''::character varying)
                )),
                ''::text
            )
        WHEN ff.type = 'daterange'::text
            THEN NULLIF(
                concat(
                    COALESCE(rsr."dateFrom"::text, ''::text),
                    CASE
                        WHEN rsr."dateFrom" IS NOT NULL AND rsr."dateTo" IS NOT NULL THEN ' to '::text
                        ELSE ''::text
                    END,
                    COALESCE(rsr."dateTo"::text, ''::text)
                ),
                ''::text
            )
        WHEN ff.type = ANY (ARRAY['checkbox'::text, 'terms'::text, 'toggle'::text])
            THEN CASE
                WHEN rsr."valueBool" IS TRUE THEN 'true'::text
                WHEN rsr."valueBool" IS FALSE THEN 'false'::text
                ELSE NULL::text
            END
        WHEN ff.type = ANY (ARRAY['number'::text, 'percentage'::text, 'formula'::text, 'total'::text])
            THEN rsr."valueNum"::text
        WHEN ff.type = 'date'::text
            THEN rsr."valueDate"::text
        WHEN ff.type = ANY (ARRAY['timestamp'::text, 'datetime'::text])
            THEN rsr."valueTs"::text
        WHEN ff.type = ANY (ARRAY['select'::text, 'radio'::text, 'dropdown'::text])
            THEN COALESCE(opt."optionValue", rsr."valueText"::character varying)::text
        ELSE COALESCE(
            rsr."valueText",
            rsr."valueNum"::text,
            CASE
                WHEN rsr."valueBool" IS NOT NULL THEN rsr."valueBool"::text
                ELSE NULL::text
            END
        )
    END AS "fieldValue",
    r."roleName"
FROM forms."rfpSubmissions" rf
JOIN forms."formTemplates" ft
    ON ft.id = rf."rfpTemplateId"
JOIN forms."formTypes" fty
    ON fty.id = ft."formTypeId"
LEFT JOIN "userAccess"."userProfiles" up
    ON up.id = rf."createdBy"
LEFT JOIN LATERAL (
    SELECT um."departmentId"
    FROM "userAccess"."userMappings" um
    WHERE um."userId" = rf."createdBy"
      AND um."isActive" = TRUE
      AND um."effectiveFrom" <= CURRENT_DATE
      AND (um."effectiveTo" IS NULL OR um."effectiveTo" >= CURRENT_DATE)
    ORDER BY um."effectiveFrom" DESC
    LIMIT 1
) submitter_dept ON TRUE
LEFT JOIN "userAccess".departments d
    ON d.id = COALESCE(rf.department, submitter_dept."departmentId")
LEFT JOIN forms."rfpSubmissionResponses" rsr
    ON rsr."rfpSubmissionId" = rf.id
LEFT JOIN forms."formFields" ff
    ON ff.id = rsr."fieldId"
LEFT JOIN forms."formFieldInputOptions" opt
    ON opt.id = rsr."optionValueRef"
LEFT JOIN (
    SELECT a."rfpSubmissionId", a."roleName"
    FROM (
        SELECT
            sa."rfpSubmissionId",
            sa."approvalStatus",
            sa."roleId",
            sa."updatedAt",
            roles.name AS "roleName",
            rank() OVER (
                PARTITION BY sa."rfpSubmissionId"
                ORDER BY sa.id DESC, sa."updatedAt" DESC
            ) AS rank_order
        FROM workflow."submissionApprovals" sa
        JOIN "userAccess".roles roles
            ON roles.id = sa."roleId"
        WHERE sa."rfpSubmissionId" IS NOT NULL
          AND sa."approvalStatus" NOT IN ('upcoming')
    ) a
    WHERE a.rank_order = 1
) r
    ON r."rfpSubmissionId" = rf.id
WHERE COALESCE(up.email, rf."requesterEmail") IS NOT NULL
  AND (
        ff.id IS NULL
        OR ff.type IS NULL
        OR (ff.type <> ALL (
            ARRAY[
                'heading'::text,
                'paragraph'::text,
                'divider'::text,
                'button'::text,
                'banner'::text,
                'spacer'::text
            ]
        ))
      );


-- ============================================================================
-- Summary view: aggregated fields JSON per RFP submission
-- ============================================================================

CREATE VIEW reports.myrfprequestssummaryview AS
SELECT
    v."rfpSubmissionId",
    v."rfpNumber",
    v."formTemplateId",
    v."formTemplateTitle",
    v."formTemplateCode",
    v."formTemplateVersion",
    v."formTypeId",
    v."formTypeName",
    v."formTypeCode",
    v."rfpStatus",
    v."departmentId",
    v."departmentName",
    v."departmentCode",
    MAX(v."rfpSubmittedBy") AS "rfpSubmittedBy",
    MAX(v."rfpSubmittedByEmail") AS "rfpSubmittedByEmail",
    MAX(v."rfpSubmittedAt") AS "rfpSubmittedAt",
    MAX(rf."submissionStartDate") AS "rfpStartDate",
    MAX(rf."submissionDeadline") AS "rfpEndDate",
    MAX(rf.currency) AS "budgetCurrency",
    MAX(rf."maximumBudget") AS "budgetValue",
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
    v."roleName",
    -- >>> PATCH: invitedVendorCount (forms.rfpVendorInvitations by rfpSubmissionId)
    (
        SELECT COUNT(*)::INT
        FROM forms."rfpVendorInvitations" vi
        WHERE vi."rfpSubmissionId" = v."rfpSubmissionId"
          AND COALESCE(vi."isActive", TRUE) = TRUE
    ) AS "invitedVendorCount"
    -- <<< PATCH: invitedVendorCount
FROM reports.myrequestrfpview v
INNER JOIN forms."rfpSubmissions" rf
    ON rf.id = v."rfpSubmissionId"
GROUP BY
    v."rfpSubmissionId",
    v."rfpNumber",
    v."formTemplateId",
    v."formTemplateTitle",
    v."formTemplateCode",
    v."formTemplateVersion",
    v."formTypeId",
    v."formTypeName",
    v."formTypeCode",
    v."rfpStatus",
    v."departmentId",
    v."departmentName",
    v."departmentCode",
    v."roleName";


-- ============================================================================
-- Function: list RFP submissions for logged-in requester (by email)
-- ============================================================================

CREATE OR REPLACE FUNCTION reports.get_rfp_myrequest(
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
RETURNS SETOF reports.myrfprequestssummaryview
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports.myrfprequestssummaryview s
INNER JOIN forms."formTemplates" ft
    ON ft.id = s."formTemplateId"
WHERE lower(s."rfpSubmittedByEmail") = lower(p_email)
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
        AND s."rfpStartDate" = p_contract_start_date
    )
    OR (
        p_contract_end_date IS NOT NULL
        AND s."rfpStartDate" >= p_contract_start_date
        AND s."rfpEndDate" <= p_contract_end_date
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
    p_department_name IS NULL
    OR btrim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
    OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
)
ORDER BY
    s."rfpSubmittedAt" DESC,
    s."rfpSubmissionId";
$$;


-- ============================================================================
-- Migration: RFP Team Requests function
-- Purpose  : Mirror reports.get_team_request_submissions_summary_by_email (V57).
--            No separate team view — query myrfprequestssummaryview directly.
--            Team = RFPs in the caller's department(s). Admin sees all.
--            No organisation/vendor filter (RFP is an internal process).
--
-- Usage:
--   SELECT * FROM reports.get_rfp_teamrequest('admin@sstcloud.com.au');
--   SELECT * FROM reports.get_rfp_teamrequest(
--       p_email := 'admin@sstcloud.com.au',
--       p_department_name := 'General'
--   );
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_rfp_teamrequest(
    VARCHAR,
    UUID,
    INT,
    DATE,
    DATE,
    VARCHAR,
    DECIMAL,
    VARCHAR,
    VARCHAR,
    INT,
    INT
);

-- ============================================================================
-- Function: list RFP submissions for the caller's team (by email)
-- Admin role sees every RFP; other roles see their mapped department(s).
-- ============================================================================

CREATE OR REPLACE FUNCTION reports.get_rfp_teamrequest(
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
RETURNS SETOF reports.myrfprequestssummaryview
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports.myrfprequestssummaryview s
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
        AND s."rfpStartDate" = p_contract_start_date
    )
    OR (
        p_contract_end_date IS NOT NULL
        AND s."rfpStartDate" >= p_contract_start_date
        AND s."rfpEndDate" <= p_contract_end_date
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
    p_department_name IS NULL
    OR btrim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
    OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
)
ORDER BY
    s."rfpSubmittedAt" DESC,
    s."rfpSubmissionId"
LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;

-- ============================================================================
-- RFP pending (proposal phase): RFP-first, not proposal-first
--
-- What was wrong:
--   The proposal branch started FROM proposalSubmissions and joined RFP,
--   so the row was proposal-oriented (proposal form fields / amounts / submitter).
--
-- What changed:
--   Under-evaluation branch now starts from myrfprequestssummaryview (RFP details).
--   proposalSubmissions + submissionApprovals are only used to qualify the RFP
--   and to attach one proposalSubmissionId + pending approvalStatus/roleId.
--
-- How the main record is the RFP:
--   All list columns come from reports.myrfprequestssummaryview (RFP template,
--   RFP budget/dates/submitter). recordType stays 'proposal' for the app contract.
--
-- How duplicates are prevented:
--   LATERAL ... LIMIT 1 picks one pending proposal/approval per RFP
--   (latest proposal, then latest approval).
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_rfp_pendingrequest(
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

DROP VIEW IF EXISTS reports.pendingrfpsubmission;
DROP VIEW IF EXISTS reports.pendingrfpview;

CREATE VIEW reports.pendingrfpview AS
-----------------------------------------------------------------------
-- RFP pending rows (workflow 1) — unchanged
-----------------------------------------------------------------------
SELECT
    s."rfpSubmissionId",
    s."rfpNumber",
    s."formTemplateId",
    s."formTemplateTitle",
    s."formTemplateCode",
    s."formTemplateVersion",
    s."formTypeId",
    s."formTypeName",
    s."formTypeCode",
    s."rfpStatus",
    s."departmentId",
    s."departmentName",
    s."departmentCode",
    s."rfpSubmittedBy",
    s."rfpSubmittedByEmail",
    s."rfpSubmittedAt",
    s."rfpStartDate",
    s."rfpEndDate",
    s."budgetCurrency",
    s."budgetValue",
    s."fieldCount",
    s."formTemplateFieldCount",
    s."formFields",
    s."roleName",
    -- >>> PATCH: invitedVendorCount
    s."invitedVendorCount",
    -- <<< PATCH: invitedVendorCount
    sa."approvalStatus",
    sa."roleId",
    NULL::uuid AS "proposalSubmissionId",
    'rfp'::varchar AS "recordType"
FROM reports.myrfprequestssummaryview s
INNER JOIN workflow."submissionApprovals" sa
    ON sa."rfpSubmissionId" = s."rfpSubmissionId"
WHERE sa."rfpSubmissionId" IS NOT NULL
  AND sa."approvalStatus" = 'pending'

UNION ALL

-----------------------------------------------------------------------
-- Under evaluation + proposal pending — RFP-first
-- Flow: rfpSubmissions (via summary) -> proposalSubmissions -> submissionApprovals
-----------------------------------------------------------------------
SELECT
    s."rfpSubmissionId",
    s."rfpNumber",
    s."formTemplateId",
    s."formTemplateTitle",
    s."formTemplateCode",
    s."formTemplateVersion",
    s."formTypeId",
    s."formTypeName",
    s."formTypeCode",
    s."rfpStatus",
    s."departmentId",
    s."departmentName",
    s."departmentCode",
    s."rfpSubmittedBy",
    s."rfpSubmittedByEmail",
    s."rfpSubmittedAt",
    s."rfpStartDate",
    s."rfpEndDate",
    s."budgetCurrency",
    s."budgetValue",
    s."fieldCount",
    s."formTemplateFieldCount",
    s."formFields",
    COALESCE(roles.name, s."roleName") AS "roleName",
    -- >>> PATCH: invitedVendorCount
    s."invitedVendorCount",
    -- <<< PATCH: invitedVendorCount
    pending_sa."approvalStatus",
    pending_sa."roleId",
    pending_sa."proposalSubmissionId",
    'proposal'::varchar AS "recordType"
FROM reports.myrfprequestssummaryview s
CROSS JOIN LATERAL (
    SELECT
        ps.id AS "proposalSubmissionId",
        sa."approvalStatus",
        sa."roleId"
    FROM forms."proposalSubmissions" ps
    INNER JOIN workflow."submissionApprovals" sa
        ON sa."proposalSubmissionId" = ps.id
    WHERE ps."rfpSubmissionId" = s."rfpSubmissionId"
      AND COALESCE(ps."isActive", TRUE) = TRUE
      AND sa."proposalSubmissionId" IS NOT NULL
      AND sa."approvalStatus" = 'pending'
    ORDER BY
        ps."createdAt" DESC NULLS LAST,
        sa."updatedAt" DESC NULLS LAST,
        sa.id DESC
    LIMIT 1
) pending_sa
LEFT JOIN "userAccess".roles roles
    ON roles.id = pending_sa."roleId"
WHERE s."rfpStatus"  = 'under evaluation'
  AND pending_sa."proposalSubmissionId" IS NOT NULL;


CREATE OR REPLACE FUNCTION reports.get_rfp_pendingrequest(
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
RETURNS SETOF reports.pendingrfpview
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports.pendingrfpview s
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

    (
        s."proposalSubmissionId" IS NULL
        AND s."rfpSubmissionId" IN
        (
            -----------------------------------------------------------------------
            -- RFP Direct Approver
            -----------------------------------------------------------------------
            SELECT sa."rfpSubmissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = sa."userId"
            WHERE sa."approvalStatus" = 'pending'
              AND sa."rfpSubmissionId" IS NOT NULL
              AND lower(up.email) = lower(p_email)

            UNION

            -----------------------------------------------------------------------
            -- RFP Delegate Approver - Direct
            -- Owner = sa.userId; delegate acts via delegateUserMapping.
            -----------------------------------------------------------------------
            SELECT sa."rfpSubmissionId"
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
              AND sa."rfpSubmissionId" IS NOT NULL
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
            -- RFP Reporting Manager
            -----------------------------------------------------------------------
            SELECT sa."rfpSubmissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN "userAccess"."userProfiles" req
                ON req.id = sa."createdBy"
            LEFT JOIN "userAccess"."userProfiles" pm
                ON pm.id = req."primaryManagerId"
            LEFT JOIN "userAccess"."userProfiles" sm
                ON sm.id = req."secondaryManagerId"
            WHERE sa."approvalStatus" = 'pending'
              AND sa."rfpSubmissionId" IS NOT NULL
              AND sa."isReportingManager" = TRUE
              AND (
                    lower(pm.email) = lower(p_email)
                 OR lower(sm.email) = lower(p_email)
                  )

            UNION

            -----------------------------------------------------------------------
            -- RFP Delegate Approver - Reporting Manager
            -----------------------------------------------------------------------
            SELECT sa."rfpSubmissionId"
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
              AND sa."rfpSubmissionId" IS NOT NULL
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
            -- RFP Role Only (everyone / majority)
            -- Hide if this user already approved in subset.
            -----------------------------------------------------------------------
            SELECT sa."rfpSubmissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN "userAccess"."userMappings" um
                ON um."roleId" = sa."roleId"
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = um."userId"
            WHERE sa."approvalStatus" = 'pending'
              AND sa."rfpSubmissionId" IS NOT NULL
              AND sa."isReportingManager" = FALSE
              AND sa."departmentId" IS NULL
              AND LOWER(up.email) = LOWER(p_email)
              AND NOT EXISTS
              (
                  SELECT 1
                  FROM workflow."submissionApprovalsSubset" sas
                  WHERE sas."rfpSubmissionId" = sa."rfpSubmissionId"
                    AND sas."workflowLevelId" = sa."workflowLevelId"
                    AND sas."userId" = up.id
                    AND sas."approvalStatus" = 'approved'
              )

            UNION

            -----------------------------------------------------------------------
            -- RFP Department + Role Approval (everyone / majority)
            -- Hide if this user already approved in subset.
            -----------------------------------------------------------------------
            SELECT sa."rfpSubmissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN "userAccess"."userMappings" um
                ON um."roleId" = sa."roleId"
               AND um."departmentId" = sa."departmentId"
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = um."userId"
            WHERE sa."approvalStatus" = 'pending'
              AND sa."rfpSubmissionId" IS NOT NULL
              AND LOWER(up.email) = LOWER(p_email)
              AND NOT EXISTS
              (
                  SELECT 1
                  FROM workflow."submissionApprovalsSubset" sas
                  WHERE sas."rfpSubmissionId" = sa."rfpSubmissionId"
                    AND sas."workflowLevelId" = sa."workflowLevelId"
                    AND sas."userId" = up.id
                    AND sas."approvalStatus" = 'approved'
              )

            UNION

            -----------------------------------------------------------------------
            -- RFP Delegate Approver - Role Only
            -----------------------------------------------------------------------
            SELECT sa."rfpSubmissionId"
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
              AND sa."rfpSubmissionId" IS NOT NULL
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
                  WHERE sas."rfpSubmissionId" = sa."rfpSubmissionId"
                    AND sas."workflowLevelId" = sa."workflowLevelId"
                    AND sas."userId" = um."userId"
                    AND sas."approvalStatus" = 'approved'
              )

            UNION

            -----------------------------------------------------------------------
            -- RFP Delegate Approver - Department + Role
            -----------------------------------------------------------------------
            SELECT sa."rfpSubmissionId"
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
              AND sa."rfpSubmissionId" IS NOT NULL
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
                  WHERE sas."rfpSubmissionId" = sa."rfpSubmissionId"
                    AND sas."workflowLevelId" = sa."workflowLevelId"
                    AND sas."userId" = um."userId"
                    AND sas."approvalStatus" = 'approved'
              )
        )
    )

    OR

    (
        s."proposalSubmissionId" IS NOT NULL
        AND s."proposalSubmissionId" IN
        (
            -----------------------------------------------------------------------
            -- Proposal Direct Approver
            -----------------------------------------------------------------------
            SELECT sa."proposalSubmissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = sa."userId"
            WHERE sa."approvalStatus" = 'pending'
              AND sa."proposalSubmissionId" IS NOT NULL
              AND lower(up.email) = lower(p_email)

            UNION

            -----------------------------------------------------------------------
            -- Proposal Delegate Approver - Direct
            -----------------------------------------------------------------------
            SELECT sa."proposalSubmissionId"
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
              AND sa."proposalSubmissionId" IS NOT NULL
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
            -- Proposal Reporting Manager
            -----------------------------------------------------------------------
            SELECT sa."proposalSubmissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN "userAccess"."userProfiles" req
                ON req.id = sa."createdBy"
            LEFT JOIN "userAccess"."userProfiles" pm
                ON pm.id = req."primaryManagerId"
            LEFT JOIN "userAccess"."userProfiles" sm
                ON sm.id = req."secondaryManagerId"
            WHERE sa."approvalStatus" = 'pending'
              AND sa."proposalSubmissionId" IS NOT NULL
              AND sa."isReportingManager" = TRUE
              AND (
                    lower(pm.email) = lower(p_email)
                 OR lower(sm.email) = lower(p_email)
                  )

            UNION

            -----------------------------------------------------------------------
            -- Proposal Delegate Approver - Reporting Manager
            -----------------------------------------------------------------------
            SELECT sa."proposalSubmissionId"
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
              AND sa."proposalSubmissionId" IS NOT NULL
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
            -- Proposal Role Only (everyone / majority)
            -- Hide if this user already approved in subset.
            -----------------------------------------------------------------------
            SELECT sa."proposalSubmissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN "userAccess"."userMappings" um
                ON um."roleId" = sa."roleId"
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = um."userId"
            WHERE sa."approvalStatus" = 'pending'
              AND sa."proposalSubmissionId" IS NOT NULL
              AND sa."isReportingManager" = FALSE
              AND sa."departmentId" IS NULL
              AND LOWER(up.email) = LOWER(p_email)
              AND NOT EXISTS
              (
                  SELECT 1
                  FROM workflow."submissionApprovalsSubset" sas
                  WHERE sas."proposalSubmissionId" = sa."proposalSubmissionId"
                    AND sas."workflowLevelId" = sa."workflowLevelId"
                    AND sas."userId" = up.id
                    AND sas."approvalStatus" = 'approved'
              )

            UNION

            -----------------------------------------------------------------------
            -- Proposal Department + Role Approval (everyone / majority)
            -- Hide if this user already approved in subset.
            -----------------------------------------------------------------------
            SELECT sa."proposalSubmissionId"
            FROM workflow."submissionApprovals" sa
            INNER JOIN "userAccess"."userMappings" um
                ON um."roleId" = sa."roleId"
               AND um."departmentId" = sa."departmentId"
            INNER JOIN "userAccess"."userProfiles" up
                ON up.id = um."userId"
            WHERE sa."approvalStatus" = 'pending'
              AND sa."proposalSubmissionId" IS NOT NULL
              AND LOWER(up.email) = LOWER(p_email)
              AND NOT EXISTS
              (
                  SELECT 1
                  FROM workflow."submissionApprovalsSubset" sas
                  WHERE sas."proposalSubmissionId" = sa."proposalSubmissionId"
                    AND sas."workflowLevelId" = sa."workflowLevelId"
                    AND sas."userId" = up.id
                    AND sas."approvalStatus" = 'approved'
              )

            UNION

            -----------------------------------------------------------------------
            -- Proposal Delegate Approver - Role Only
            -----------------------------------------------------------------------
            SELECT sa."proposalSubmissionId"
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
              AND sa."proposalSubmissionId" IS NOT NULL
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
                  WHERE sas."proposalSubmissionId" = sa."proposalSubmissionId"
                    AND sas."workflowLevelId" = sa."workflowLevelId"
                    AND sas."userId" = um."userId"
                    AND sas."approvalStatus" = 'approved'
              )

            UNION

            -----------------------------------------------------------------------
            -- Proposal Delegate Approver - Department + Role
            -----------------------------------------------------------------------
            SELECT sa."proposalSubmissionId"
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
              AND sa."proposalSubmissionId" IS NOT NULL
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
                  WHERE sas."proposalSubmissionId" = sa."proposalSubmissionId"
                    AND sas."workflowLevelId" = sa."workflowLevelId"
                    AND sas."userId" = um."userId"
                    AND sas."approvalStatus" = 'approved'
              )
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
        AND s."rfpStartDate" = p_contract_start_date
    )
    OR
    (
        p_contract_end_date IS NOT NULL
        AND s."rfpStartDate" >= p_contract_start_date
        AND s."rfpEndDate" <= p_contract_end_date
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
    p_department_name IS NULL
    OR trim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || trim(p_department_name) || '%'
    OR lower(trim(s."departmentCode")) = lower(trim(p_department_name))
)

ORDER BY
    s."rfpSubmittedAt" DESC,
    s."rfpSubmissionId",
    s."proposalSubmissionId"

LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;


-- ============================================================================
-- RFP My Approved list
--
-- Objects:
--   reports.approvedrfpview
--   reports.get_rfp_approvedrequest
--
-- Rules:
--   - RFP details only (from myrfprequestssummaryview)
--   - One row per rfpSubmissionId
--   - Visible if the caller approved RFP workflow (rfpSubmissionId)
--     OR proposal workflow (proposalSubmissionId → parent RFP)
--   - Uses submissionApprovalsHistory (+ subset for everyone/majority)
-- ============================================================================

DROP FUNCTION IF EXISTS reports.get_rfp_approvedrequest(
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

DROP VIEW IF EXISTS reports.approvedrfpsubmission;
DROP VIEW IF EXISTS reports.approvedrfpview;

CREATE VIEW reports.approvedrfpview AS
SELECT DISTINCT ON (s."rfpSubmissionId")
    s."rfpSubmissionId",
    s."rfpNumber",
    s."formTemplateId",
    s."formTemplateTitle",
    s."formTemplateCode",
    s."formTemplateVersion",
    s."formTypeId",
    s."formTypeName",
    s."formTypeCode",
    s."rfpStatus",
    s."departmentId",
    s."departmentName",
    s."departmentCode",
    s."rfpSubmittedBy",
    s."rfpSubmittedByEmail",
    s."rfpSubmittedAt",
    s."rfpStartDate",
    s."rfpEndDate",
    s."budgetCurrency",
    s."budgetValue",
    s."fieldCount",
    s."formTemplateFieldCount",
    s."formFields",
    s."roleName",
    -- >>> PATCH: invitedVendorCount
    s."invitedVendorCount",
    -- <<< PATCH: invitedVendorCount
    sh."approvalStatus",
    sh."roleId",
    COALESCE(sh."proposalSubmissionId", sa."proposalSubmissionId") AS "proposalSubmissionId",
    CASE
        WHEN COALESCE(sh."proposalSubmissionId", sa."proposalSubmissionId") IS NOT NULL
            THEN 'proposal'::varchar
        ELSE 'rfp'::varchar
    END AS "recordType"
FROM reports.myrfprequestssummaryview s
INNER JOIN workflow."submissionApprovalsHistory" sh
    ON sh."approvalStatus" = 'approved'
   AND sh."sourceType" = 'approval'
   AND (
        sh."rfpSubmissionId" = s."rfpSubmissionId"
        OR EXISTS (
            SELECT 1
            FROM forms."proposalSubmissions" ps
            WHERE ps."rfpSubmissionId" = s."rfpSubmissionId"
              AND ps.id = sh."proposalSubmissionId"
        )
        OR EXISTS (
            SELECT 1
            FROM workflow."submissionApprovals" sa0
            WHERE sa0.id = sh."sourceId"
              AND (
                    sa0."rfpSubmissionId" = s."rfpSubmissionId"
                    OR EXISTS (
                        SELECT 1
                        FROM forms."proposalSubmissions" ps0
                        WHERE ps0.id = sa0."proposalSubmissionId"
                          AND ps0."rfpSubmissionId" = s."rfpSubmissionId"
                    )
                  )
        )
      )
LEFT JOIN workflow."submissionApprovals" sa
    ON sa.id = sh."sourceId"
ORDER BY
    s."rfpSubmissionId",
    sh."historyAt" DESC,
    sh.id DESC;


CREATE OR REPLACE FUNCTION reports.get_rfp_approvedrequest(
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
RETURNS SETOF reports.approvedrfpview
LANGUAGE sql
STABLE
AS $$
SELECT s.*
FROM reports.approvedrfpview s
INNER JOIN forms."formTemplates" ft
    ON ft.id = s."formTemplateId"
WHERE
s."rfpSubmissionId" IN
(
    -----------------------------------------------------------------------
    -- RFP Direct Approver (history)
    -----------------------------------------------------------------------
    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- RFP Delegate Approver (history)
    -----------------------------------------------------------------------
    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- RFP Reporting Manager (history)
    -----------------------------------------------------------------------
    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."isReportingManager" = TRUE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- RFP Delegate Approver - Reporting Manager (history)
    -----------------------------------------------------------------------
    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."isReportingManager" = TRUE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- RFP Role Only — anyone (history) / everyone|majority (subset)
    -----------------------------------------------------------------------
    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."rfpSubmissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."userId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NULL
      AND sas."isActive" = TRUE
      AND sas."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."rfpSubmissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."delegateUserId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NOT NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NULL
      AND sas."isActive" = TRUE
      AND sas."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- RFP Department + Role — anyone (history) / everyone|majority (subset)
    -----------------------------------------------------------------------
    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NOT NULL
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId")
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NOT NULL
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND COALESCE(sh."rfpSubmissionId", sa."rfpSubmissionId") IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."rfpSubmissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."userId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NOT NULL
      AND sas."isActive" = TRUE
      AND sas."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT sas."rfpSubmissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."delegateUserId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NOT NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NOT NULL
      AND sas."isActive" = TRUE
      AND sas."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    -----------------------------------------------------------------------
    -- Proposal approvals → parent RFP (history + subset)
    -----------------------------------------------------------------------
    SELECT ps."rfpSubmissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    INNER JOIN forms."proposalSubmissions" ps
        ON ps.id = COALESCE(sh."proposalSubmissionId", sa."proposalSubmissionId")
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND ps."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT ps."rfpSubmissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    INNER JOIN forms."proposalSubmissions" ps
        ON ps.id = COALESCE(sh."proposalSubmissionId", sa."proposalSubmissionId")
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND ps."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT ps."rfpSubmissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    INNER JOIN forms."proposalSubmissions" ps
        ON ps.id = COALESCE(sh."proposalSubmissionId", sa."proposalSubmissionId")
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."isReportingManager" = TRUE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND ps."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT ps."rfpSubmissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    INNER JOIN forms."proposalSubmissions" ps
        ON ps.id = COALESCE(sh."proposalSubmissionId", sa."proposalSubmissionId")
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."isReportingManager" = TRUE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND ps."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT ps."rfpSubmissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    INNER JOIN forms."proposalSubmissions" ps
        ON ps.id = COALESCE(sh."proposalSubmissionId", sa."proposalSubmissionId")
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND ps."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT ps."rfpSubmissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    INNER JOIN forms."proposalSubmissions" ps
        ON ps.id = COALESCE(sh."proposalSubmissionId", sa."proposalSubmissionId")
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NULL
      AND COALESCE(sh."isReportingManager", FALSE) = FALSE
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND ps."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT ps."rfpSubmissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."userId"
    INNER JOIN forms."proposalSubmissions" ps
        ON ps.id = sas."proposalSubmissionId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NULL
      AND sas."isActive" = TRUE
      AND sas."proposalSubmissionId" IS NOT NULL
      AND ps."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT ps."rfpSubmissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."delegateUserId"
    INNER JOIN forms."proposalSubmissions" ps
        ON ps.id = sas."proposalSubmissionId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NOT NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NULL
      AND sas."isActive" = TRUE
      AND sas."proposalSubmissionId" IS NOT NULL
      AND ps."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT ps."rfpSubmissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."userId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    INNER JOIN forms."proposalSubmissions" ps
        ON ps.id = COALESCE(sh."proposalSubmissionId", sa."proposalSubmissionId")
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NOT NULL
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND ps."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT ps."rfpSubmissionId"
    FROM workflow."submissionApprovalsHistory" sh
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sh."delegateUserId"
    LEFT JOIN workflow."submissionApprovals" sa
        ON sa.id = sh."sourceId"
       AND sh."sourceType" = 'approval'
    INNER JOIN forms."proposalSubmissions" ps
        ON ps.id = COALESCE(sh."proposalSubmissionId", sa."proposalSubmissionId")
    WHERE sh."approvalStatus" = 'approved'
      AND sh."sourceType" = 'approval'
      AND sh."userId" IS NOT NULL
      AND sh."delegateUserId" IS NOT NULL
      AND sh."roleId" IS NOT NULL
      AND sh."departmentId" IS NOT NULL
      AND COALESCE(lower(sh."groupApprovalResolution"), 'anyone')
          NOT IN ('everyone', 'majority')
      AND ps."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT ps."rfpSubmissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."userId"
    INNER JOIN forms."proposalSubmissions" ps
        ON ps.id = sas."proposalSubmissionId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NOT NULL
      AND sas."isActive" = TRUE
      AND sas."proposalSubmissionId" IS NOT NULL
      AND ps."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)

    UNION

    SELECT ps."rfpSubmissionId"
    FROM workflow."submissionApprovalsSubset" sas
    INNER JOIN "userAccess"."userProfiles" up
        ON up.id = sas."delegateUserId"
    INNER JOIN forms."proposalSubmissions" ps
        ON ps.id = sas."proposalSubmissionId"
    WHERE sas."approvalStatus" = 'approved'
      AND sas."userId" IS NOT NULL
      AND sas."delegateUserId" IS NOT NULL
      AND sas."roleId" IS NOT NULL
      AND sas."departmentId" IS NOT NULL
      AND sas."isActive" = TRUE
      AND sas."proposalSubmissionId" IS NOT NULL
      AND ps."rfpSubmissionId" IS NOT NULL
      AND lower(up.email) = lower(p_email)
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
    OR
    (
        p_form_template_id IS NULL
        AND ft.status = 'published'
    )
)

AND
(
    p_contract_start_date IS NULL
    OR
    (
        p_contract_end_date IS NULL
        AND s."rfpStartDate" = p_contract_start_date
    )
    OR
    (
        p_contract_end_date IS NOT NULL
        AND s."rfpStartDate" >= p_contract_start_date
        AND s."rfpEndDate" <= p_contract_end_date
    )
)

AND
(
    p_budget_currency IS NULL
    OR lower(btrim(s."budgetCurrency")) = lower(btrim(p_budget_currency))
)

AND
(
    p_budget_value IS NULL
    OR s."budgetValue" = p_budget_value
)

AND
(
    p_department_name IS NULL
    OR btrim(p_department_name) = ''
    OR s."departmentName" ILIKE '%' || btrim(p_department_name) || '%'
    OR lower(btrim(s."departmentCode")) = lower(btrim(p_department_name))
)

ORDER BY
    s."rfpSubmittedAt" DESC,
    s."rfpSubmissionId"

LIMIT p_page_size
OFFSET ((p_page_number - 1) * p_page_size);
$$;

-- ============================================================================
-- ai.userFeedback: promptLimit + status
-- ============================================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'user_feedback_status'
          AND n.nspname = 'ai'
    ) THEN
        CREATE TYPE ai.user_feedback_status AS ENUM (
            'submitted',
            'skipped'
        );
    END IF;
END
$$;

ALTER TABLE ai."userFeedback"
    ADD COLUMN IF NOT EXISTS "promptLimit" INTEGER NOT NULL,
    ADD COLUMN IF NOT EXISTS status ai.user_feedback_status NOT NULL;


--------------------------------------------------------------------------------
-- ORIGINAL: V105__rfp_history_scripts.sql  (Flyway V105)
--------------------------------------------------------------------------------

-- ============================================================
-- RFP No Proposals Status
-- Add status when the submission deadline has passed and
-- zero proposals have been submitted.
-- ============================================================

ALTER TYPE forms.rfp_status
ADD VALUE IF NOT EXISTS 'no proposals received'
AFTER 'closed';


-- ============================================================
-- Notification Template Types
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
    'RFP No Proposals',
    'rfp_no_proposals',
    'Sent when the RFP submission deadline is reached and no proposals were submitted.',
    '"{{recipient_name}}", "{{rfp_name}}", "{{submission_deadline}}"',
    TRUE
),
(
    'RFP Deadline Extended',
    'rfp_deadline_extended',
    'Sent when the RFP requestor extends the submission deadline after no proposals.',
    '"{{recipient_name}}", "{{rfp_name}}", "{{submission_deadline}}", "{{previous_deadline}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;


-- ============================================================
-- Notification Templates
-- ============================================================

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
FROM
(
    VALUES
    (
        'rfp_no_proposals',
        'RFP No Proposals Template',
        'No proposals received — {{rfp_name}}',
        $html$
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#111;">
    <p>Dear {{recipient_name}},</p>

    <p>
        The submission deadline for
        <strong>{{rfp_name}}</strong>
        has been reached and no proposals have been submitted yet.
    </p>

    <p>
        <strong>Submission deadline:</strong>
        {{submission_deadline}}
    </p>

    <p>
        The requestor may extend the deadline.
        You will be notified if a new date is set.
    </p>

    <p>
        Regards,<br>
        <strong>CLM Team</strong>
    </p>
</div>
$html$
    ),
    (
        'rfp_deadline_extended',
        'RFP Deadline Extended Template',
        'Submission deadline extended — {{rfp_name}}',
        $html$
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;color:#111;">
    <p>Dear {{recipient_name}},</p>

    <p>
        The submission deadline for
        <strong>{{rfp_name}}</strong>
        has been extended.
    </p>

    <ul>
        <li>
            <strong>Previous deadline:</strong>
            {{previous_deadline}}
        </li>
        <li>
            <strong>New deadline:</strong>
            {{submission_deadline}}
        </li>
    </ul>

    <p>
        Vendors may submit proposals until the new deadline once the RFP is open again.
    </p>

    <p>
        Regards,<br>
        <strong>CLM Team</strong>
    </p>
</div>
$html$
    )
) AS s(code, name, subject, message)
INNER JOIN notifications."notificationTemplateTypes" t
    ON t.code = s.code
WHERE NOT EXISTS
(
    SELECT 1
    FROM notifications."notificationTemplates" nt
    WHERE nt."templateTypeId" = t.id
      AND nt."isDefault" = TRUE
);


-- ============================================================
-- Add askFeedbackPromptLimit to feedbackQuestions
-- ============================================================

ALTER TABLE ai."feedbackQuestions"
ADD COLUMN "askFeedbackPromptLimit" INT;


-- ============================================================
-- RFP Submission Audit History Function
-- ============================================================

CREATE OR REPLACE FUNCTION forms.get_rfp_submission_audit_history(
    p_source_id UUID
)
RETURNS TABLE(
    "sourceId" UUID,
    status VARCHAR,
    "userName" VARCHAR,
    "userEmail" VARCHAR,
    "updatedAt" TIMESTAMP WITHOUT TIME ZONE,
    "Department" VARCHAR,
    "Role" VARCHAR
)
LANGUAGE sql
AS $function$

WITH history AS
(
    SELECT
        a."sourceId",

        CASE
    WHEN LAG(a."rfpStatus"::varchar) OVER
    (
        PARTITION BY a."sourceId"
        ORDER BY a."updatedAt"
    ) IN ('draft', 'open')
     AND a."rfpStatus"::varchar = 'pending approval'
    THEN 'initiated'

    WHEN LAG(a."rfpStatus"::varchar) OVER
    (
        PARTITION BY a."sourceId"
        ORDER BY a."updatedAt"
    ) = 'refer back'
     AND a."rfpStatus"::varchar = 'pending approval'
    THEN 'reinitiated'

    ELSE a."rfpStatus"::varchar
END AS status,

        a."userName",
        a."userEmail",
        a."updatedAt",
        d.name AS "Department",
        ''::VARCHAR AS "Role"

    FROM forms."rfpSubmissionsHistory" a

    INNER JOIN "userAccess".departments d
        ON d.id = a."department"
    WHERE a."sourceId" = p_source_id
),

filtered AS
(
    SELECT h.*
    FROM history h
    WHERE h.status NOT IN
    (
        'submitted',
        'pending approval',
        'esign-initiated',
        'open'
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
        WHEN d.status IN ('awarded', 'rejected', 'cancelled')
        THEN ''
        ELSE d."userName"
    END AS "userName",

    CASE
        WHEN d.status IN ('awarded', 'rejected', 'cancelled')
        THEN ''
        ELSE d."userEmail"
    END AS "userEmail",

    d."updatedAt",
    d."Department",
    d."Role"

FROM deduped d

WHERE NOT
(
    d.status = d.prev_status
    AND d."userEmail" IS NOT DISTINCT FROM d.prev_user_email
)

AND d.status NOT IN ('refer back')

ORDER BY d."updatedAt";

$function$;





-- ============================================================
-- Make submissionId nullable in submission approvals history
-- ============================================================

ALTER TABLE workflow."submissionApprovalsHistory"
ALTER COLUMN "submissionId" DROP NOT NULL;


-- ============================================================================
-- RFP approval timeline (same shape as workflow.get_submission_approval_history)
-- Filter: submissionApprovalsHistory.rfpSubmissionId
-- ============================================================================

DROP FUNCTION IF EXISTS workflow.get_rfp_submission_approval_history(uuid);

CREATE OR REPLACE FUNCTION workflow.get_rfp_submission_approval_history(p_submission_id uuid)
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
            LEFT JOIN forms."rfpSubmissions" rf
                ON rf.id = a."rfpSubmissionId"
            LEFT JOIN master.organisations o
                ON o.id IS NULL
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'approval'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."rfpSubmissionId" = p_submission_id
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
                NULL::character varying AS "Vendor",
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
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'approval'
              AND a."approvalStatus" IN ('esign-initiated', 'approved')
              AND a."rfpSubmissionId" = p_submission_id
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
                NULL::character varying AS "Vendor",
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
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'subset'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."rfpSubmissionId" = p_submission_id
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
                NULL::character varying AS "Vendor",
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
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'subset'
              AND a."approvalStatus" IN ('esign-initiated', 'approved')
              AND a."rfpSubmissionId" = p_submission_id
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
$function$;


-- ============================================================
-- RFP Submission Activity History Function
-- ============================================================

CREATE OR REPLACE FUNCTION forms.get_rfp_submission_activity_history(
    p_submission_id UUID
)
RETURNS TABLE(
    submissionid UUID,
    status VARCHAR,
    "userName" VARCHAR,
    "userEmail" VARCHAR,
    activity_on TIMESTAMP WITH TIME ZONE,
    "Department" VARCHAR,
    "Role" VARCHAR,
    "SortOrder" INTEGER
)
LANGUAGE sql
STABLE
AS $function$

    -- ========================================================
    -- Submission History
    -- ========================================================

    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        1 AS "SortOrder"

    FROM forms.get_rfp_submission_audit_history(p_submission_id)

    WHERE status NOT IN (
        'awarded',
        'rejected',
        'cancelled'
    )


    UNION ALL


    -- ========================================================
    -- Approval History
    -- ========================================================

    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        2 AS "SortOrder"

    FROM workflow.get_rfp_submission_approval_history(p_submission_id)

    WHERE status IS NOT NULL


    UNION ALL


    -- ========================================================
    -- Submission Completed / Executed
    -- ========================================================

    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt" AS activity_on,
        "Department",
        "Role",
        3 AS "SortOrder"

    FROM forms.get_rfp_submission_audit_history(p_submission_id)

    WHERE status IN (
        'awarded',
        'rejected',
        'cancelled'
    )


    ORDER BY
        activity_on ASC,
        "SortOrder" ASC;

$function$;


-- ============================================================================
-- Proposal approval timeline (same shape as workflow.get_submission_approval_history)
-- Filter: submissionApprovalsHistory.proposalSubmissionId
-- ============================================================================

DROP FUNCTION IF EXISTS workflow.get_proposal_submission_approval_history(uuid);

CREATE OR REPLACE FUNCTION workflow.get_proposal_submission_approval_history(p_submission_id uuid)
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
            -- Approval — non-eSign actions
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
            LEFT JOIN forms."proposalSubmissions" ps
                ON ps.id = a."proposalSubmissionId"
            LEFT JOIN master.organisations o
                ON o.id = ps."vendorId"
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'approval'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."proposalSubmissionId" = p_submission_id
              AND a."esignInitiatedAt" IS NULL
              AND a."actionAt" IS NOT NULL

            UNION ALL

            ----------------------------------------------------------------------
            -- Approval — eSign actions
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
            LEFT JOIN forms."proposalSubmissions" ps
                ON ps.id = a."proposalSubmissionId"
            LEFT JOIN master.organisations o
                ON o.id = ps."vendorId"
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'approval'
              AND a."approvalStatus" IN ('esign-initiated', 'approved')
              AND a."proposalSubmissionId" = p_submission_id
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
            LEFT JOIN forms."proposalSubmissions" ps
                ON ps.id = a."proposalSubmissionId"
            LEFT JOIN master.organisations o
                ON o.id = ps."vendorId"
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'subset'
              AND a."approvalStatus" IN ('approved', 'rejected', 'referback')
              AND a."proposalSubmissionId" = p_submission_id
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
            LEFT JOIN forms."proposalSubmissions" ps
                ON ps.id = a."proposalSubmissionId"
            LEFT JOIN master.organisations o
                ON o.id = ps."vendorId"
            LEFT JOIN "userAccess".departments d
                ON d.id = a."departmentId"
            LEFT JOIN "userAccess".roles r
                ON r.id = a."roleId"
            left join "userAccess"."userProfiles" up on up.id=a."userId" 
            WHERE a."sourceType" = 'subset'
              AND a."approvalStatus" IN ('esign-initiated', 'approved')
              AND a."proposalSubmissionId" = p_submission_id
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
$function$;


DROP FUNCTION IF EXISTS forms.get_proposal_submission_audit_history(uuid);

CREATE OR REPLACE FUNCTION forms.get_proposal_submission_audit_history(
    p_source_id uuid
)
RETURNS TABLE(
    "sourceId" uuid,
    status character varying,
    "userName" character varying,
    "userEmail" character varying,
    "updatedAt" timestamp without time zone,
    "Department" character varying,
    "Role" character varying,
    "Vendor" character varying
)
LANGUAGE sql
AS $function$

WITH history AS
(
    SELECT
        a."sourceId",

        CASE
            WHEN LAG(a.status::varchar) OVER
            (
                PARTITION BY a."sourceId"
                ORDER BY a."updatedAt"
            ) IN ('draft', 'submitted')
            AND a.status::varchar = 'pending approval'
            THEN 'initiated'

            WHEN LAG(a.status::varchar) OVER
            (
                PARTITION BY a."sourceId"
                ORDER BY a."updatedAt"
            ) IN ('refer back', 'referback')
            AND a.status::varchar = 'pending approval'
            THEN 'reinitiated'

            ELSE a.status::varchar
        END AS status,

        a."userName",
        a."userEmail",
        a."updatedAt",

        ''::VARCHAR AS "Department",
        ''::VARCHAR AS "Role",

        o."organisationName" AS "Vendor"

    FROM forms."proposalSubmissionsHistory" a

    LEFT JOIN master.organisations o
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
        'open',
        'pending approval',
        'under review'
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
    d."userName",
    d."userEmail",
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

AND d.status NOT IN
(
    'refer back',
    'referback'
)

ORDER BY d."updatedAt";

$function$;


DROP FUNCTION IF EXISTS forms.get_proposal_submission_activity_history(uuid);

CREATE OR REPLACE FUNCTION forms.get_proposal_submission_activity_history(p_submission_id uuid)
 RETURNS TABLE(submissionid uuid, status character varying, "userName" character varying, "userEmail" character varying, activity_on timestamp with time zone, "Department" character varying, "Role" character varying, "Vendor" character varying, "SortOrder" integer)
 LANGUAGE sql
 STABLE
AS $function$

    -- Submission History
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt"::timestamptz AS activity_on,
        "Department",
        "Role",
        NULL::character varying AS "Vendor",
        1 AS "SortOrder"
    FROM forms.get_proposal_submission_audit_history(p_submission_id)
    WHERE status NOT IN ('selected', 'rejected', 'withdrawn')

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
    FROM workflow.get_proposal_submission_approval_history(p_submission_id)
    WHERE status IS NOT NULL

    UNION ALL

    -- Submission Selected / Rejected / Withdrawn
    SELECT
        "sourceId" AS submissionid,
        status,
        "userName",
        "userEmail",
        "updatedAt"::timestamptz AS activity_on,
        "Department",
        "Role",
        NULL::character varying AS "Vendor",
        3 AS "SortOrder"
    FROM forms.get_proposal_submission_audit_history(p_submission_id)
    WHERE status IN ('selected', 'rejected', 'withdrawn')

    ORDER BY
        activity_on ASC,
        "SortOrder" ASC;

$function$;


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
    'RFP Submitted for Approval',
    'RFP_SUBMITTED',
    'Sent when an RFP is submitted for approval.',
    '"{{user_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{submitted_date}}", "{{action_link}}"',
    TRUE
),
(
    'RFP Approved',
    'RFP_APPROVED',
    'Sent when an RFP is approved.',
    '"{{user_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{action_link}}"',
    TRUE
),
(
    'RFP Referred Back',
    'RFP_REFER_BACK',
    'Sent when an RFP is referred back for revision.',
    '"{{user_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{reason}}", "{{action_link}}"',
    TRUE
),
(
    'RFP Rejected',
    'RFP_REJECTED',
    'Sent when an RFP is rejected.',
    '"{{user_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{reason}}"',
    TRUE
),
(
    'RFP Published',
    'RFP_PUBLISHED',
    'Sent when an RFP is published.',
    '"{{user_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{submission_deadline}}", "{{action_link}}"',
    TRUE
),
(
    'Vendor Invited',
    'VENDOR_INVITED',
    'Sent when a vendor is invited to an RFP.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{organisation_name}}", "{{submission_deadline}}", "{{action_link}}"',
    TRUE
),
(
    'Vendor Reminder',
    'VENDOR_REMINDER',
    'Sent as a reminder for a vendor to respond to an RFP.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{submission_deadline}}", "{{action_link}}"',
    TRUE
),
(
    'Vendor Invitation Expired',
    'VENDOR_INVITATION_EXPIRED',
    'Sent when a vendor invitation has expired.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{expiry_date}}"',
    TRUE
),
(
    'Clarification Raised',
    'CLARIFICATION_RAISED',
    'Sent when a clarification is raised.',
    '"{{user_name}}", "{{rfp_name}}", "{{clarification_subject}}", "{{action_link}}"',
    TRUE
),
(
    'Clarification Responded',
    'CLARIFICATION_RESPONDED',
    'Sent when a clarification is responded to.',
    '"{{user_name}}", "{{rfp_name}}", "{{clarification_subject}}", "{{action_link}}"',
    TRUE
),
(
    'Evaluator Requested Clarification',
    'EVALUATOR_CLARIFICATION_REQUESTED',
    'Sent when an evaluator requests clarification from a vendor.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{clarification_subject}}", "{{action_link}}"',
    TRUE
),
(
    'Vendor Responded to Clarification',
    'EVALUATOR_CLARIFICATION_RESPONDED',
    'Sent when a vendor responds to an evaluator clarification.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{clarification_subject}}", "{{action_link}}"',
    TRUE
),
(
    'Proposal Submitted',
    'PROPOSAL_SUBMITTED',
    'Sent when a proposal is submitted.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{proposal_code}}", "{{submitted_date}}", "{{action_link}}"',
    TRUE
),
(
    'Proposal Resubmitted',
    'PROPOSAL_RESUBMITTED',
    'Sent when a proposal is resubmitted.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{proposal_code}}", "{{submitted_date}}", "{{action_link}}"',
    TRUE
),
(
    'Proposal Submission Closed',
    'PROPOSAL_SUBMISSION_CLOSED',
    'Sent when proposal submission is closed for an RFP.',
    '"{{user_name}}", "{{rfp_name}}", "{{rfp_number}}", "{{closed_date}}"',
    TRUE
),
(
    'Evaluation Assigned',
    'EVALUATION_ASSIGNED',
    'Sent when an evaluation is assigned.',
    '"{{user_name}}", "{{rfp_name}}", "{{proposal_code}}", "{{vendor_name}}", "{{action_link}}"',
    TRUE
),
(
    'Evaluation Completed',
    'EVALUATION_COMPLETED',
    'Sent when an evaluation is completed.',
    '"{{user_name}}", "{{rfp_name}}", "{{proposal_code}}", "{{vendor_name}}", "{{action_link}}"',
    TRUE
),
(
    'Evaluation Referred Back',
    'EVALUATION_REFER_BACK',
    'Sent when an evaluation is referred back.',
    '"{{user_name}}", "{{rfp_name}}", "{{proposal_code}}", "{{reason}}", "{{action_link}}"',
    TRUE
),
(
    'Final Approval Assigned',
    'FINAL_APPROVAL_ASSIGNED',
    'Sent when final approval is assigned for a proposal.',
    '"{{user_name}}", "{{rfp_name}}", "{{proposal_code}}", "{{vendor_name}}", "{{action_link}}"',
    TRUE
),
(
    'Proposal Awarded',
    'PROPOSAL_AWARDED',
    'Sent when a proposal is awarded.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{proposal_code}}", "{{action_link}}"',
    TRUE
),
(
    'Proposal Not Selected',
    'PROPOSAL_NOT_SELECTED',
    'Sent when a proposal is not selected.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{proposal_code}}"',
    TRUE
),
(
    'Contract Creation Required',
    'CONTRACT_CREATION_REQUIRED',
    'Sent when a contract must be created after award.',
    '"{{user_name}}", "{{vendor_name}}", "{{rfp_name}}", "{{proposal_code}}", "{{action_link}}"',
    TRUE
),
(
    'Contract Created',
    'CONTRACT_CREATED',
    'Sent when a contract is created from an awarded proposal.',
    '"{{user_name}}", "{{contract_id}}", "{{vendor_name}}", "{{rfp_name}}", "{{action_link}}"',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

--------------------------------------------------------------------------------
-- ORIGINAL: V106__notification_templatetypes_update.sql  (Flyway V106)
--------------------------------------------------------------------------------

ALTER TABLE ai."feedbackQuestions"
ADD COLUMN IF NOT EXISTS "isEnabled" BOOLEAN DEFAULT TRUE;

UPDATE ai."feedbackQuestions"
SET "askFeedbackPromptLimit" = 50;


UPDATE notifications."notificationTemplateTypes"
SET "code" = LOWER("code")
WHERE "code" IN (
    'RFP_SUBMITTED',
    'RFP_APPROVED',
    'RFP_REFER_BACK',
    'RFP_REJECTED',
    'RFP_PUBLISHED',
    'VENDOR_INVITED',
    'VENDOR_REMINDER',
    'VENDOR_INVITATION_EXPIRED',
    'CLARIFICATION_RAISED',
    'CLARIFICATION_RESPONDED',
    'EVALUATOR_CLARIFICATION_REQUESTED',
    'EVALUATOR_CLARIFICATION_RESPONDED',
    'PROPOSAL_SUBMITTED',
    'PROPOSAL_RESUBMITTED',
    'PROPOSAL_SUBMISSION_CLOSED',
    'EVALUATION_ASSIGNED',
    'EVALUATION_COMPLETED',
    'EVALUATION_REFER_BACK',
    'FINAL_APPROVAL_ASSIGNED',
    'PROPOSAL_AWARDED',
    'PROPOSAL_NOT_SELECTED',
    'CONTRACT_CREATION_REQUIRED',
    'CONTRACT_CREATED'
);
