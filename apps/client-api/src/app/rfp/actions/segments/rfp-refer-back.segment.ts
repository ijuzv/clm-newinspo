import type { Prisma } from '@clm/client-database';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import type { PerformFormActionRequestDto } from '../../../form-actions/dto/perform-form-action.dto.js';
import { buildActionStamp } from '../../../delegation/delegation.stamp.js';
import { saveApprovalQuestionnaires } from '../../../form-actions/form-action-engine/segments/questionnaire.writer.js';
import type { LoadedActionContext } from '../../../form-actions/form-action-engine/validators/common.validation.js';
import { RFP_STATUS } from '../../rfp-status.js';

type Tx = Prisma.TransactionClient;

function resolveActionStamp(ctx: LoadedActionContext) {
  const slotOwnerId = ctx.delegationAccess.slotOwnerId ?? ctx.actor.profileId;
  return buildActionStamp({
    slotOwnerId,
    isDelegateActing: ctx.delegationAccess.isDelegateActing,
    actorId: ctx.actor.profileId,
  });
}

export async function runRfpReferBackSegment(
  tx: Tx,
  ctx: LoadedActionContext,
  body: PerformFormActionRequestDto,
): Promise<{
  formStatus: string;
  levelStatus: string;
  levelCompleted: boolean;
  message: string;
}> {
  const now = new Date();
  const comments = body.comments?.trim() || null;
  const stamp = resolveActionStamp(ctx);

  await saveApprovalQuestionnaires(tx, {
    submissionApprovalId: ctx.approval.id,
    actorId: ctx.actor.profileId,
    answers: body.questionnaire,
  });

  await tx.submissionApprovals.update({
    where: { id: ctx.approval.id },
    data: {
      approvalStatus: SUBMISSION_APPROVAL_STATUS.REFER_BACK,
      userId: stamp.userId,
      delegateUserId: stamp.delegateUserId,
      actionAt: now,
      comments,
      updatedBy: ctx.actor.profileId,
      updatedAt: now,
    },
  });

  await tx.rfpSubmissions.update({
    where: { id: ctx.form.id },
    data: {
      rfpStatus: RFP_STATUS.REFER_BACK,
      updatedBy: ctx.actor.profileId,
      updatedAt: now,
    },
  });

  return {
    formStatus: RFP_STATUS.REFER_BACK,
    levelStatus: SUBMISSION_APPROVAL_STATUS.REFER_BACK,
    levelCompleted: true,
    message: 'RFP referred back to requestor',
  };
}
