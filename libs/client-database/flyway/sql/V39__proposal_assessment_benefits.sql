-- Extras the proposal offers beyond the criteria and requirements.
-- Empty array means the report hides the block. Scores do not use this column.

ALTER TABLE forms."proposalAssessments"
    ADD COLUMN IF NOT EXISTS "additionalBenefits" JSONB NOT NULL DEFAULT '[]'::jsonb;
