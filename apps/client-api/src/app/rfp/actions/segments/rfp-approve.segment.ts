import type { Prisma } from '@clm/client-database';
import {
  GROUP_APPROVAL_RESOLUTION,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import type { PerformFormActionRequestDto } from '../../../form-actions/dto/perform-form-action.dto.js';
import { buildActionStamp } from '../../../delegation/delegation.stamp.js';
import {
  resolveEligibleCount,
  shouldAdminBypassGroupQuorum,
} from '../../../form-actions/form-action-engine/segments/approve.segment.js';
import { recordSubsetApproveVote } from '../../../form-actions/form-action-engine/segments/group-resolution.js';
import { saveApprovalQuestionnaires } from '../../../form-actions/form-action-engine/segments/questionnaire.writer.js';
import {
  normalizeGroupResolution,
  type LoadedActionContext,
} from '../../../form-actions/form-action-engine/validators/common.validation.js';
import { completeApprovedRfpLevel } from './rfp-advance.level.js';

type Tx = Prisma.TransactionClient;

function resolveActionStamp(ctx: LoadedActionContext) {
  const slotOwnerId = ctx.delegationAccess.slotOwnerId ?? ctx.actor.profileId;
  return buildActionStamp({
    slotOwnerId,
    isDelegateActing: ctx.delegationAccess.isDelegateActing,
    actorId: ctx.actor.profileId,
  });
}

export async function runRfpApproveSegment(
  tx: Tx,
  ctx: LoadedActionContext,
  body: PerformFormActionRequestDto,
): Promise<{
  formStatus: string;
  levelStatus: string;
  levelCompleted: boolean;
  message: string;
  subsetId?: string | null;
}> {
  const { approval, actor } = ctx;
  const comments = body.comments?.trim() || null;
  const groupMode = normalizeGroupResolution(approval.groupApprovalResolution);
  const actionStamp = resolveActionStamp(ctx);

  await saveApprovalQuestionnaires(tx, {
    submissionApprovalId: approval.id,
    actorId: actor.profileId,
    answers: body.questionnaire,
  });

  if (groupMode === GROUP_APPROVAL_RESOLUTION.ANYONE) {
    return completeApprovedRfpLevel(tx, {
      rfpSubmissionId: ctx.form.id,
      approval,
      actorId: actor.profileId,
      comments,
      witnessName: body.witnessName,
      witnessEmail: body.witnessEmail,
      actionStamp,
    });
  }

  if (shouldAdminBypassGroupQuorum(ctx)) {
    return completeApprovedRfpLevel(tx, {
      rfpSubmissionId: ctx.form.id,
      approval,
      actorId: actor.profileId,
      comments,
      witnessName: body.witnessName,
      witnessEmail: body.witnessEmail,
      actionStamp,
    });
  }

  const eligibleCount = await resolveEligibleCount(tx, ctx);
  const slotOwnerId = actionStamp.userId;

  const vote = await recordSubsetApproveVote(tx, {
    rfpSubmissionId: ctx.form.id,
    workflowLevelId: approval.workflowLevelId,
    slotOwnerId,
    actorId: actor.profileId,
    roleId: approval.roleId,
    departmentId: approval.departmentId,
    comments,
    groupMode,
    eligibleCount,
    witnessName: body.witnessName,
    witnessEmail: body.witnessEmail,
    delegateUserId: actionStamp.delegateUserId,
  });

  await tx.submissionApprovals.update({
    where: { id: approval.id },
    data: {
      comments,
      updatedBy: actor.profileId,
      updatedAt: new Date(),
      witnessName: body.witnessName ?? undefined,
      witnessEmail: body.witnessEmail ?? undefined,
    },
  });

  if (!vote.levelComplete) {
    return {
      formStatus: ctx.form.status,
      levelStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      levelCompleted: false,
      subsetId: vote.subsetId,
      message: `Approval recorded (${vote.approvedVotes}/${vote.required}); level still pending`,
    };
  }

  return completeApprovedRfpLevel(tx, {
    rfpSubmissionId: ctx.form.id,
    approval,
    actorId: actor.profileId,
    comments,
    witnessName: body.witnessName,
    witnessEmail: body.witnessEmail,
    actionStamp,
  });
}
