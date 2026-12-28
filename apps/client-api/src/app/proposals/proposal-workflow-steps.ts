import {
  EVALUATION_APPROVAL_STATUS,
  PROPOSAL_STATUS,
} from '../proposal-evaluation/proposal-evaluation.constants.js';
import { mapApprovalStatus } from '../common/workflow-step-status.js';

export type ProposalWorkflowStepStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'rejected';

export type ProposalWorkflowStepKind = 'proposal' | 'evaluation' | 'award';

export type ProposalWorkflowStep = {
  kind: ProposalWorkflowStepKind;
  id: string;
  label: string;
  status: ProposalWorkflowStepStatus;
  levelOrder: number | null;
  isFinalApprover?: boolean;
};

export type ProposalWorkflowApprovalInput = {
  id: string;
  levelOrder: number;
  approvalStatus: string;
  isFinalApprover: boolean;
  isProposalEvaluation?: boolean;
  formTypeCode?: string | null;
};

export type ProposalEvalRowInput = {
  submissionApprovalId: string | null;
  status: string | null;
};

const PROPOSAL_OR_EVAL_FORM_TYPES = new Set(['proposals', 'evaluation']);

const PLACEHOLDER = {
  evaluation: {
    kind: 'evaluation' as const,
    id: 'evaluation',
    label: 'Evaluation',
    levelOrder: null as number | null,
  },
  award: {
    kind: 'award' as const,
    id: 'award',
    label: 'Award',
    levelOrder: null as number | null,
  },
};

const STATUS_RANK: Record<ProposalWorkflowStepStatus, number> = {
  pending: 0,
  completed: 1,
  in_progress: 2,
  rejected: 3,
};

export function isProposalOrEvalApproval(
  row: Pick<ProposalWorkflowApprovalInput, 'isProposalEvaluation' | 'formTypeCode'>,
): boolean {
  if (row.isProposalEvaluation === true) return true;
  const code = row.formTypeCode?.trim().toLowerCase();
  return code != null && PROPOSAL_OR_EVAL_FORM_TYPES.has(code);
}

function stepKind(
  row: ProposalWorkflowApprovalInput,
): 'proposal' | 'evaluation' {
  if (row.isProposalEvaluation === true) return 'evaluation';
  if (row.formTypeCode?.trim().toLowerCase() === 'evaluation') return 'evaluation';
  return 'proposal';
}

function mapEvalRowStatus(
  status: string | null | undefined,
): ProposalWorkflowStepStatus | null {
  if (!status) return null;
  if (status === EVALUATION_APPROVAL_STATUS.REJECTED) return 'rejected';
  if (
    status === EVALUATION_APPROVAL_STATUS.COMPLETED ||
    status === EVALUATION_APPROVAL_STATUS.SELECTED ||
    status === EVALUATION_APPROVAL_STATUS.APPROVED ||
    status === EVALUATION_APPROVAL_STATUS.SKIPPED
  ) {
    return 'completed';
  }
  if (
    status === EVALUATION_APPROVAL_STATUS.PENDING ||
    status === EVALUATION_APPROVAL_STATUS.UNDER_REVIEW ||
    status === EVALUATION_APPROVAL_STATUS.SUBMITTED
  ) {
    return 'in_progress';
  }
  return 'pending';
}

function strongerStatus(
  a: ProposalWorkflowStepStatus,
  b: ProposalWorkflowStepStatus,
): ProposalWorkflowStepStatus {
  return STATUS_RANK[b] > STATUS_RANK[a] ? b : a;
}

function collapseStatuses(
  statuses: ProposalWorkflowStepStatus[],
): ProposalWorkflowStepStatus {
  if (statuses.length === 0) return 'pending';
  return statuses.reduce(strongerStatus);
}

function levelLabel(levelOrder: number): string {
  return `Level ${levelOrder}`;
}

function isAwardedProposal(proposalStatus: string | null): boolean {
  const s = (proposalStatus ?? '').trim().toLowerCase();
  return s === PROPOSAL_STATUS.SELECTED || s === 'awarded';
}

function toLevelSteps(
  approvals: ProposalWorkflowApprovalInput[],
  kind: 'proposal' | 'evaluation',
  evalByApprovalId: Map<string, string>,
): ProposalWorkflowStep[] {
  const byLevel = new Map<number, ProposalWorkflowApprovalInput[]>();
  for (const row of approvals) {
    if (stepKind(row) !== kind) continue;
    const list = byLevel.get(row.levelOrder) ?? [];
    list.push(row);
    byLevel.set(row.levelOrder, list);
  }

  return [...byLevel.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([levelOrder, rows]) => {
      const shared = collapseStatuses(
        rows.map((r) => mapApprovalStatus(r.approvalStatus)),
      );
      const overlays = rows
        .map((r) => mapEvalRowStatus(evalByApprovalId.get(r.id)))
        .filter((s): s is ProposalWorkflowStepStatus => s != null);
      return {
        kind,
        id: `${kind}-${levelOrder}`,
        label: levelLabel(levelOrder),
        status: overlays.length ? collapseStatuses(overlays) : shared,
        levelOrder,
        isFinalApprover: rows.some((r) => r.isFinalApprover),
      };
    });
}

/** Split evaluation levels; final approver becomes Award (same idea as RFP detail). */
function evaluationAndAward(
  approvals: ProposalWorkflowApprovalInput[],
  evalByApprovalId: Map<string, string>,
  proposalStatus: string | null,
): { evaluation: ProposalWorkflowStep[]; award: ProposalWorkflowStep } {
  const levels = toLevelSteps(approvals, 'evaluation', evalByApprovalId);
  const awarded = isAwardedProposal(proposalStatus);

  if (!levels.length) {
    return {
      evaluation: [
        {
          ...PLACEHOLDER.evaluation,
          status: awarded ? 'completed' : 'pending',
        },
      ],
      award: {
        ...PLACEHOLDER.award,
        status: awarded ? 'completed' : 'pending',
      },
    };
  }

  const evaluation: ProposalWorkflowStep[] = [];
  let award: ProposalWorkflowStep | null = null;
  for (const step of levels) {
    if (step.isFinalApprover) {
      award = {
        ...step,
        kind: 'award',
        id: 'award',
        label: 'Award',
      };
    } else {
      evaluation.push(step);
    }
  }

  return {
    evaluation: evaluation.length
      ? evaluation
      : [
          {
            ...PLACEHOLDER.evaluation,
            status: awarded ? 'completed' : 'pending',
          },
        ],
    award: award ?? {
      ...PLACEHOLDER.award,
      status: awarded ? 'completed' : 'pending',
    },
  };
}

/** If this proposal was rejected, the last acted level shows Rejected. */
function markLastRejected(
  steps: ProposalWorkflowStep[],
  proposalStatus: string | null,
): ProposalWorkflowStep[] {
  if (proposalStatus !== PROPOSAL_STATUS.REJECTED) return steps;
  if (steps.some((s) => s.status === 'rejected')) return steps;
  let lastActed = -1;
  for (let i = 0; i < steps.length; i++) {
    if (steps[i]!.status !== 'pending') lastActed = i;
  }
  if (lastActed < 0) return steps;
  return steps.map((s, i) =>
    i === lastActed ? { ...s, status: 'rejected' as const } : s,
  );
}

function isWithdrawnProposal(proposalStatus: string | null): boolean {
  return (proposalStatus ?? '').trim().toLowerCase() === PROPOSAL_STATUS.WITHDRAWN;
}

/**
 * Vendor withdraw: drop this proposal's pending/upcoming eval levels + Award.
 * Cut = first proposalEvaluationApproval marked withdrawn (per-proposal only).
 * Prior completed levels keep their status. No eval rows → empty eval/award strip.
 */
function trimStepsAfterWithdraw(
  steps: ProposalWorkflowStep[],
  approvals: ProposalWorkflowApprovalInput[],
  evalByApprovalId: Map<string, string>,
): ProposalWorkflowStep[] {
  const levelByApprovalId = new Map(
    approvals.map((a) => [a.id, a.levelOrder] as const),
  );
  let cut: number | null = null;
  for (const [approvalId, status] of evalByApprovalId) {
    if (status !== EVALUATION_APPROVAL_STATUS.WITHDRAWN) continue;
    const levelOrder = levelByApprovalId.get(approvalId);
    if (levelOrder == null) continue;
    cut = cut == null ? levelOrder : Math.min(cut, levelOrder);
  }

  return steps.filter((step) => {
    if (step.kind === 'proposal') return true;
    if (cut == null) return false;
    if (step.levelOrder == null) return false;
    return step.levelOrder < cut;
  });
}

/**
 * Proposal levels + evaluation (or Evaluation pending) + Award at the end.
 * Mirrors RFP detail workflow placeholders when eval approvals are missing.
 * Withdrawn proposals: omit this vendor's cut level and everything after.
 */
export function buildProposalWorkflowSteps(input: {
  proposalStatus: string | null;
  approvals: ProposalWorkflowApprovalInput[];
  evaluationRows?: ProposalEvalRowInput[];
}): ProposalWorkflowStep[] {
  const approvals = input.approvals.filter(isProposalOrEvalApproval);
  const evalByApprovalId = new Map<string, string>();
  for (const row of input.evaluationRows ?? []) {
    const id = row.submissionApprovalId?.trim();
    if (!id || row.status == null) continue;
    evalByApprovalId.set(id, row.status);
  }

  const proposal = toLevelSteps(approvals, 'proposal', evalByApprovalId);
  const { evaluation, award } = evaluationAndAward(
    approvals,
    evalByApprovalId,
    input.proposalStatus,
  );

  const steps = [...proposal, ...evaluation, award];
  if (isAwardedProposal(input.proposalStatus)) {
    return steps.map((s) => ({ ...s, status: 'completed' as const }));
  }
  const withReject = markLastRejected(steps, input.proposalStatus);
  if (!isWithdrawnProposal(input.proposalStatus)) return withReject;
  return trimStepsAfterWithdraw(withReject, approvals, evalByApprovalId);
}
