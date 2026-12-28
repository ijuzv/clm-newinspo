import { PROPOSAL_EVALUATION_ACTION } from '../proposal-evaluation.actions.js';

export type EvaluationScoreInput = {
  criteriaId: string;
  score: number;
};

export type ClarificationDocumentBody = {
  fileKey: string;
  originalFileName?: string | null;
  fileType?: string | null;
  sizeInBytes?: number | null;
  categoryId: string;
  description?: string | null;
};

export type ProposalEvaluationActionRequest = {
  action: string;
  proposalId?: string | null;
  scores?: EvaluationScoreInput[];
  comments?: string | null;
  questions?: string | null;
  closedAt?: string | null;
  documents?: ClarificationDocumentBody[];
  fileKey?: string | null;
  originalFileName?: string | null;
  fileType?: string | null;
  sizeInBytes?: number | null;
  categoryId?: string | null;
  description?: string | null;
};

export function parseProposalEvaluationActionBody(
  raw: Record<string, unknown>,
): ProposalEvaluationActionRequest {
  const action =
    typeof raw.action === 'string' ? raw.action.trim().toUpperCase() : '';
  const proposalId =
    typeof raw.proposalId === 'string' ? raw.proposalId.trim() : null;
  const comments =
    typeof raw.comments === 'string'
      ? raw.comments
      : raw.comments == null
        ? null
        : String(raw.comments);
  const closedAt =
    typeof raw.closedAt === 'string'
      ? raw.closedAt.trim()
      : null;
  const questions =
    typeof raw.questions === 'string'
      ? raw.questions
      : raw.questions == null
        ? null
        : String(raw.questions);
  const fileKey =
    typeof raw.fileKey === 'string' ? raw.fileKey.trim() : null;
  const originalFileName =
    typeof raw.originalFileName === 'string'
      ? raw.originalFileName.trim()
      : null;
  const fileType =
    typeof raw.fileType === 'string' ? raw.fileType.trim() : null;
  const sizeInBytes =
    typeof raw.sizeInBytes === 'number' && Number.isFinite(raw.sizeInBytes)
      ? raw.sizeInBytes
      : null;
  const categoryId =
    typeof raw.categoryId === 'string' ? raw.categoryId.trim() : null;
  const description =
    typeof raw.description === 'string' ? raw.description.trim() : null;

  let scores: EvaluationScoreInput[] | undefined;
  if (Array.isArray(raw.scores)) {
    scores = raw.scores.map((row) => {
      const item = row as Record<string, unknown>;
      const criteriaId =
        typeof item.criteriaId === 'string' ? item.criteriaId.trim() : '';
      const score = Number(item.score);
      return { criteriaId, score };
    });
  }

  let documents: ClarificationDocumentBody[] | undefined;
  if (Array.isArray(raw.documents)) {
    documents = raw.documents.map((row) => {
      const item = (row ?? {}) as Record<string, unknown>;
      return {
        fileKey: typeof item.fileKey === 'string' ? item.fileKey.trim() : '',
        originalFileName:
          typeof item.originalFileName === 'string'
            ? item.originalFileName.trim()
            : null,
        fileType:
          typeof item.fileType === 'string' ? item.fileType.trim() : null,
        sizeInBytes:
          typeof item.sizeInBytes === 'number' &&
          Number.isFinite(item.sizeInBytes)
            ? item.sizeInBytes
            : null,
        categoryId:
          typeof item.categoryId === 'string' ? item.categoryId.trim() : '',
        description:
          typeof item.description === 'string'
            ? item.description.trim()
            : null,
      };
    });
  }

  return {
    action,
    proposalId,
    scores,
    comments,
    questions,
    closedAt,
    documents,
    fileKey,
    originalFileName,
    fileType,
    sizeInBytes,
    categoryId,
    description,
  };
}

export function actionRequiresProposalId(action: string): boolean {
  return (
    action === PROPOSAL_EVALUATION_ACTION.RECOMMEND ||
    action === PROPOSAL_EVALUATION_ACTION.DO_NOT_RECOMMEND ||
    action === PROPOSAL_EVALUATION_ACTION.REQUEST_CLARIFICATION ||
    action === PROPOSAL_EVALUATION_ACTION.AWARD
  );
}

/** Scores apply only to recommend actions — never SKIP / COMPLETE_ALL. */
export function actionCanAcceptScores(action: string): boolean {
  return (
    action === PROPOSAL_EVALUATION_ACTION.RECOMMEND ||
    action === PROPOSAL_EVALUATION_ACTION.DO_NOT_RECOMMEND
  );
}

/**
 * When RFP has evaluation criteria enabled, RECOMMEND / DO_NOT_RECOMMEND
 * must include scores. SKIP / COMPLETE_ALL never require scores.
 */
export function actionRequiresScores(
  action: string,
  isEvaluationCriteriaEnabled: boolean,
): boolean {
  return isEvaluationCriteriaEnabled && actionCanAcceptScores(action);
}
