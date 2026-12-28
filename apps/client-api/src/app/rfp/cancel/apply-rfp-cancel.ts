import type { Prisma } from '@clm/client-database';
import { PROPOSAL_STATUS } from '@clm/workflow';
import {
  RFP_EVALUATION_APPROVAL_SCOPE,
  RFP_PUBLISH_APPROVAL_SCOPE,
} from '../../proposal-evaluation/approval-scope.js';
import { RFP_STATUS, RFP_VENDOR_INVITATION_STATUS } from '../rfp-status.js';
import {
  RFP_CANCEL_LIVE_APPROVAL_STATUSES,
  RFP_CANCEL_LIVE_EVAL_ROW_STATUSES,
  RFP_CANCEL_PROPOSAL_STATUSES,
  RFP_CANCEL_WORKFLOW_SCOPE,
  type RfpCancelWorkflowScope,
} from './rfp-cancel.constants.js';

type Tx = Prisma.TransactionClient;

const LIVE_APPROVAL = {
  isActive: true,
  approvalStatus: { in: [...RFP_CANCEL_LIVE_APPROVAL_STATUSES] },
};

/**
 * Persist cancelled status + reason, drop live workflow from queues, expire invites,
 * and mark live proposals cancelled. Does not soft-delete RFP/proposal rows.
 */
export async function applyRfpCancel(
  tx: Tx,
  input: {
    rfpId: string;
    actorId: string;
    comments: string;
    workflowScope: RfpCancelWorkflowScope | null;
    now?: Date;
  },
): Promise<{ updated: number }> {
  const now = input.now ?? new Date();
  const updated = await tx.rfpSubmissions.updateMany({
    where: {
      id: input.rfpId,
      isActive: true,
      rfpStatus: { not: RFP_STATUS.CANCELLED },
    },
    data: {
      rfpStatus: RFP_STATUS.CANCELLED,
      cancellationComments: input.comments,
      updatedBy: input.actorId,
      updatedAt: now,
    },
  });
  if (updated.count < 1) {
    return { updated: 0 };
  }

  await tx.proposalSubmissions.updateMany({
    where: {
      rfpSubmissionId: input.rfpId,
      isActive: true,
      status: { in: [...RFP_CANCEL_PROPOSAL_STATUSES] },
    },
    data: {
      status: PROPOSAL_STATUS.CANCELLED,
      updatedBy: input.actorId,
      updatedAt: now,
    },
  });

  if (input.workflowScope === RFP_CANCEL_WORKFLOW_SCOPE.PUBLISH) {
    await deactivateLiveApprovals(tx, {
      rfpId: input.rfpId,
      actorId: input.actorId,
      now,
      // Publish chain (isProposalEvaluation=false). Leave approved rows active
      // so the cancelled RFP detail stepper still shows completed levels.
      scope: RFP_PUBLISH_APPROVAL_SCOPE,
    });
  } else if (input.workflowScope === RFP_CANCEL_WORKFLOW_SCOPE.EVAL) {
    await deactivateLiveApprovals(tx, {
      rfpId: input.rfpId,
      actorId: input.actorId,
      now,
      // Shared proposal-evaluation chain (isProposalEvaluation=true).
      scope: RFP_EVALUATION_APPROVAL_SCOPE,
    });
    await tx.proposalEvaluationApproval.updateMany({
      where: {
        rfpSubmissionId: input.rfpId,
        isActive: true,
        status: { in: [...RFP_CANCEL_LIVE_EVAL_ROW_STATUSES] },
      },
      data: {
        isActive: false,
        updatedBy: input.actorId,
        updatedAt: now,
      },
    });
  }

  await tx.rfpVendorInvitations.updateMany({
    where: {
      rfpSubmissionId: input.rfpId,
      isActive: true,
      status: {
        notIn: [
          RFP_VENDOR_INVITATION_STATUS.DECLINED,
          RFP_VENDOR_INVITATION_STATUS.EXPIRED,
        ],
      },
    },
    data: {
      status: RFP_VENDOR_INVITATION_STATUS.EXPIRED,
      expiredAt: now,
      updatedBy: input.actorId,
      updatedAt: now,
    },
  });

  return { updated: updated.count };
}

async function deactivateLiveApprovals(
  tx: Tx,
  input: {
    rfpId: string;
    actorId: string;
    now: Date;
    scope:
      | typeof RFP_PUBLISH_APPROVAL_SCOPE
      | typeof RFP_EVALUATION_APPROVAL_SCOPE;
  },
): Promise<void> {
  const liveWhere = {
    rfpSubmissionId: input.rfpId,
    ...input.scope,
    ...LIVE_APPROVAL,
  };
  await tx.submissionApprovals.updateMany({
    where: liveWhere,
    data: {
      isActive: false,
      updatedBy: input.actorId,
      updatedAt: input.now,
    },
  });
  // Subset has no isProposalEvaluation column — live rows on this RFP only.
  await tx.submissionApprovalsSubset.updateMany({
    where: {
      rfpSubmissionId: input.rfpId,
      ...LIVE_APPROVAL,
    },
    data: {
      isActive: false,
      updatedBy: input.actorId,
      updatedAt: input.now,
    },
  });
}
