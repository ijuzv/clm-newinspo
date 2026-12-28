import { clientFetch } from '../../../lib/query.js';

export const PROPOSAL_EVALUATION_ACTION = {
  RECOMMEND: 'RECOMMEND',
  DO_NOT_RECOMMEND: 'DO_NOT_RECOMMEND',
  REQUEST_CLARIFICATION: 'REQUEST_CLARIFICATION',
  SKIP: 'SKIP',
  COMPLETE_ALL: 'COMPLETE_ALL',
  AWARD: 'AWARD',
} as const;

export type ProposalEvaluationAction =
  (typeof PROPOSAL_EVALUATION_ACTION)[keyof typeof PROPOSAL_EVALUATION_ACTION];

export type EvaluationScoreInput = {
  criteriaId: string;
  score: number;
};

export type ProposalEvaluationActionBody = {
  action: ProposalEvaluationAction;
  proposalId?: string | null;
  scores?: EvaluationScoreInput[];
  /** Subject line for REQUEST_CLARIFICATION */
  comments?: string | null;
  /** Question body for REQUEST_CLARIFICATION */
  questions?: string | null;
  closedAt?: string | null;
  documents?: Array<{
    fileKey: string;
    originalFileName?: string | null;
    fileType?: string | null;
    sizeInBytes?: number | null;
    categoryId?: string;
    description?: string | null;
  }>;
  fileKey?: string | null;
  originalFileName?: string | null;
  fileType?: string | null;
  sizeInBytes?: number | null;
  categoryId?: string | null;
  description?: string | null;
};

export type ProposalEvaluationActionResult = {
  message?: string;
  rfpStatus?: string;
  advanced?: boolean;
  proposalId?: string | null;
  action?: string;
};

export const proposalEvaluationApi = {
  act: (rfpId: string, body: ProposalEvaluationActionBody) =>
    clientFetch<ProposalEvaluationActionResult>(
      `/proposal-evaluation/rfps/${rfpId}/actions`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),
};
