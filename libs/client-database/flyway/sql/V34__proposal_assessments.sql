-- R04 gap findings and R10 criterion scores. One current assessment per proposal.

CREATE TABLE IF NOT EXISTS forms."proposalAssessments" (
    id                     UUID PRIMARY KEY DEFAULT uuidv7(),
    "proposalSubmissionId" UUID NOT NULL,
    "rfpSubmissionId"      UUID NOT NULL,
    "runId"                UUID NOT NULL,
    status                 VARCHAR(20) NOT NULL DEFAULT 'pending',
    "modelId"              VARCHAR(150),
    error                  TEXT,
    "createdAt"            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt"            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_proposal_assessments_proposal UNIQUE ("proposalSubmissionId"),
    CONSTRAINT ck_proposal_assessments_status CHECK (
        status IN ('pending', 'ready', 'failed')
    ),
    CONSTRAINT fk_proposal_assessments_proposal
        FOREIGN KEY ("proposalSubmissionId")
        REFERENCES forms."proposalSubmissions" (id) ON DELETE CASCADE,
    CONSTRAINT fk_proposal_assessments_rfp
        FOREIGN KEY ("rfpSubmissionId")
        REFERENCES forms."rfpSubmissions" (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_proposal_assessments_rfp
    ON forms."proposalAssessments" ("rfpSubmissionId");
CREATE INDEX IF NOT EXISTS idx_proposal_assessments_status
    ON forms."proposalAssessments" (status);

CREATE TABLE IF NOT EXISTS forms."proposalComplianceFindings" (
    id                UUID PRIMARY KEY DEFAULT uuidv7(),
    "assessmentId"    UUID NOT NULL,
    "fieldKey"        VARCHAR(100) NOT NULL,
    label             VARCHAR(255),
    "requirementText" TEXT,
    result            VARCHAR(40) NOT NULL,
    explanation       TEXT,
    evidence          JSONB NOT NULL DEFAULT '[]'::jsonb,
    "sortOrder"       INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT uq_proposal_compliance_findings_field UNIQUE ("assessmentId", "fieldKey"),
    CONSTRAINT ck_proposal_compliance_findings_result CHECK (
        result IN ('MET', 'PARTIAL', 'GAP', 'INSUFFICIENT_EVIDENCE')
    ),
    CONSTRAINT fk_proposal_compliance_findings_assessment
        FOREIGN KEY ("assessmentId")
        REFERENCES forms."proposalAssessments" (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_proposal_compliance_findings_assessment
    ON forms."proposalComplianceFindings" ("assessmentId");

CREATE TABLE IF NOT EXISTS forms."proposalCriterionScores" (
    id                     UUID PRIMARY KEY DEFAULT uuidv7(),
    "assessmentId"         UUID NOT NULL,
    "evaluationCriteriaId" UUID NOT NULL,
    "suggestedScore"       NUMERIC(12, 2),
    explanation            TEXT,
    evidence               JSONB NOT NULL DEFAULT '[]'::jsonb,
    CONSTRAINT uq_proposal_criterion_scores_criteria UNIQUE ("assessmentId", "evaluationCriteriaId"),
    CONSTRAINT ck_proposal_criterion_scores_range CHECK (
        "suggestedScore" IS NULL
        OR ("suggestedScore" >= 0 AND "suggestedScore" <= 100)
    ),
    CONSTRAINT fk_proposal_criterion_scores_assessment
        FOREIGN KEY ("assessmentId")
        REFERENCES forms."proposalAssessments" (id) ON DELETE CASCADE,
    CONSTRAINT fk_proposal_criterion_scores_criteria
        FOREIGN KEY ("evaluationCriteriaId")
        REFERENCES forms."rfpEvaluationCriteria" (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_proposal_criterion_scores_assessment
    ON forms."proposalCriterionScores" ("assessmentId");
