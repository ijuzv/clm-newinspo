-- Organisation NDA: tenant-level NDA uploads (history kept; UI shows latest).

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_enum
        WHERE enumtypid = 'forms.file_attachment_source_type'::regtype
          AND enumlabel = 'organisation_nda'
    ) THEN
        ALTER TYPE forms.file_attachment_source_type
            ADD VALUE 'organisation_nda';
    END IF;
END
$$;

CREATE TABLE IF NOT EXISTS master."organisationNda"
(
    id UUID PRIMARY KEY DEFAULT uuidv7(),
    "fileAttachmentId" UUID NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "createdBy" UUID NOT NULL,
    "updatedBy" UUID NOT NULL,
    CONSTRAINT uq_organisation_nda_file_attachment UNIQUE ("fileAttachmentId"),
    CONSTRAINT fk_organisation_nda_file_attachment
        FOREIGN KEY ("fileAttachmentId")
        REFERENCES forms."fileAttachments"(id)
        ON UPDATE NO ACTION
        ON DELETE RESTRICT,
    CONSTRAINT fk_organisation_nda_created_by
        FOREIGN KEY ("createdBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE NO ACTION
        ON DELETE RESTRICT,
    CONSTRAINT fk_organisation_nda_updated_by
        FOREIGN KEY ("updatedBy")
        REFERENCES "userAccess"."userProfiles"(id)
        ON UPDATE NO ACTION
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_organisation_nda_active
    ON master."organisationNda" ("isActive");

CREATE INDEX IF NOT EXISTS idx_organisation_nda_created_at
    ON master."organisationNda" ("createdAt" DESC);
