-- organisations.verified was a boolean (true = approved, false = not reviewed).
-- Store Approved / Rejected, and leave it empty until an admin decides.
-- Rejected NDAs drop the file link; the reason is kept on rejectComments.

ALTER TABLE master.organisations
    ADD COLUMN IF NOT EXISTS "rejectComments" VARCHAR(2000);

ALTER TABLE master.organisations
    ALTER COLUMN verified DROP NOT NULL;

ALTER TABLE master.organisations
    ALTER COLUMN verified DROP DEFAULT;

ALTER TABLE master.organisations
    ALTER COLUMN verified TYPE VARCHAR(20)
    USING (
        CASE
            WHEN verified IS TRUE THEN 'Approved'
            ELSE NULL
        END
    );

ALTER TABLE master.organisations
    DROP CONSTRAINT IF EXISTS ck_organisations_nda_verified;

ALTER TABLE master.organisations
    ADD CONSTRAINT ck_organisations_nda_verified
    CHECK (verified IS NULL OR verified IN ('Approved', 'Rejected'));
