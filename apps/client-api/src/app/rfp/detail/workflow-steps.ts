import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { mapApprovalStatus } from '../../common/workflow-step-status.js';
import { RFP_STATUS } from '../rfp-status.js';
import { toUtcDateOnly } from '../rfp-deadline.js';
import type { RfpDetailWorkflowStepDto } from './dto/get-rfp-form-detail.response.dto.js';

export type RfpWorkflowStepStatus = RfpDetailWorkflowStepDto['status'];
export type RfpWorkflowStepKind = RfpDetailWorkflowStepDto['kind'];

export type WorkflowApprovalInput = {
  id: string;
  levelOrder: number;
  approvalStatus: string;
  isFinalApprover: boolean;
  roleName: string | null;
  isProposalEvaluation?: boolean;
};

const PLACEHOLDER = {
  vendors: {
    kind: 'vendors' as const,
    id: 'vendors',
    label: 'Vendors',
    levelOrder: null,
  },
  evaluation: {
    kind: 'evaluation' as const,
    id: 'evaluation',
    label: 'Evaluation',
    levelOrder: null,
  },
  award: {
    kind: 'award' as const,
    id: 'award',
    label: 'Award',
    levelOrder: null,
  },
};

function collapseLevelStatus(statuses: string[]): RfpWorkflowStepStatus {
  if (statuses.length === 0) return 'pending';
  if (statuses.every((s) => s === SUBMISSION_APPROVAL_STATUS.APPROVED)) {
    return 'completed';
  }
  if (
    statuses.some(
      (s) =>
        s === SUBMISSION_APPROVAL_STATUS.PENDING ||
        s === SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED ||
        s === SUBMISSION_APPROVAL_STATUS.REFER_BACK,
    )
  ) {
    return 'in_progress';
  }
  if (statuses.some((s) => s === SUBMISSION_APPROVAL_STATUS.REJECT)) {
    return 'rejected';
  }
  return 'pending';
}

function vendorStatus(
  rfpStatus: string,
  submissionStartDate: Date | null,
  today: Date,
): RfpWorkflowStepStatus {
  if (rfpStatus === RFP_STATUS.AWARDED) return 'completed';
  if (
    rfpStatus === RFP_STATUS.UNDER_EVALUATION ||
    rfpStatus === RFP_STATUS.CLOSED ||
    rfpStatus === RFP_STATUS.NO_PROPOSALS_RECEIVED
  ) {
    return 'completed';
  }
  if (rfpStatus === RFP_STATUS.OPEN && submissionStartDate) {
    if (toUtcDateOnly(submissionStartDate) <= toUtcDateOnly(today)) {
      return 'in_progress';
    }
  }
  return 'pending';
}

function rfpLevelSteps(
  approvals: WorkflowApprovalInput[],
): RfpDetailWorkflowStepDto[] {
  return [...approvals]
    .sort((a, b) => a.levelOrder - b.levelOrder)
    .map((row) => ({
      kind: 'rfp_approval' as const,
      id: row.id,
      label: row.roleName?.trim() || `Level ${row.levelOrder}`,
      status: mapApprovalStatus(row.approvalStatus),
      levelOrder: row.levelOrder,
      isFinalApprover: row.isFinalApprover,
    }));
}

function evaluationSteps(
  approvals: WorkflowApprovalInput[],
): {
  evaluation: RfpDetailWorkflowStepDto[];
  award: RfpDetailWorkflowStepDto;
} | null {
  if (!approvals.length) return null;

  const byLevel = new Map<number, WorkflowApprovalInput[]>();
  for (const row of approvals) {
    const list = byLevel.get(row.levelOrder) ?? [];
    list.push(row);
    byLevel.set(row.levelOrder, list);
  }

  const levels = [...byLevel.entries()].sort((a, b) => a[0] - b[0]);
  const evaluation: RfpDetailWorkflowStepDto[] = [];
  let award: RfpDetailWorkflowStepDto | null = null;

  for (const [levelOrder, rows] of levels) {
    const isFinal = rows.some((r) => r.isFinalApprover);
    const roleName =
      rows.find((r) => r.roleName?.trim())?.roleName?.trim() ??
      (isFinal ? 'Award' : `Level ${levelOrder}`);
    const step: RfpDetailWorkflowStepDto = {
      kind: isFinal ? 'award' : 'evaluation',
      id: isFinal ? `award-${levelOrder}` : `evaluation-${levelOrder}`,
      label: roleName,
      status: collapseLevelStatus(rows.map((r) => r.approvalStatus)),
      levelOrder,
      isFinalApprover: isFinal,
    };
    if (isFinal) award = step;
    else evaluation.push(step);
  }

  return {
    evaluation,
    award: award ?? {
      ...PLACEHOLDER.award,
      status: 'pending',
    },
  };
}

function markCompleted(steps: RfpDetailWorkflowStepDto[]): RfpDetailWorkflowStepDto[] {
  return steps.map((s) => ({ ...s, status: 'completed' as const }));
}

export function buildRfpWorkflowSteps(input: {
  rfpStatus: string;
  submissionStartDate: Date | null;
  today?: Date;
  rfpApprovals: WorkflowApprovalInput[];
  evaluationApprovals: WorkflowApprovalInput[];
}): RfpDetailWorkflowStepDto[] {
  const today = input.today ?? new Date();
  const rfp = rfpLevelSteps(
    input.rfpApprovals.filter((r) => r.isProposalEvaluation !== true),
  );
  const evalRows = input.evaluationApprovals.filter(
    (r) => r.isProposalEvaluation === true,
  );

  const vendors: RfpDetailWorkflowStepDto = {
    ...PLACEHOLDER.vendors,
    status: vendorStatus(input.rfpStatus, input.submissionStartDate, today),
  };

  const expanded = evaluationSteps(evalRows);
  const underEval = input.rfpStatus === RFP_STATUS.UNDER_EVALUATION;
  const awarded = input.rfpStatus === RFP_STATUS.AWARDED;

  let evaluation: RfpDetailWorkflowStepDto[];
  let award: RfpDetailWorkflowStepDto;

  if ((underEval || awarded) && expanded) {
    evaluation = expanded.evaluation;
    award = expanded.award;
  } else {
    evaluation = [
      {
        ...PLACEHOLDER.evaluation,
        status: awarded ? 'completed' : 'pending',
      },
    ];
    award = {
      ...PLACEHOLDER.award,
      status: awarded ? 'completed' : 'pending',
    };
  }

  const steps = [...rfp, vendors, ...evaluation, award];
  if (awarded) return markCompleted(steps);
  return steps;
}
