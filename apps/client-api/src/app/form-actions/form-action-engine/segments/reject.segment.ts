import type { Prisma } from '@clm/client-database';

import {

  FORM_SUBMISSION_STATUS,

  SUBMISSION_APPROVAL_STATUS,

} from '@clm/workflow';

import type { PerformFormActionRequestDto } from '../../dto/perform-form-action.dto.js';

import { buildActionStamp } from '../../../delegation/delegation.stamp.js';

import { saveApprovalQuestionnaires } from './questionnaire.writer.js';

import type { LoadedActionContext } from '../validators/common.validation.js';



type Tx = Prisma.TransactionClient;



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

 * Reject: current level → reject, form → rejected.

 * Any eligible owner or direct delegate may reject (no quorum).

 */

export async function runRejectSegment(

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

      approvalStatus: SUBMISSION_APPROVAL_STATUS.REJECT,

      userId: stamp.userId,

      delegateUserId: stamp.delegateUserId,

      actionAt: now,

      comments,

      updatedBy: ctx.actor.profileId,

      updatedAt: now,

    },

  });



  await tx.formSubmission.update({

    where: { id: ctx.form.id },

    data: {

      status: FORM_SUBMISSION_STATUS.REJECTED,

      updatedBy: ctx.actor.profileId,

      updatedAt: now,

    },

  });



  return {

    formStatus: FORM_SUBMISSION_STATUS.REJECTED,

    levelStatus: SUBMISSION_APPROVAL_STATUS.REJECT,

    levelCompleted: true,

    message: 'Form rejected',

  };

}


