-- NDA uploads use file_attachment_kind = nda_document.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_enum
        WHERE enumtypid = 'forms.file_attachment_kind'::regtype
          AND enumlabel = 'nda_document'
    ) THEN
        ALTER TYPE forms.file_attachment_kind
            ADD VALUE 'nda_document';
    END IF;
END
$$;
