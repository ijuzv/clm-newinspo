-- V13__rfp_proposal_ai_permissions.sql-- Theme: RFP, proposal, AI schema, permissions-- Original Flyway range: V80 through V85 (contiguous, original order)-- Safe for a FRESH empty database only.
--------------------------------------------------------------------------------
-- ORIGINAL: V80__rfp_schema_scripts.sql  (Flyway V80)
--------------------------------------------------------------------------------
-- devuser creation 

CREATE USER devuser WITH PASSWORD 'sst@12345';

-- ============================================================
-- RFP Management - Enum Types
-- ============================================================


-- ============================================================
-- RFP Category
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n
            ON n.oid = t.typnamespace
        WHERE t.typname = 'rfp_category'
          AND n.nspname = 'forms'
    ) THEN

        CREATE TYPE forms.rfp_category AS ENUM (
            'it & software',
            'it & hardware',
            'cloud & infrastructure',
            'professional services',
            'consulting services',
            'marketing & advertising',
            'staffing & recruitment',
            'facilities & maintenance',
            'construction',
            'equipment & machinery',
            'logistics & transportation',
            'security services',
            'legal services',
            'finance & accounting',
            'training & education',
            'other'
        );

    END IF;
END
$$;


-- ============================================================
-- RFP Type
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n
            ON n.oid = t.typnamespace
        WHERE t.typname = 'rfp_type'
          AND n.nspname = 'forms'
    ) THEN

        CREATE TYPE forms.rfp_type AS ENUM (
            'product',
            'service',
            'software',
            'consulting',
            'professional service',
            'construction',
            'other'
        );

    END IF;
END
$$;


-- ============================================================
-- RFP Priority
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n
            ON n.oid = t.typnamespace
        WHERE t.typname = 'rfp_priority'
          AND n.nspname = 'forms'
    ) THEN

        CREATE TYPE forms.rfp_priority AS ENUM (
            'low',
            'medium',
            'high',
            'critical'
        );

    END IF;
END
$$;


-- ============================================================
-- RFP Budget Type
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n
            ON n.oid = t.typnamespace
        WHERE t.typname = 'rfp_budget_type'
          AND n.nspname = 'forms'
    ) THEN

        CREATE TYPE forms.rfp_budget_type AS ENUM (
            'fixed',
            'range',
            'not disclosed',
            'to be determined'
        );

    END IF;
END
$$;


-- ============================================================
-- RFP Status
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n
            ON n.oid = t.typnamespace
        WHERE t.typname = 'rfp_status'
          AND n.nspname = 'forms'
    ) THEN

        CREATE TYPE forms.rfp_status AS ENUM (
            'draft',
            'pending approval',
            'published',
            'open',
            'refer back',
            'closed',
            'under evaluation',
            'awarded',
            'rejected',
            'cancelled'
        );

    END IF;
END
$$;


-- ============================================================
-- Vendor Invitation Status
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n
            ON n.oid = t.typnamespace
        WHERE t.typname = 'vendor_invitation_status'
          AND n.nspname = 'forms'
    ) THEN

        CREATE TYPE forms.vendor_invitation_status AS ENUM (
            'invited',
            'viewed',
            'responded',
            'declined',
            'expired'
        );

    END IF;
END
$$;

-- ============================================================
-- Create RFP Submissions
-- ============================================================

CREATE TABLE IF NOT EXISTS forms."rfpSubmissions"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    "rfpName" VARCHAR(50),
    "rfpNumber" VARCHAR(25),
    "rfpCategory" forms.rfp_category,
    "rfpType" forms.rfp_type,
    priority forms.rfp_priority,

    description TEXT,
    "scopeOfWork" TEXT,
    "businessRequirements" TEXT,
    "expectedDeliverables" TEXT,
    "requiredServices" TEXT,
    "expectedOutcomes" TEXT,

    "requesterName" VARCHAR(50),
    "requesterEmail" VARCHAR(50),

    department UUID,

    "submissionStartDate" DATE,
    "submissionDeadline" DATE,
    "evaluationStartDate" DATE,

    "budgetType" forms.rfp_budget_type,
    "maximumBudget" NUMERIC(12, 2),
    currency VARCHAR(10),
    "taxIncluded" BOOLEAN DEFAULT TRUE,

    "rfpStatus" forms.rfp_status,
    "evaluationComments" TEXT,

    "isEvaluationCriteriaEnabled" BOOLEAN DEFAULT FALSE,

    "rfpTemplateId" UUID,
    "proposalTemplateId" UUID,
    "evaluationTemplateId" UUID,

    "isActive" BOOLEAN DEFAULT TRUE,

    "createdBy" UUID,
    "updatedBy" UUID,

    "createdAt" TIMESTAMPTZ DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT "rfpSubmissions_pkey"
        PRIMARY KEY (id),

    CONSTRAINT "uq_rfp_submissions_number"
        UNIQUE ("rfpNumber")
);


-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_status
    ON forms."rfpSubmissions" ("rfpStatus");

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_category
    ON forms."rfpSubmissions" ("rfpCategory");

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_type
    ON forms."rfpSubmissions" ("rfpType");

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_department
    ON forms."rfpSubmissions" (department);

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_requester_email
    ON forms."rfpSubmissions" ("requesterEmail");

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_submission_deadline
    ON forms."rfpSubmissions" ("submissionDeadline");

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_active
    ON forms."rfpSubmissions" ("isActive");

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_created_by
    ON forms."rfpSubmissions" ("createdBy");

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_updated_by
    ON forms."rfpSubmissions" ("updatedBy");

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_rfp_template
    ON forms."rfpSubmissions" ("rfpTemplateId");

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_proposal_template
    ON forms."rfpSubmissions" ("proposalTemplateId");

CREATE INDEX IF NOT EXISTS idx_rfp_submissions_evaluation_template
    ON forms."rfpSubmissions" ("evaluationTemplateId");


-- ============================================================
-- Foreign Key - Department
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_submissions_department'
          AND conrelid = 'forms."rfpSubmissions"'::regclass
    ) THEN

        ALTER TABLE forms."rfpSubmissions"
        ADD CONSTRAINT fk_rfp_submissions_department
        FOREIGN KEY (department)
        REFERENCES "userAccess".departments(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;


-- ============================================================
-- Foreign Key - Created By
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_submissions_created_by'
          AND conrelid = 'forms."rfpSubmissions"'::regclass
    ) THEN

        ALTER TABLE forms."rfpSubmissions"
        ADD CONSTRAINT fk_rfp_submissions_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;


-- ============================================================
-- Foreign Key - Updated By
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_submissions_updated_by'
          AND conrelid = 'forms."rfpSubmissions"'::regclass
    ) THEN

        ALTER TABLE forms."rfpSubmissions"
        ADD CONSTRAINT fk_rfp_submissions_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;


-- ============================================================
-- Audit Trigger
-- ============================================================

DROP TRIGGER IF EXISTS "trg_rfpSubmissions_audit"
ON forms."rfpSubmissions";

CREATE TRIGGER "trg_rfpSubmissions_audit"
AFTER DELETE OR UPDATE
ON forms."rfpSubmissions"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();

-- ============================================================
-- Foreign Key - RFP Template
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_submissions_rfp_template'
          AND conrelid = 'forms."rfpSubmissions"'::regclass
    ) THEN

        ALTER TABLE forms."rfpSubmissions"
        ADD CONSTRAINT fk_rfp_submissions_rfp_template
        FOREIGN KEY ("rfpTemplateId")
        REFERENCES forms."formTemplates"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;


-- ============================================================
-- Foreign Key - Proposal Template
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_submissions_proposal_template'
          AND conrelid = 'forms."rfpSubmissions"'::regclass
    ) THEN

        ALTER TABLE forms."rfpSubmissions"
        ADD CONSTRAINT fk_rfp_submissions_proposal_template
        FOREIGN KEY ("proposalTemplateId")
        REFERENCES forms."formTemplates"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;


-- ============================================================
-- Foreign Key - Evaluation Template
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_submissions_evaluation_template'
          AND conrelid = 'forms."rfpSubmissions"'::regclass
    ) THEN

        ALTER TABLE forms."rfpSubmissions"
        ADD CONSTRAINT fk_rfp_submissions_evaluation_template
        FOREIGN KEY ("evaluationTemplateId")
        REFERENCES forms."formTemplates"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;

-- ============================================================
-- RFP Evaluation Criteria
-- ============================================================

CREATE TABLE IF NOT EXISTS forms."rfpEvaluationCriteria"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    "rfpSubmissionId" UUID NOT NULL,

    "criteriaName" TEXT,
    description TEXT,
    weight INT,
    "maximumScore" INT,

    "isActive" BOOLEAN DEFAULT TRUE,

    "createdBy" UUID,
    "updatedBy" UUID,

    "createdAt" TIMESTAMPTZ DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT "rfpEvaluationCriteria_pkey"
        PRIMARY KEY (id),

    CONSTRAINT "fk_rfp_evaluation_criteria_submission"
        FOREIGN KEY ("rfpSubmissionId")
        REFERENCES forms."rfpSubmissions"(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    CONSTRAINT "chk_rfp_evaluation_criteria_maximum_score"
        CHECK ("maximumScore" BETWEEN 0 AND 100)
);


-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_rfp_evaluation_criteria_submission
    ON forms."rfpEvaluationCriteria" ("rfpSubmissionId");

CREATE INDEX IF NOT EXISTS idx_rfp_evaluation_criteria_active
    ON forms."rfpEvaluationCriteria" ("isActive");

CREATE INDEX IF NOT EXISTS idx_rfp_evaluation_criteria_created_by
    ON forms."rfpEvaluationCriteria" ("createdBy");

CREATE INDEX IF NOT EXISTS idx_rfp_evaluation_criteria_updated_by
    ON forms."rfpEvaluationCriteria" ("updatedBy");


-- ============================================================
-- Foreign Key - Created By
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_evaluation_criteria_created_by'
          AND conrelid = 'forms."rfpEvaluationCriteria"'::regclass
    ) THEN

        ALTER TABLE forms."rfpEvaluationCriteria"
        ADD CONSTRAINT "fk_rfp_evaluation_criteria_created_by"
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;


-- ============================================================
-- Foreign Key - Updated By
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_evaluation_criteria_updated_by'
          AND conrelid = 'forms."rfpEvaluationCriteria"'::regclass
    ) THEN

        ALTER TABLE forms."rfpEvaluationCriteria"
        ADD CONSTRAINT "fk_rfp_evaluation_criteria_updated_by"
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;


-- ============================================================
-- Audit Trigger
-- ============================================================

DROP TRIGGER IF EXISTS "trg_rfpEvaluationCriteria_audit"
ON forms."rfpEvaluationCriteria";

CREATE TRIGGER "trg_rfpEvaluationCriteria_audit"
AFTER DELETE OR UPDATE
ON forms."rfpEvaluationCriteria"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();

-- ============================================================
-- RFP Vendor Invitations
-- ============================================================

CREATE TABLE IF NOT EXISTS forms."rfpVendorInvitations"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    "rfpSubmissionId" UUID NOT NULL,
    "vendorId" UUID NOT NULL,

    status forms.vendor_invitation_status,

    "isActive" BOOLEAN DEFAULT TRUE,

    "invitationAt" TIMESTAMPTZ,
    "viewedAt" TIMESTAMPTZ,
    "respondedAt" TIMESTAMPTZ,
    "declinedAt" TIMESTAMPTZ,
    "expiredAt" TIMESTAMPTZ,

    "createdBy" UUID,
    "updatedBy" UUID,

    "createdAt" TIMESTAMPTZ DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT "rfpVendorInvitations_pkey"
        PRIMARY KEY (id),

    CONSTRAINT "uq_rfp_vendor_invitations_submission_vendor"
        UNIQUE ("rfpSubmissionId", "vendorId")
);


-- ============================================================
-- Foreign Key - RFP Submission
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_vendor_invitations_submission'
          AND conrelid = 'forms."rfpVendorInvitations"'::regclass
    ) THEN

        ALTER TABLE forms."rfpVendorInvitations"
        ADD CONSTRAINT "fk_rfp_vendor_invitations_submission"
        FOREIGN KEY ("rfpSubmissionId")
        REFERENCES forms."rfpSubmissions"(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE;

    END IF;
END
$$;


-- ============================================================
-- Foreign Key - Vendor
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_vendor_invitations_vendor'
          AND conrelid = 'forms."rfpVendorInvitations"'::regclass
    ) THEN

        ALTER TABLE forms."rfpVendorInvitations"
        ADD CONSTRAINT "fk_rfp_vendor_invitations_vendor"
        FOREIGN KEY ("vendorId")
        REFERENCES master.organisations(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;


-- ============================================================
-- Foreign Key - Created By
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_vendor_invitations_created_by'
          AND conrelid = 'forms."rfpVendorInvitations"'::regclass
    ) THEN

        ALTER TABLE forms."rfpVendorInvitations"
        ADD CONSTRAINT "fk_rfp_vendor_invitations_created_by"
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;


-- ============================================================
-- Foreign Key - Updated By
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_vendor_invitations_updated_by'
          AND conrelid = 'forms."rfpVendorInvitations"'::regclass
    ) THEN

        ALTER TABLE forms."rfpVendorInvitations"
        ADD CONSTRAINT "fk_rfp_vendor_invitations_updated_by"
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;


-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_invitations_submission
    ON forms."rfpVendorInvitations" ("rfpSubmissionId");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_invitations_vendor
    ON forms."rfpVendorInvitations" ("vendorId");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_invitations_status
    ON forms."rfpVendorInvitations" (status);

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_invitations_active
    ON forms."rfpVendorInvitations" ("isActive");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_invitations_created_by
    ON forms."rfpVendorInvitations" ("createdBy");

CREATE INDEX IF NOT EXISTS idx_rfp_vendor_invitations_updated_by
    ON forms."rfpVendorInvitations" ("updatedBy");


-- ============================================================
-- Audit Trigger
-- ============================================================

DROP TRIGGER IF EXISTS "trg_rfpVendorInvitations_audit"
ON forms."rfpVendorInvitations";

CREATE TRIGGER "trg_rfpVendorInvitations_audit"
AFTER DELETE OR UPDATE
ON forms."rfpVendorInvitations"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();

-- ============================================================
-- Create RFP Submission Responses
-- ============================================================

CREATE TABLE IF NOT EXISTS forms."rfpSubmissionResponses"
(
    id                  UUID DEFAULT uuidv7() NOT NULL,
    "rfpSubmissionId"   UUID NOT NULL,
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

    CONSTRAINT "rfpSubmissionResponses_pkey"
        PRIMARY KEY (id),

    CONSTRAINT "uq_rfp_submission_field"
        UNIQUE ("rfpSubmissionId", "fieldId")
);

-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_rfp_submission_responses_field
ON forms."rfpSubmissionResponses" ("fieldId");

CREATE INDEX IF NOT EXISTS idx_rfp_submission_responses_lookup_option
ON forms."rfpSubmissionResponses" ("lookupOptionRef");

CREATE INDEX IF NOT EXISTS idx_rfp_submission_responses_option
ON forms."rfpSubmissionResponses" ("optionValueRef");

CREATE INDEX IF NOT EXISTS idx_rfp_submission_responses_submission
ON forms."rfpSubmissionResponses" ("rfpSubmissionId");

CREATE INDEX IF NOT EXISTS idx_rfp_submission_responses_value_attachment
ON forms."rfpSubmissionResponses" ("valueAttachmentId");

CREATE INDEX IF NOT EXISTS idx_rfp_submission_responses_created_by
ON forms."rfpSubmissionResponses" ("createdBy");

CREATE INDEX IF NOT EXISTS idx_rfp_submission_responses_updated_by
ON forms."rfpSubmissionResponses" ("updatedBy");

-- ============================================================
-- Foreign Keys
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_submission_responses_created_by'
    ) THEN
        ALTER TABLE forms."rfpSubmissionResponses"
        ADD CONSTRAINT "fk_rfp_submission_responses_created_by"
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_submission_responses_field_id'
    ) THEN
        ALTER TABLE forms."rfpSubmissionResponses"
        ADD CONSTRAINT "fk_rfp_submission_responses_field_id"
        FOREIGN KEY ("fieldId")
        REFERENCES forms."formFields"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_submission_responses_option_id'
    ) THEN
        ALTER TABLE forms."rfpSubmissionResponses"
        ADD CONSTRAINT "fk_rfp_submission_responses_option_id"
        FOREIGN KEY ("optionValueRef")
        REFERENCES forms."formFieldInputOptions"(id)
        ON DELETE SET NULL
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_submission_responses_submission_id'
    ) THEN
        ALTER TABLE forms."rfpSubmissionResponses"
        ADD CONSTRAINT "fk_rfp_submission_responses_submission_id"
        FOREIGN KEY ("rfpSubmissionId")
        REFERENCES forms."rfpSubmissions"(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_submission_responses_updated_by'
    ) THEN
        ALTER TABLE forms."rfpSubmissionResponses"
        ADD CONSTRAINT "fk_rfp_submission_responses_updated_by"
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_submission_responses_value_attachment'
    ) THEN
        ALTER TABLE forms."rfpSubmissionResponses"
        ADD CONSTRAINT "fk_rfp_submission_responses_value_attachment"
        FOREIGN KEY ("valueAttachmentId")
        REFERENCES forms."fileAttachments"(id)
        ON DELETE SET NULL
        ON UPDATE CASCADE;
    END IF;
END $$;

-- ============================================================
-- Audit Trigger
-- ============================================================

DROP TRIGGER IF EXISTS "trg_rfpSubmissionResponses_audit"
ON forms."rfpSubmissionResponses";

CREATE TRIGGER "trg_rfpSubmissionResponses_audit"
AFTER DELETE OR UPDATE
ON forms."rfpSubmissionResponses"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();


-- ============================================================
-- RFP Documents
-- ============================================================

CREATE TABLE IF NOT EXISTS forms."rfpDocuments"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    "rfpSubmissionId" UUID NOT NULL,

    "documentName" VARCHAR(255) NOT NULL,
    "documentType" VARCHAR(50),

    -- Reference to existing file/document storage
    "fileId" UUID NOT NULL,

    "displayOrder" INT,

    "uploadedBy" UUID NOT NULL,
    "uploadedAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,

    "isActive" BOOLEAN DEFAULT TRUE NOT NULL,

    "createdBy" UUID,
    "updatedBy" UUID,

    "createdAt" TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    "updatedAt" TIMESTAMPTZ DEFAULT NOW() NOT NULL,

    CONSTRAINT "rfpDocuments_pkey"
        PRIMARY KEY (id)
);

-- ============================================================
-- Foreign Keys
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_documents_rfp_submission'
    ) THEN
        ALTER TABLE forms."rfpDocuments"
        ADD CONSTRAINT "fk_rfp_documents_rfp_submission"
        FOREIGN KEY ("rfpSubmissionId")
        REFERENCES forms."rfpSubmissions"(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_documents_file'
    ) THEN
        ALTER TABLE forms."rfpDocuments"
        ADD CONSTRAINT "fk_rfp_documents_file"
        FOREIGN KEY ("fileId")
        REFERENCES forms."fileAttachments"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_documents_uploaded_by'
    ) THEN
        ALTER TABLE forms."rfpDocuments"
        ADD CONSTRAINT "fk_rfp_documents_uploaded_by"
        FOREIGN KEY ("uploadedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_documents_created_by'
    ) THEN
        ALTER TABLE forms."rfpDocuments"
        ADD CONSTRAINT "fk_rfp_documents_created_by"
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_documents_updated_by'
    ) THEN
        ALTER TABLE forms."rfpDocuments"
        ADD CONSTRAINT "fk_rfp_documents_updated_by"
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;

-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_rfp_documents_submission
ON forms."rfpDocuments" ("rfpSubmissionId");

CREATE INDEX IF NOT EXISTS idx_rfp_documents_file
ON forms."rfpDocuments" ("fileId");

CREATE INDEX IF NOT EXISTS idx_rfp_documents_document_type
ON forms."rfpDocuments" ("documentType");

CREATE INDEX IF NOT EXISTS idx_rfp_documents_display_order
ON forms."rfpDocuments" ("rfpSubmissionId", "displayOrder");

CREATE INDEX IF NOT EXISTS idx_rfp_documents_active
ON forms."rfpDocuments" ("isActive");

CREATE INDEX IF NOT EXISTS idx_rfp_documents_uploaded_by
ON forms."rfpDocuments" ("uploadedBy");

CREATE INDEX IF NOT EXISTS idx_rfp_documents_created_by
ON forms."rfpDocuments" ("createdBy");

CREATE INDEX IF NOT EXISTS idx_rfp_documents_updated_by
ON forms."rfpDocuments" ("updatedBy");

-- ============================================================
-- Audit Trigger
-- ============================================================

DROP TRIGGER IF EXISTS "trg_rfpDocuments_audit"
ON forms."rfpDocuments";

CREATE TRIGGER "trg_rfpDocuments_audit"
AFTER DELETE OR UPDATE
ON forms."rfpDocuments"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();

--------------------------------------------------------------------------------
-- ORIGINAL: V81__proposal_schema_scripts.sql  (Flyway V81)
--------------------------------------------------------------------------------

-- ============================================================
-- Proposal Management - Enum Type
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n
            ON n.oid = t.typnamespace
        WHERE t.typname = 'proposal_status'
          AND n.nspname = 'forms'
    ) THEN

        CREATE TYPE forms.proposal_status AS ENUM (
            'draft',
            'submitted',
            'open',
            'pending approval',
            'under review',
            'shortlisted',
            'rejected',
            'selected',
            'withdrawn'
        );

    END IF;
END
$$;


-- ============================================================
-- Evaluation Recommendation
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n
            ON n.oid = t.typnamespace
        WHERE t.typname = 'evaluation_recommendation'
          AND n.nspname = 'forms'
    ) THEN

        CREATE TYPE forms.evaluation_recommendation AS ENUM (
            'recommend',
            'recommend with conditions',
            'do not recommend'
        );

    END IF;
END
$$;


-- ============================================================
-- Evaluation Submission Status
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n
            ON n.oid = t.typnamespace
        WHERE t.typname = 'evaluation_submission_status'
          AND n.nspname = 'forms'
    ) THEN

        CREATE TYPE forms.evaluation_submission_status AS ENUM (
            'draft',
            'submitted',
            'under review',
            'completed',
            'approved',
            'rejected'
        );

    END IF;
END
$$;


-- ============================================================
-- Proposal Submissions
-- ============================================================

CREATE TABLE IF NOT EXISTS forms."proposalSubmissions"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    "proposalCode" TEXT,
    "rfpSubmissionId" UUID,
    "vendorId" UUID,

    "proposalDate" DATE,

    currency VARCHAR(25),

    "proposalSummary" TEXT,
    "proposedSolution" TEXT,

    "proposalAmount" NUMERIC(12, 2) NOT NULL DEFAULT 0,

    declaration BOOLEAN DEFAULT TRUE,

    "vendorRepresentativeName" VARCHAR(100),
    "vendorRepresentativeEmail" VARCHAR(100),

    status forms.proposal_status DEFAULT 'draft',

    "isActive" BOOLEAN DEFAULT TRUE,

    "createdBy" UUID,
    "updatedBy" UUID,

    "createdAt" TIMESTAMPTZ DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT "proposalSubmissions_pkey"
        PRIMARY KEY (id),

    CONSTRAINT "uq_proposal_submissions_code"
        UNIQUE ("proposalCode"),

    CONSTRAINT "chk_proposal_submissions_amount"
        CHECK ("proposalAmount" >= 0)
);


-- ============================================================
-- Foreign Keys
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_proposal_submissions_rfp'
    ) THEN

        ALTER TABLE forms."proposalSubmissions"
        ADD CONSTRAINT "fk_proposal_submissions_rfp"
        FOREIGN KEY ("rfpSubmissionId")
        REFERENCES forms."rfpSubmissions"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;


DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_proposal_submissions_vendor'
    ) THEN

        ALTER TABLE forms."proposalSubmissions"
        ADD CONSTRAINT "fk_proposal_submissions_vendor"
        FOREIGN KEY ("vendorId")
        REFERENCES master.organisations(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;


DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_proposal_submissions_created_by'
    ) THEN

        ALTER TABLE forms."proposalSubmissions"
        ADD CONSTRAINT "fk_proposal_submissions_created_by"
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;


DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_proposal_submissions_updated_by'
    ) THEN

        ALTER TABLE forms."proposalSubmissions"
        ADD CONSTRAINT "fk_proposal_submissions_updated_by"
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END
$$;


-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_proposal_submissions_rfp
ON forms."proposalSubmissions" ("rfpSubmissionId");

CREATE INDEX IF NOT EXISTS idx_proposal_submissions_vendor
ON forms."proposalSubmissions" ("vendorId");

CREATE INDEX IF NOT EXISTS idx_proposal_submissions_status
ON forms."proposalSubmissions" (status);

CREATE INDEX IF NOT EXISTS idx_proposal_submissions_proposal_date
ON forms."proposalSubmissions" ("proposalDate");

CREATE INDEX IF NOT EXISTS idx_proposal_submissions_active
ON forms."proposalSubmissions" ("isActive");

CREATE INDEX IF NOT EXISTS idx_proposal_submissions_created_by
ON forms."proposalSubmissions" ("createdBy");

CREATE INDEX IF NOT EXISTS idx_proposal_submissions_updated_by
ON forms."proposalSubmissions" ("updatedBy");

CREATE INDEX IF NOT EXISTS idx_proposal_submissions_vendor_email
ON forms."proposalSubmissions" ("vendorRepresentativeEmail");


-- ============================================================
-- Audit Trigger
-- ============================================================

DROP TRIGGER IF EXISTS "trg_proposalSubmissions_audit"
ON forms."proposalSubmissions";

CREATE TRIGGER "trg_proposalSubmissions_audit"
AFTER DELETE OR UPDATE
ON forms."proposalSubmissions"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();

-- ============================================================
-- Proposal Clarifications
-- ============================================================

CREATE TABLE IF NOT EXISTS forms."proposalClarifications"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    "proposalSubmissionId" UUID NOT NULL,

    "requestedBy" UUID NOT NULL,

    question TEXT NOT NULL,

    "vendorResponse" TEXT,

    status VARCHAR(30) NOT NULL DEFAULT 'open',

    "requestedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    "respondedAt" TIMESTAMPTZ,

    "closedAt" TIMESTAMPTZ,

    "createdBy" UUID,
    "updatedBy" UUID,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proposalClarifications_pkey"
        PRIMARY KEY (id),

    CONSTRAINT "fk_proposal_clarifications_proposal"
        FOREIGN KEY ("proposalSubmissionId")
        REFERENCES forms."proposalSubmissions"(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_clarifications_requested_by"
        FOREIGN KEY ("requestedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_clarifications_created_by"
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_clarifications_updated_by"
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "chk_proposal_clarifications_status"
        CHECK (
            status IN (
                'open',
                'vendor responded',
                'closed',
                'cancelled',
                'expired'
            )
        )
);


-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_proposal_clarifications_proposal
ON forms."proposalClarifications" ("proposalSubmissionId");

CREATE INDEX IF NOT EXISTS idx_proposal_clarifications_requested_by
ON forms."proposalClarifications" ("requestedBy");

CREATE INDEX IF NOT EXISTS idx_proposal_clarifications_status
ON forms."proposalClarifications" (status);

CREATE INDEX IF NOT EXISTS idx_proposal_clarifications_requested_at
ON forms."proposalClarifications" ("requestedAt");

CREATE INDEX IF NOT EXISTS idx_proposal_clarifications_active_status
ON forms."proposalClarifications" (status);


-- ============================================================
-- Audit Trigger
-- ============================================================

DROP TRIGGER IF EXISTS "trg_proposalClarifications_audit"
ON forms."proposalClarifications";

CREATE TRIGGER "trg_proposalClarifications_audit"
AFTER DELETE OR UPDATE
ON forms."proposalClarifications"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();


-- ============================================================
-- Proposal Evaluation Approvals
-- ============================================================

CREATE TABLE IF NOT EXISTS forms."proposalEvaluationApproval"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    "evaluationNumber" VARCHAR(50) NOT NULL,
    "rfpSubmissionId" UUID NOT NULL,
    "proposalSubmissionId" UUID NOT NULL,
    "vendorId" UUID NOT NULL,
    "evaluatorID" UUID,

    recommendation forms.evaluation_recommendation,
    comments TEXT,

    status forms.evaluation_submission_status DEFAULT 'draft',

    "submittedAt" TIMESTAMPTZ,
    "completedAt" TIMESTAMPTZ,
    "evaluationDate" TIMESTAMPTZ,

    "isActive" BOOLEAN DEFAULT TRUE,

    "createdBy" UUID,
    "updatedBy" UUID,

    "createdAt" TIMESTAMPTZ DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT "proposalEvaluationApproval_pkey"
        PRIMARY KEY (id),

    CONSTRAINT "uq_proposal_evaluation_approval_number"
        UNIQUE ("evaluationNumber")
);


-- ============================================================
-- Foreign Keys
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_proposal_evaluation_approval_rfp'
    ) THEN
        ALTER TABLE forms."proposalEvaluationApproval"
        ADD CONSTRAINT "fk_proposal_evaluation_approval_rfp"
        FOREIGN KEY ("rfpSubmissionId")
        REFERENCES forms."rfpSubmissions"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;


DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_proposal_evaluation_approval_proposal'
    ) THEN
        ALTER TABLE forms."proposalEvaluationApproval"
        ADD CONSTRAINT "fk_proposal_evaluation_approval_proposal"
        FOREIGN KEY ("proposalSubmissionId")
        REFERENCES forms."proposalSubmissions"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;


DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_proposal_evaluation_approval_vendor'
    ) THEN
        ALTER TABLE forms."proposalEvaluationApproval"
        ADD CONSTRAINT "fk_proposal_evaluation_approval_vendor"
        FOREIGN KEY ("vendorId")
        REFERENCES master.organisations(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;


DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_proposal_evaluation_approval_evaluator'
    ) THEN
        ALTER TABLE forms."proposalEvaluationApproval"
        ADD CONSTRAINT "fk_proposal_evaluation_approval_evaluator"
        FOREIGN KEY ("evaluatorID")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;


DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_proposal_evaluation_approval_created_by'
    ) THEN
        ALTER TABLE forms."proposalEvaluationApproval"
        ADD CONSTRAINT "fk_proposal_evaluation_approval_created_by"
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;


DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_proposal_evaluation_approval_updated_by'
    ) THEN
        ALTER TABLE forms."proposalEvaluationApproval"
        ADD CONSTRAINT "fk_proposal_evaluation_approval_updated_by"
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;


-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_approval_rfp
ON forms."proposalEvaluationApproval" ("rfpSubmissionId");


CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_approval_proposal
ON forms."proposalEvaluationApproval" ("proposalSubmissionId");


CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_approval_vendor
ON forms."proposalEvaluationApproval" ("vendorId");


CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_approval_evaluator
ON forms."proposalEvaluationApproval" ("evaluatorID");


CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_approval_status
ON forms."proposalEvaluationApproval" (status);


CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_approval_active
ON forms."proposalEvaluationApproval" ("isActive");


CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_approval_created_by
ON forms."proposalEvaluationApproval" ("createdBy");


CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_approval_updated_by
ON forms."proposalEvaluationApproval" ("updatedBy");


-- ============================================================
-- Audit Trigger
-- ============================================================

DROP TRIGGER IF EXISTS "trg_proposalEvaluationApproval_audit"
ON forms."proposalEvaluationApproval";

CREATE TRIGGER "trg_proposalEvaluationApproval_audit"
AFTER DELETE OR UPDATE
ON forms."proposalEvaluationApproval"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();

-- ============================================================
-- Proposal Evaluation Scores
-- ============================================================

CREATE TABLE IF NOT EXISTS forms."proposalEvaluationScores"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    "proposalEvaluationApprovalId" UUID NOT NULL,
    "evaluationCriteriaId" UUID NOT NULL,

    "weight" NUMERIC(12, 2),
    "maximumScore" NUMERIC(12, 2),

    comments TEXT,

    "isActive" BOOLEAN DEFAULT TRUE,

    "createdBy" UUID,
    "updatedBy" UUID,

    "createdAt" TIMESTAMPTZ DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT "proposalEvaluationScores_pkey"
        PRIMARY KEY (id),

    -- ========================================================
    -- Check Constraints
    -- ========================================================

    CONSTRAINT "chk_proposal_evaluation_scores_maximum_score"
        CHECK ("maximumScore" >= 0 AND "maximumScore" <= 100),

    CONSTRAINT "chk_proposal_evaluation_scores_weight"
        CHECK ("weight" >= 0 AND "weight" <= 100),

    -- ========================================================
    -- Foreign Keys
    -- ========================================================

    CONSTRAINT "fk_proposal_evaluation_scores_approval"
        FOREIGN KEY ("proposalEvaluationApprovalId")
        REFERENCES forms."proposalEvaluationApproval"(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_evaluation_scores_criteria"
        FOREIGN KEY ("evaluationCriteriaId")
        REFERENCES forms."rfpEvaluationCriteria"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_evaluation_scores_created_by"
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_evaluation_scores_updated_by"
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);


-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_scores_approval
ON forms."proposalEvaluationScores"
("proposalEvaluationApprovalId");

CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_scores_criteria
ON forms."proposalEvaluationScores"
("evaluationCriteriaId");

CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_scores_active
ON forms."proposalEvaluationScores"
("isActive");

CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_scores_created_by
ON forms."proposalEvaluationScores"
("createdBy");

CREATE INDEX IF NOT EXISTS idx_proposal_evaluation_scores_updated_by
ON forms."proposalEvaluationScores"
("updatedBy");


-- ============================================================
-- Audit Trigger
-- ============================================================

DROP TRIGGER IF EXISTS "trg_proposalEvaluationScores_audit"
ON forms."proposalEvaluationScores";

CREATE TRIGGER "trg_proposalEvaluationScores_audit"
AFTER DELETE OR UPDATE
ON forms."proposalEvaluationScores"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();

-- ============================================================
-- Proposal Documents
-- ============================================================

CREATE TABLE IF NOT EXISTS forms."proposalDocuments"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    "proposalSubmissionId" UUID NOT NULL,

    "documentName" VARCHAR(255) NOT NULL,
    "documentType" VARCHAR(50),

    "fileId" UUID NOT NULL,

    "uploadedBy" UUID NOT NULL,
    "uploadedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    "isActive" BOOLEAN DEFAULT TRUE,

    "createdBy" UUID,
    "updatedBy" UUID,

    "createdAt" TIMESTAMPTZ DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT "proposalDocuments_pkey"
        PRIMARY KEY (id),

    CONSTRAINT "fk_proposal_documents_proposal"
        FOREIGN KEY ("proposalSubmissionId")
        REFERENCES forms."proposalSubmissions"(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_documents_uploaded_by"
        FOREIGN KEY ("uploadedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_documents_created_by"
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_documents_updated_by"
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_proposal_documents_file"
        FOREIGN KEY ("fileId")
        REFERENCES forms."fileAttachments"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);


-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_proposal_documents_proposal
ON forms."proposalDocuments" ("proposalSubmissionId");

CREATE INDEX IF NOT EXISTS idx_proposal_documents_file
ON forms."proposalDocuments" ("fileId");

CREATE INDEX IF NOT EXISTS idx_proposal_documents_uploaded_by
ON forms."proposalDocuments" ("uploadedBy");

CREATE INDEX IF NOT EXISTS idx_proposal_documents_active
ON forms."proposalDocuments" ("isActive");

CREATE INDEX IF NOT EXISTS idx_proposal_documents_created_by
ON forms."proposalDocuments" ("createdBy");

CREATE INDEX IF NOT EXISTS idx_proposal_documents_updated_by
ON forms."proposalDocuments" ("updatedBy");


-- ============================================================
-- Audit Trigger
-- ============================================================

DROP TRIGGER IF EXISTS "trg_proposalDocuments_audit"
ON forms."proposalDocuments";

CREATE TRIGGER "trg_proposalDocuments_audit"
AFTER DELETE OR UPDATE
ON forms."proposalDocuments"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();

--------------------------------------------------------------------------------
-- ORIGINAL: V82__rfp_awards_schema_script.sql  (Flyway V82)
--------------------------------------------------------------------------------

-- ============================================================
-- RFP Awards
-- ============================================================

CREATE TABLE IF NOT EXISTS forms."rfpAwards"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    "rfpSubmissionId" UUID NOT NULL,
    "proposalSubmissionId" UUID NOT NULL,

    "awardedBy" UUID NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'draft',

    "awardedDate" TIMESTAMPTZ,

    justification TEXT,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rfpAwards_pkey"
        PRIMARY KEY (id),

    CONSTRAINT "fk_rfp_awards_rfp"
        FOREIGN KEY ("rfpSubmissionId")
        REFERENCES forms."rfpSubmissions"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_rfp_awards_proposal"
        FOREIGN KEY ("proposalSubmissionId")
        REFERENCES forms."proposalSubmissions"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "fk_rfp_awards_awarded_by"
        FOREIGN KEY ("awardedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT "chk_rfp_award_status"
        CHECK (
            status IN (
                'draft',
                'awarded',
                'cancelled'
            )
        ),

    CONSTRAINT "uq_rfp_award"
        UNIQUE ("rfpSubmissionId")
);


-- ============================================================
-- Indexes - RFP Awards
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_rfp_awards_rfp
ON forms."rfpAwards" ("rfpSubmissionId");

CREATE INDEX IF NOT EXISTS idx_rfp_awards_proposal
ON forms."rfpAwards" ("proposalSubmissionId");

CREATE INDEX IF NOT EXISTS idx_rfp_awards_awarded_by
ON forms."rfpAwards" ("awardedBy");

CREATE INDEX IF NOT EXISTS idx_rfp_awards_status
ON forms."rfpAwards" (status);


-- ============================================================
-- Audit Trigger - RFP Awards
-- ============================================================

DROP TRIGGER IF EXISTS "trg_rfpAwards_audit"
ON forms."rfpAwards";

CREATE TRIGGER "trg_rfpAwards_audit"
AFTER DELETE OR UPDATE
ON forms."rfpAwards"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();

-- ============================================================
-- RFP Awards Responses
-- ============================================================

CREATE TABLE IF NOT EXISTS forms."rfpAwardsResponses"
(
    id UUID DEFAULT uuidv7() NOT NULL,

    "rfpAwardSubmissionId" UUID NOT NULL,
    "fieldId" UUID NOT NULL,
    "optionValueRef" UUID NULL,

    "valueText" TEXT NULL,
    "valueNum" FLOAT8 NULL,
    "valueBool" BOOLEAN NULL,
    "valueDate" DATE NULL,
    "valueTs" TIMESTAMP NULL,

    "dateFrom" DATE NULL,
    "dateTo" DATE NULL,

    "dialCode" VARCHAR(5) NULL,
    "phoneNumber" VARCHAR(20) NULL,
    "currencyCode" VARCHAR(3) NULL,

    "createdAt" TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    "updatedAt" TIMESTAMPTZ DEFAULT NOW() NOT NULL,

    "createdBy" UUID NULL,
    "updatedBy" UUID NULL,

    "valueAttachmentId" UUID NULL,
    "lookupOptionRef" UUID NULL,

    CONSTRAINT "rfpAwardsResponses_pkey"
        PRIMARY KEY (id),

    CONSTRAINT "uq_rfp_awards_response_field"
        UNIQUE ("rfpAwardSubmissionId", "fieldId")
);

-- ============================================================
-- Indexes - RFP Awards Responses
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_rfp_awards_responses_field
ON forms."rfpAwardsResponses" ("fieldId");

CREATE INDEX IF NOT EXISTS idx_rfp_awards_responses_lookup_option
ON forms."rfpAwardsResponses" ("lookupOptionRef");

CREATE INDEX IF NOT EXISTS idx_rfp_awards_responses_option
ON forms."rfpAwardsResponses" ("optionValueRef");

CREATE INDEX IF NOT EXISTS idx_rfp_awards_responses_award
ON forms."rfpAwardsResponses" ("rfpAwardSubmissionId");

CREATE INDEX IF NOT EXISTS idx_rfp_awards_responses_value_attachment
ON forms."rfpAwardsResponses" ("valueAttachmentId");

CREATE INDEX IF NOT EXISTS idx_rfp_awards_responses_created_by
ON forms."rfpAwardsResponses" ("createdBy");

CREATE INDEX IF NOT EXISTS idx_rfp_awards_responses_updated_by
ON forms."rfpAwardsResponses" ("updatedBy");

-- ============================================================
-- Foreign Keys - RFP Awards Responses
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_awards_responses_award'
    ) THEN
        ALTER TABLE forms."rfpAwardsResponses"
        ADD CONSTRAINT "fk_rfp_awards_responses_award"
        FOREIGN KEY ("rfpAwardSubmissionId")
        REFERENCES forms."rfpAwards"(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE;
    END IF;
END $$;


DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_awards_responses_field'
    ) THEN
        ALTER TABLE forms."rfpAwardsResponses"
        ADD CONSTRAINT "fk_rfp_awards_responses_field"
        FOREIGN KEY ("fieldId")
        REFERENCES forms."formFields"(id)
        ON DELETE RESTRICT;
    END IF;
END $$;


DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_awards_responses_option'
    ) THEN
        ALTER TABLE forms."rfpAwardsResponses"
        ADD CONSTRAINT "fk_rfp_awards_responses_option"
        FOREIGN KEY ("optionValueRef")
        REFERENCES forms."formFieldInputOptions"(id)
        ON DELETE SET NULL;
    END IF;
END $$;


DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_awards_responses_created_by'
    ) THEN
        ALTER TABLE forms."rfpAwardsResponses"
        ADD CONSTRAINT "fk_rfp_awards_responses_created_by"
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;


DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_awards_responses_updated_by'
    ) THEN
        ALTER TABLE forms."rfpAwardsResponses"
        ADD CONSTRAINT "fk_rfp_awards_responses_updated_by"
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;
    END IF;
END $$;


DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_rfp_awards_responses_attachment'
    ) THEN
        ALTER TABLE forms."rfpAwardsResponses"
        ADD CONSTRAINT "fk_rfp_awards_responses_attachment"
        FOREIGN KEY ("valueAttachmentId")
        REFERENCES forms."fileAttachments"(id)
        ON DELETE SET NULL;
    END IF;
END $$;

-- ============================================================
-- Audit Trigger - RFP Awards Responses
-- ============================================================

DROP TRIGGER IF EXISTS "trg_rfpAwardsResponses_audit"
ON forms."rfpAwardsResponses";

CREATE TRIGGER "trg_rfpAwardsResponses_audit"
AFTER DELETE OR UPDATE
ON forms."rfpAwardsResponses"
FOR EACH ROW
EXECUTE FUNCTION audit.fn_audit_trigger();


-- ============================================================
-- Workflow Submission Approvals
-- Add nullable submission / RFP / Proposal references
-- ============================================================

-- 1. Make existing submissionId nullable
ALTER TABLE workflow."submissionApprovals"
ALTER COLUMN "submissionId" DROP NOT NULL;


-- 2. Add FK for existing submissionId
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_submission_approvals_submission'
    ) THEN

        ALTER TABLE workflow."submissionApprovals"
        ADD CONSTRAINT "fk_submission_approvals_submission"
        FOREIGN KEY ("submissionId")
        REFERENCES forms."formSubmissions"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END $$;


-- 3. Add RFP submission ID
ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "rfpSubmissionId" UUID;


-- 4. Add Proposal submission ID
ALTER TABLE workflow."submissionApprovals"
ADD COLUMN IF NOT EXISTS "proposalSubmissionId" UUID;


-- 5. FK - RFP Submission
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_submission_approvals_rfp_submission'
    ) THEN

        ALTER TABLE workflow."submissionApprovals"
        ADD CONSTRAINT "fk_submission_approvals_rfp_submission"
        FOREIGN KEY ("rfpSubmissionId")
        REFERENCES forms."rfpSubmissions"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END $$;


-- 6. FK - Proposal Submission
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_submission_approvals_proposal_submission'
    ) THEN

        ALTER TABLE workflow."submissionApprovals"
        ADD CONSTRAINT "fk_submission_approvals_proposal_submission"
        FOREIGN KEY ("proposalSubmissionId")
        REFERENCES forms."proposalSubmissions"(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE;

    END IF;
END $$;


-- 7. Indexes
CREATE INDEX IF NOT EXISTS idx_submission_approvals_submission
ON workflow."submissionApprovals" ("submissionId");

CREATE INDEX IF NOT EXISTS idx_submission_approvals_rfp_submission
ON workflow."submissionApprovals" ("rfpSubmissionId");

CREATE INDEX IF NOT EXISTS idx_submission_approvals_proposal_submission
ON workflow."submissionApprovals" ("proposalSubmissionId");

--------------------------------------------------------------------------------
-- ORIGINAL: V83__pending_hide_esign_subset.sql  (Flyway V83)
--------------------------------------------------------------------------------

-- ============================================================================
-- Migration: Hide majority/everyone eSign users from Pending Approval
-- Purpose  :
--   For group approval (majority / everyone), parent submissionApprovals
--   stays approvalStatus = 'pending' until enough subset eSigns complete.
--   Individual subset rows move to 'esign-initiated' and appear on the
--   eSign Initiated tab (V78). Those same users must NOT also appear on
--   Pending Approval.
--
--   Fix (based on V57): only Role Only / Role+Dept / their delegate paths —
--   extend existing subset NOT EXISTS from 'approved' to also exclude
--   'esign-initiated'. Direct / Delegate-Direct unchanged (no subset check).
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
$$;

--------------------------------------------------------------------------------
-- ORIGINAL: V84__ai_schema.sql  (Flyway V84)
--------------------------------------------------------------------------------

-- ============================================================
-- Flyway Migration
-- Ask AI / enterprise chat schema (V1)
--
-- Tables:
--   ai.chatThreads   — one row = one conversation
--   ai.chatMessages   — one row = one Q&A turn (user request + AI response)
--   ai.chatFeedback   — like/dislike (+ optional comment) on AI responses
--
-- Lookup history by logged-in user:
--   WHERE "userEmail" = session.user.email
--   AND "isActive" = TRUE AND "isDeleted" = FALSE
--
-- JSON payloads (application-owned):
--   requestJson:  { "text": "Explain this contract...", "agentId"?, "contextItems"? }
--   responseJson: { "text": "..." }  — NULL while messageStatus = processing
-- ============================================================

CREATE SCHEMA IF NOT EXISTS ai;

-- ============================================================
-- Enums
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'chat_message_status'
          AND n.nspname = 'ai'
    ) THEN
        CREATE TYPE ai.chat_message_status AS ENUM (
            'processing',
            'completed',
            'failed',
            'cancelled'
        );
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'chat_feedback_type'
          AND n.nspname = 'ai'
    ) THEN
        CREATE TYPE ai.chat_feedback_type AS ENUM (
            'like',
            'dislike'
        );
    END IF;
END
$$;

-- ============================================================
-- chatThreads — conversation header
-- ============================================================

CREATE TABLE IF NOT EXISTS ai."chatThreads"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "userId" UUID NOT NULL,
    "userEmail" VARCHAR(100) NOT NULL,

    "chatTitle" VARCHAR(250),

    "isPinned" BOOLEAN NOT NULL DEFAULT FALSE,
    "isArchived" BOOLEAN NOT NULL DEFAULT FALSE,

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "isDeleted" BOOLEAN NOT NULL DEFAULT FALSE,
    "deletedAt" TIMESTAMPTZ,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_chat_threads_user_id
        FOREIGN KEY ("userId")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_chat_threads_user_email
        FOREIGN KEY ("userEmail")
        REFERENCES "userAccess"."userProfiles"(email)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- ============================================================
-- chatMessages — one Q&A turn per row
-- ============================================================

CREATE TABLE IF NOT EXISTS ai."chatMessages"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "chatId" UUID NOT NULL,

    "requestJson" JSONB NOT NULL,
    "responseJson" JSONB,

    provider VARCHAR(50),
    "modelName" VARCHAR(150),

    "messageStatus" ai.chat_message_status NOT NULL DEFAULT 'completed',

    "promptTokens" INTEGER,
    "completionTokens" INTEGER,
    "totalTokens" INTEGER,
    "responseTimeMs" INTEGER,

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "isDeleted" BOOLEAN NOT NULL DEFAULT FALSE,
    "deletedAt" TIMESTAMPTZ,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_chat_messages_chat_id
        FOREIGN KEY ("chatId")
        REFERENCES ai."chatThreads"("id")
        ON UPDATE CASCADE
        ON DELETE CASCADE
);

-- ============================================================
-- chatFeedback — feedback on assistant messages
-- ============================================================

CREATE TABLE IF NOT EXISTS ai."chatFeedback"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "messageId" UUID NOT NULL,
    "userId" UUID NOT NULL,

    "feedbackType" ai.chat_feedback_type NOT NULL,
    "feedbackComment" TEXT,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_chat_feedback_message_user
        UNIQUE ("messageId", "userId"),

    CONSTRAINT fk_chat_feedback_message_id
        FOREIGN KEY ("messageId")
        REFERENCES ai."chatMessages"(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

    CONSTRAINT fk_chat_feedback_user_id
        FOREIGN KEY ("userId")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- ============================================================
-- Indexes
-- ============================================================

-- chatMessages
CREATE INDEX IF NOT EXISTS idx_chat_messages_chat_id_created
    ON ai."chatMessages" ("chatId", "createdAt")
    WHERE "isActive" = TRUE AND "isDeleted" = FALSE;

CREATE INDEX IF NOT EXISTS idx_chat_messages_status
    ON ai."chatMessages" ("messageStatus");

CREATE INDEX IF NOT EXISTS idx_chat_messages_provider
    ON ai."chatMessages" (provider);

CREATE INDEX IF NOT EXISTS idx_chat_messages_model_name
    ON ai."chatMessages" ("modelName");

-- chatFeedback
CREATE INDEX IF NOT EXISTS idx_chat_feedback_message_id
    ON ai."chatFeedback" ("messageId");

CREATE INDEX IF NOT EXISTS idx_chat_feedback_user_id
    ON ai."chatFeedback" ("userId");

--AI document vector

CREATE EXTENSION IF NOT EXISTS vector;

-- ============================================================
-- Enums
-- ============================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid = t.typnamespace
        WHERE t.typname = 'document_processing_status'
          AND n.nspname = 'ai'
    ) THEN
        CREATE TYPE ai.document_processing_status AS ENUM (
            'pending',
            'processing',
            'completed',
            'failed'
        );
    END IF;
END
$$;

-- ============================================================
-- documents — AI ingestion metadata (file bytes live in fileAttachments)
-- ============================================================

CREATE TABLE IF NOT EXISTS ai.documents
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    ----------------------------------------------------------------
    -- Required link to the uploaded file in CLM
    -- (fileKey, fileName, size, business owner come from this row)
    ----------------------------------------------------------------
    "fileAttachmentId" UUID NOT NULL,
    "checksumSha256" VARCHAR(64),

    "totalPages" INTEGER,
    "totalChunks" INTEGER NOT NULL DEFAULT 0,

    "embeddingModel" VARCHAR(150),
    "embeddingDimensions" INTEGER NOT NULL DEFAULT 1536, --check bedrock embedding size

    "processingStatus" ai.document_processing_status NOT NULL DEFAULT 'pending',
    "processingError" TEXT,
    "processedAt" TIMESTAMPTZ,

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "isDeleted" BOOLEAN NOT NULL DEFAULT FALSE,
    "deletedAt" TIMESTAMPTZ,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    "createdBy" UUID,
    "updatedBy" UUID,

    CONSTRAINT uq_ai_documents_file_attachment
        UNIQUE ("fileAttachmentId"),
    
    CONSTRAINT uq_ai_documents_checksum_sha256
       UNIQUE ("checksumSha256"),

    CONSTRAINT fk_ai_documents_file_attachment
        FOREIGN KEY ("fileAttachmentId")
        REFERENCES forms."fileAttachments"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_ai_documents_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_ai_documents_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- ============================================================
-- documentChunks — chunked text + vector embedding per segment
-- ============================================================

CREATE TABLE IF NOT EXISTS ai."documentChunks"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),

    "documentId" UUID NOT NULL,

    "chunkNumber" INTEGER NOT NULL,
    "pageNumber" INTEGER,

    content TEXT NOT NULL,

    "tokenCount" INTEGER,

    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

    embedding VECTOR(1536),

    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_document_chunks_document
        FOREIGN KEY ("documentId")
        REFERENCES ai.documents(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

    CONSTRAINT uq_document_chunk
        UNIQUE ("documentId", "chunkNumber")
);

-- ============================================================
-- Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_ai_documents_file_attachment
    ON ai.documents ("fileAttachmentId")
    WHERE "isActive" = TRUE AND "isDeleted" = FALSE;

CREATE INDEX IF NOT EXISTS idx_ai_documents_processing_status
    ON ai.documents ("processingStatus")
    WHERE "isActive" = TRUE AND "isDeleted" = FALSE;

CREATE INDEX IF NOT EXISTS idx_ai_documents_checksum
    ON ai.documents ("checksumSha256")
    WHERE "checksumSha256" IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ai_documents_created_by
    ON ai.documents ("createdBy", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS idx_document_chunks_document_id
    ON ai."documentChunks" ("documentId", "chunkNumber")
    WHERE "isActive" = TRUE;

CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_hnsw
    ON ai."documentChunks"
    USING hnsw (embedding vector_cosine_ops)
    WHERE embedding IS NOT NULL AND "isActive" = TRUE;


--------------------------------------------------------------------------------
-- ORIGINAL: V85__user_permissions.sql  (Flyway V85)
--------------------------------------------------------------------------------

-- ==========================================================
-- Grant Full Privileges to devuser
-- Database: clm
-- Run as: clmadmin / database owner / superuser
-- ==========================================================

-- ==========================================================
-- 1. Database Privileges
-- ==========================================================

GRANT ALL PRIVILEGES ON DATABASE clm TO devuser;


-- ==========================================================
-- 2. Schema List
-- ==========================================================
-- admin
-- ai
-- audit
-- auth
-- connectors
-- contracts
-- docuseal
-- forms
-- master
-- notifications
-- reports
-- "userAccess"
-- workflow


-- ==========================================================
-- 3. Schema Privileges
-- ==========================================================

GRANT ALL PRIVILEGES ON SCHEMA admin TO devuser;
GRANT ALL PRIVILEGES ON SCHEMA ai TO devuser;
GRANT ALL PRIVILEGES ON SCHEMA audit TO devuser;
GRANT ALL PRIVILEGES ON SCHEMA auth TO devuser;
GRANT ALL PRIVILEGES ON SCHEMA connectors TO devuser;
GRANT ALL PRIVILEGES ON SCHEMA contracts TO devuser;
GRANT ALL PRIVILEGES ON SCHEMA docuseal TO devuser;
GRANT ALL PRIVILEGES ON SCHEMA forms TO devuser;
GRANT ALL PRIVILEGES ON SCHEMA master TO devuser;
GRANT ALL PRIVILEGES ON SCHEMA notifications TO devuser;
GRANT ALL PRIVILEGES ON SCHEMA reports TO devuser;
GRANT ALL PRIVILEGES ON SCHEMA "userAccess" TO devuser;
GRANT ALL PRIVILEGES ON SCHEMA workflow TO devuser;


-- ==========================================================
-- 4. Existing Tables / Views
-- ==========================================================

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA admin TO devuser;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA ai TO devuser;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA audit TO devuser;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA auth TO devuser;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA connectors TO devuser;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA contracts TO devuser;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA docuseal TO devuser;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA forms TO devuser;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA master TO devuser;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA notifications TO devuser;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA reports TO devuser;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA "userAccess" TO devuser;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA workflow TO devuser;


-- ==========================================================
-- 5. Existing Sequences
-- ==========================================================

GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA admin TO devuser;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA ai TO devuser;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA audit TO devuser;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA auth TO devuser;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA connectors TO devuser;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA contracts TO devuser;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA docuseal TO devuser;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA forms TO devuser;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA master TO devuser;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA notifications TO devuser;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA reports TO devuser;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA "userAccess" TO devuser;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA workflow TO devuser;


-- ==========================================================
-- 6. Existing Functions
-- ==========================================================

GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA admin TO devuser;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA ai TO devuser;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA audit TO devuser;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA auth TO devuser;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA connectors TO devuser;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA contracts TO devuser;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA docuseal TO devuser;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA forms TO devuser;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA master TO devuser;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA notifications TO devuser;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA reports TO devuser;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA "userAccess" TO devuser;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA workflow TO devuser;


-- ==========================================================
-- 7. Existing Procedures
-- PostgreSQL 11+
-- ==========================================================

GRANT ALL PRIVILEGES ON ALL PROCEDURES IN SCHEMA admin TO devuser;
GRANT ALL PRIVILEGES ON ALL PROCEDURES IN SCHEMA ai TO devuser;
GRANT ALL PRIVILEGES ON ALL PROCEDURES IN SCHEMA audit TO devuser;
GRANT ALL PRIVILEGES ON ALL PROCEDURES IN SCHEMA auth TO devuser;
GRANT ALL PRIVILEGES ON ALL PROCEDURES IN SCHEMA connectors TO devuser;
GRANT ALL PRIVILEGES ON ALL PROCEDURES IN SCHEMA contracts TO devuser;
GRANT ALL PRIVILEGES ON ALL PROCEDURES IN SCHEMA docuseal TO devuser;
GRANT ALL PRIVILEGES ON ALL PROCEDURES IN SCHEMA forms TO devuser;
GRANT ALL PRIVILEGES ON ALL PROCEDURES IN SCHEMA master TO devuser;
GRANT ALL PRIVILEGES ON ALL PROCEDURES IN SCHEMA notifications TO devuser;
GRANT ALL PRIVILEGES ON ALL PROCEDURES IN SCHEMA reports TO devuser;
GRANT ALL PRIVILEGES ON ALL PROCEDURES IN SCHEMA "userAccess" TO devuser;
GRANT ALL PRIVILEGES ON ALL PROCEDURES IN SCHEMA workflow TO devuser;




-- ==========================================================
-- 9. Default Privileges - Future Tables
-- ==========================================================

ALTER DEFAULT PRIVILEGES IN SCHEMA admin
GRANT ALL PRIVILEGES ON TABLES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA ai
GRANT ALL PRIVILEGES ON TABLES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA audit
GRANT ALL PRIVILEGES ON TABLES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA auth
GRANT ALL PRIVILEGES ON TABLES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA connectors
GRANT ALL PRIVILEGES ON TABLES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA contracts
GRANT ALL PRIVILEGES ON TABLES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA docuseal
GRANT ALL PRIVILEGES ON TABLES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA forms
GRANT ALL PRIVILEGES ON TABLES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA master
GRANT ALL PRIVILEGES ON TABLES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA notifications
GRANT ALL PRIVILEGES ON TABLES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA reports
GRANT ALL PRIVILEGES ON TABLES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA "userAccess"
GRANT ALL PRIVILEGES ON TABLES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA workflow
GRANT ALL PRIVILEGES ON TABLES TO devuser;


-- ==========================================================
-- 10. Default Privileges - Future Sequences
-- ==========================================================

ALTER DEFAULT PRIVILEGES IN SCHEMA admin
GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA ai
GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA audit
GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA auth
GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA connectors
GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA contracts
GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA docuseal
GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA forms
GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA master
GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA notifications
GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA reports
GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA "userAccess"
GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA workflow
GRANT ALL PRIVILEGES ON SEQUENCES TO devuser;


-- ==========================================================
-- 11. Default Privileges - Future Functions
-- ==========================================================

ALTER DEFAULT PRIVILEGES IN SCHEMA admin
GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA ai
GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA audit
GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA auth
GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA connectors
GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA contracts
GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA docuseal
GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA forms
GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA master
GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA notifications
GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA reports
GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA "userAccess"
GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;

ALTER DEFAULT PRIVILEGES IN SCHEMA workflow
GRANT ALL PRIVILEGES ON FUNCTIONS TO devuser;
