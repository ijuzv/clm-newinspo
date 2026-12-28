-- Vendor signed NDA on organisations + sourceType vendor_nda.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_enum
        WHERE enumtypid = 'forms.file_attachment_source_type'::regtype
          AND enumlabel = 'vendor_nda'
    ) THEN
        ALTER TYPE forms.file_attachment_source_type
            ADD VALUE 'vendor_nda';
    END IF;
END
$$;

ALTER TABLE master.organisations
    ADD COLUMN IF NOT EXISTS "fileAttachmentId" UUID,
    ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_organisations_nda_file_attachment'
    ) THEN
        ALTER TABLE master.organisations
            ADD CONSTRAINT fk_organisations_nda_file_attachment
            FOREIGN KEY ("fileAttachmentId")
            REFERENCES forms."fileAttachments"(id)
            ON UPDATE NO ACTION
            ON DELETE SET NULL;
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_organisations_nda_file_attachment
    ON master.organisations ("fileAttachmentId");
