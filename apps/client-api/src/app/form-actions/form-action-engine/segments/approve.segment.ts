import {

  GROUP_APPROVAL_RESOLUTION,

  SUBMISSION_APPROVAL_STATUS,

} from '@clm/workflow';

import type { Prisma } from '@clm/client-database';

import type { PerformFormActionRequestDto } from '../../dto/perform-form-action.dto.js';

import { buildActionStamp } from '../../../delegation/delegation.stamp.js';

import { isPendingApprovalInActorBucket } from '../../../delegation/delegation.access.js';

import {

  countEligibleApprovers,

  countReportingManagerSlots,

  recordSubsetApproveVote,

} from './group-resolution.js';

import { completeApprovedLevel } from './advance.level.js';

import { saveApprovalQuestionnaires } from './questionnaire.writer.js';

import {

  normalizeGroupResolution,

  type LoadedActionContext,

} from '../validators/common.validation.js';



type Tx = Prisma.TransactionClient;



export async function resolveEligibleCount(

  tx: Tx,

  ctx: LoadedActionContext,

): Promise<number> {

  const { approval, requestorManagers, delegationCtx } = ctx;

  if (approval.isReportingManager && delegationCtx) {

    return countReportingManagerSlots({

      primaryManagerId: requestorManagers?.primaryManagerId ?? null,

      secondaryManagerId: requestorManagers?.secondaryManagerId ?? null,

    });

  }

  if (delegationCtx) {

    return Math.max(delegationCtx.slotOwnerIds.length, 1);

  }

  return countEligibleApprovers(tx, {

    roleId: approval.roleId,

    departmentId: approval.departmentId,

  });

}



function resolveActionStamp(ctx: LoadedActionContext) {

  const { delegationAccess, actor } = ctx;

  const slotOwnerId =

    delegationAccess.slotOwnerId ?? actor.profileId;

  return buildActionStamp({

    slotOwnerId,

    isDelegateActing: delegationAccess.isDelegateActing,

    actorId: actor.profileId,

  });

}



/**
 * Admin who is not a valid approver/delegate for this group level completes it
 * immediately (like Anyone) — skip subset quorum.
 */
export function shouldAdminBypassGroupQuorum(ctx: LoadedActionContext): boolean {
  if (!ctx.actor.isAdmin) return false;
  return !isPendingApprovalInActorBucket({
    approval: ctx.approval,
    actor: ctx.actor,
    requestorManagers: ctx.requestorManagers,
    delegationEnabled: ctx.delegationEnabled,
    ctx: ctx.delegationCtx,
  });
}



export async function runApproveSegment(

  tx: Tx,

  ctx: LoadedActionContext,

  body: PerformFormActionRequestDto,

): Promise<{

  formStatus: string;

  levelStatus: string;

  levelCompleted: boolean;

  message: string;

  subsetId?: string | null;
  needsEsignInitiate?: boolean;
  esignLevelKey?: string | null;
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

    return completeApprovedLevel(tx, {

      formId: ctx.form.id,

      approval,

      actorId: actor.profileId,

      comments,

      witnessName: body.witnessName,

      witnessEmail: body.witnessEmail,

      actionStamp,

    });

  }



  if (shouldAdminBypassGroupQuorum(ctx)) {

    return completeApprovedLevel(tx, {

      formId: ctx.form.id,

      approval,

      actorId: actor.profileId,

      comments,

      witnessName: body.witnessName,

      witnessEmail: body.witnessEmail,

      actionStamp,

    });

  }



  const esignPending = !!approval.esignEnabled;

  const eligibleCount = await resolveEligibleCount(tx, ctx);

  const slotOwnerId = actionStamp.userId;



  const vote = await recordSubsetApproveVote(tx, {

    submissionId: ctx.form.id,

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

    esignPending,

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



  if (esignPending) {

    return {

      formStatus: ctx.form.status,

      levelStatus: SUBMISSION_APPROVAL_STATUS.PENDING,

      levelCompleted: false,

      subsetId: vote.subsetId,
      needsEsignInitiate: true,
      esignLevelKey: vote.subsetId,
      message: `E-sign required (${vote.approvedVotes}/${vote.required} signed); level still pending`,

    };

  }



  if (!vote.levelComplete) {

    return {

      formStatus: ctx.form.status,

      levelStatus: SUBMISSION_APPROVAL_STATUS.PENDING,

      levelCompleted: false,

      subsetId: vote.subsetId,

      message: `Approval recorded (${vote.approvedVotes}/${vote.required}); level still pending`,

    };

  }



  return completeApprovedLevel(tx, {

    formId: ctx.form.id,

    approval,

    actorId: actor.profileId,

    comments,

    witnessName: body.witnessName,

    witnessEmail: body.witnessEmail,

    actionStamp,

  });

}


