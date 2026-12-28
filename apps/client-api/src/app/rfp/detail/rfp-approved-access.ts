import type { PrismaService } from '@clm/client-database';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import {
  actorApprovedAnyLevel,
  type ActorBucket,
  type ApprovalRowForAccess,
} from '../../form-detail/tab-access/tab-access.js';

export async function resolveRfpApprovedListAccess(
  db: PrismaService,
  input: {
    rfpSubmissionId: string;
    actor: ActorBucket;
    publishRows: ApprovalRowForAccess[];
    evalRows: ApprovalRowForAccess[];
  },
): Promise<{
  approvals: ApprovalRowForAccess[];
  actorHasSubsetApproval: boolean;
}> {
  const approvals = [...input.publishRows, ...input.evalRows];

  if (input.actor.isAdmin || actorApprovedAnyLevel(approvals, input.actor)) {
    return { approvals, actorHasSubsetApproval: false };
  }

  const subsetHit = await db.submissionApprovalsSubset.findFirst({
    where: {
      rfpSubmissionId: input.rfpSubmissionId,
      isActive: true,
      OR: [
        { userId: input.actor.profileId },
        { delegateUserId: input.actor.profileId },
      ],
      approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
    },
    select: { id: true },
  });

  return {
    approvals,
    actorHasSubsetApproval: subsetHit != null,
  };
}
