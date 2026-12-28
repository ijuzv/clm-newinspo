import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  FORM_SUBMISSION_STATUS,
  GROUP_APPROVAL_RESOLUTION,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import {
  isApprovalInActorBucket,
  type ActorBucket,
  type ApprovalRowForAccess,
} from '../../../form-detail/tab-access/tab-access.js';
import type { RequestorManagerIds } from '@clm/workflow';
import type { Prisma } from '@clm/client-database';
import { FORM_ACTIONS, type FormActionType } from '../../constants/actions.js';
import type { PerformFormActionRequestDto } from '../../dto/perform-form-action.dto.js';
import type {
  DelegationAccessResult,
  DelegationContext,
} from '../../../delegation/delegation.types.js';
import type { AdminDelegatorBucket } from '../../../delegation/delegation.access.js';
import { resolveActorSlots } from '../../../delegation/delegation.resolver.js';
import {
  hasActorSubsetVote,
  hasPeerSubsetEsignInProgress,
  hasSlotSubsetVote,
  isGroupQuorumMode,
} from '../segments/group-resolution.js';

export type PendingApprovalSnapshot = ApprovalRowForAccess & {
  submissionId: string;
  /** Set for RFP publish actions — subset votes keyed by rfpSubmissionId. */
  rfpSubmissionId?: string | null;
  workflowLevelId: string;
  comments: string | null;
  approveCommentsRequired: boolean;
  approveQuestionairePopup: boolean;
  approveQuestionnaireFormTemplateId: string | null;
  rejectCommentsRequired: boolean;
  rejectQuestionnairePopup: boolean;
  rejectQuestionnaireFormTemplateId: string | null;
  referbackCommentsRequired: boolean;
  groupApprovalResolution: string | null;
  isFinalApprover: boolean;
  esignEnabled: boolean;
  witnessEsignEnabled: boolean;
  witnessName: string | null;
  witnessEmail: string | null;
  levelOrder: number | null;
  isReportingManager?: boolean;
};

export type ActionActorBucket = ActorBucket & {
  hasDelegateUserRole: boolean;
  adminDelegatorBuckets?: AdminDelegatorBucket[];
};

export type LoadedActionContext = {
  form: {
    id: string;
    status: string;
    isActive: boolean;
    createdBy: string | null;
    departmentId: string | null;
  };
  approval: PendingApprovalSnapshot;
  actor: ActionActorBucket;
  requestorManagers: RequestorManagerIds | null;
  delegationEnabled: boolean;
  delegationCtx: DelegationContext | null;
  delegationAccess: DelegationAccessResult;
};

export function assertCommonActionAccess(ctx: LoadedActionContext): void {
  const { form, approval, actor, delegationEnabled, delegationAccess } = ctx;

  if (!form.isActive) {
    throw new NotFoundException('Form submission not found');
  }
  if (form.status !== FORM_SUBMISSION_STATUS.PENDING) {
    throw new ConflictException(
      `Form must be pending to act (current status: ${form.status})`,
    );
  }
  if (approval.approvalStatus !== SUBMISSION_APPROVAL_STATUS.PENDING) {
    throw new ConflictException(
      `Workflow level is not pending (status: ${approval.approvalStatus})`,
    );
  }

  if (actor.isAdmin) return;

  if (delegationEnabled && ctx.delegationCtx) {
    if (!delegationAccess.canAct) {
      const msg =
        delegationAccess.isDelegateActing && !actor.hasDelegateUserRole
          ? 'Invalid permission'
          : 'You do not have access to act on this workflow level';
      throw new ForbiddenException(msg);
    }
    return;
  }

  if (!isApprovalInActorBucket(approval, actor, ctx.requestorManagers)) {
    throw new ForbiddenException(
      'You do not have access to act on this workflow level',
    );
  }
}

export async function assertSlotAvailable(
  tx: Prisma.TransactionClient,
  ctx: LoadedActionContext,
): Promise<void> {
  const { delegationAccess, approval } = ctx;
  if (!delegationAccess.slotOwnerId) return;

  if (isGroupQuorumMode(approval.groupApprovalResolution)) {
    const taken = await hasSlotSubsetVote(tx, {
      submissionId: approval.rfpSubmissionId ? null : ctx.form.id,
      rfpSubmissionId: approval.rfpSubmissionId,
      workflowLevelId: approval.workflowLevelId,
      slotOwnerId: delegationAccess.slotOwnerId,
    });
    if (taken) {
      throw new ConflictException(
        'This approval slot has already been filled',
      );
    }
    return;
  }

  if (approval.userId) {
    throw new ConflictException('This workflow level has already been acted on');
  }
}

export async function assertNoPriorSubsetVote(
  tx: Prisma.TransactionClient,
  ctx: LoadedActionContext,
): Promise<void> {
  if (ctx.actor.isAdmin && !ctx.delegationAccess.inBucket) return;
  if (!isGroupQuorumMode(ctx.approval.groupApprovalResolution)) return;

  if (ctx.delegationCtx) {
    const slots = resolveActorSlots(ctx.delegationCtx, ctx.actor);
    const unacted = slots.filter(
      (id) => !ctx.delegationCtx!.actedSlotOwnerIds.has(id),
    );
    if (!unacted.length) {
      throw new ConflictException(
        'You have already acted on this workflow level',
      );
    }
    return;
  }

  const already = await hasActorSubsetVote(tx, {
    submissionId: ctx.approval.rfpSubmissionId ? null : ctx.form.id,
    rfpSubmissionId: ctx.approval.rfpSubmissionId,
    workflowLevelId: ctx.approval.workflowLevelId,
    userId: ctx.actor.profileId,
  });
  if (already) {
    throw new ConflictException(
      'You have already acted on this workflow level',
    );
  }
}

export async function assertNoPeerSubsetEsignInProgress(
  tx: Prisma.TransactionClient,
  ctx: LoadedActionContext,
): Promise<void> {
  if (ctx.actor.isAdmin && !ctx.delegationAccess.inBucket) return;
  if (!isGroupQuorumMode(ctx.approval.groupApprovalResolution)) return;
  if (!ctx.approval.esignEnabled) return;

  const actorSlotOwnerIds = ctx.delegationCtx
    ? resolveActorSlots(ctx.delegationCtx, ctx.actor)
    : [ctx.actor.profileId];

  const peerSigning = await hasPeerSubsetEsignInProgress(tx, {
    submissionId: ctx.approval.rfpSubmissionId ? null : ctx.form.id,
    rfpSubmissionId: ctx.approval.rfpSubmissionId,
    workflowLevelId: ctx.approval.workflowLevelId,
    actorSlotOwnerIds,
  });
  if (peerSigning) {
    throw new ConflictException(
      'Another approver is completing e-sign for this level; try again shortly',
    );
  }
}

export function assertActionRequirements(
  action: FormActionType,
  approval: PendingApprovalSnapshot,
  body: PerformFormActionRequestDto,
): void {
  const comments = body.comments?.trim() ?? '';
  const hasQuestionnaire = (body.questionnaire?.length ?? 0) > 0;

  if (action === FORM_ACTIONS.APPROVE) {
    if (approval.approveCommentsRequired && !comments) {
      throw new BadRequestException('Comments are required to approve');
    }
    if (approval.approveQuestionairePopup && !hasQuestionnaire) {
      throw new BadRequestException(
        'Questionnaire answers are required to approve',
      );
    }
    if (approval.witnessEsignEnabled) {
      if (!body.witnessName?.trim() || !body.witnessEmail?.trim()) {
        throw new BadRequestException(
          'witnessName and witnessEmail are required when witness e-sign is enabled',
        );
      }
    }
    return;
  }

  if (action === FORM_ACTIONS.REJECT) {
    if (approval.rejectCommentsRequired && !comments) {
      throw new BadRequestException('Comments are required to reject');
    }
    if (approval.rejectQuestionnairePopup && !hasQuestionnaire) {
      throw new BadRequestException(
        'Questionnaire answers are required to reject',
      );
    }
    return;
  }

  if (action === FORM_ACTIONS.REFER_BACK) {
    if (approval.referbackCommentsRequired && !comments) {
      throw new BadRequestException('Comments are required to refer back');
    }
  }
}

export function normalizeGroupResolution(
  value: string | null,
): (typeof GROUP_APPROVAL_RESOLUTION)[keyof typeof GROUP_APPROVAL_RESOLUTION] {
  if (
    value === GROUP_APPROVAL_RESOLUTION.EVERYONE ||
    value === GROUP_APPROVAL_RESOLUTION.MAJORITY
  ) {
    return value;
  }
  return GROUP_APPROVAL_RESOLUTION.ANYONE;
}
