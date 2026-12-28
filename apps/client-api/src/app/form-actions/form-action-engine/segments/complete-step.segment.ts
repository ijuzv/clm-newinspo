import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@clm/client-database';
import {
  FORM_SUBMISSION_STATUS,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import { COMPLETE_STEP_COMMENT } from '../../../common/constants.js';
import { invalidateDocusealLevelKeys } from '../../esign-recovery/invalidate-docuseal-level.js';
import type {
  ActionActorBucket,
  PendingApprovalSnapshot,
} from '../validators/common.validation.js';
import { completeApprovedLevel } from './advance.level.js';

type Tx = Prisma.TransactionClient;

const LIVE_FORM_STATUSES = new Set<string>([
  FORM_SUBMISSION_STATUS.PENDING,
  FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
]);

const LIVE_LEVEL_STATUSES = [
  SUBMISSION_APPROVAL_STATUS.PENDING,
  SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
] as const;

export function resolveCompleteStepComment(
  comments?: string | null,
): string {
  const trimmed = comments?.trim();
  return trimmed || COMPLETE_STEP_COMMENT;
}

export function assertCompleteStepAccess(input: {
  canCompleteStep: boolean;
  formActive: boolean;
  formStatus: string;
}): void {
  if (!input.formActive) {
    throw new NotFoundException('Form submission not found');
  }
  if (!input.canCompleteStep) {
    throw new ForbiddenException(
      'Only admin or delegate for admin can complete a workflow step',
    );
  }
  if (!LIVE_FORM_STATUSES.has(input.formStatus)) {
    throw new ConflictException(
      `Form must be pending or esign-initiated to complete step (current status: ${input.formStatus})`,
    );
  }
}

/**
 * Admin-only: mark the current live level approved and advance.
 * Bypasses quorum, e-sign, witness, comments, questionnaire, prior-vote, peer lock.
 */
export async function runCompleteStepSegment(
  tx: Tx,
  input: {
    form: {
      id: string;
      status: string;
      isActive: boolean;
      createdBy: string | null;
      departmentId: string | null;
    };
    actor: ActionActorBucket;
    comments?: string | null;
    canCompleteStep: boolean;
  },
): Promise<{
  formStatus: string;
  levelStatus: string;
  levelCompleted: boolean;
  message: string;
  currentApprovalId: string;
  subsetId: null;
}> {
  const { form, actor } = input;
  assertCompleteStepAccess({
    canCompleteStep: input.canCompleteStep,
    formActive: form.isActive,
    formStatus: form.status,
  });

  const liveLevels = await tx.submissionApprovals.findMany({
    where: {
      submissionId: form.id,
      isActive: true,
      approvalStatus: { in: [...LIVE_LEVEL_STATUSES] },
    },
  });
  liveLevels.sort((a, b) => a.levelOrder - b.levelOrder);
  const approvalRow = liveLevels[0];
  if (!approvalRow) {
    throw new ConflictException(
      'No pending or esign-initiated workflow level found for this form',
    );
  }

  await tx.$queryRaw`
    SELECT id FROM workflow."submissionApprovals"
    WHERE id = ${approvalRow.id}::uuid
    FOR UPDATE
  `;

  const comments = resolveCompleteStepComment(input.comments);
  const now = new Date();
  await tx.submissionApprovals.update({
    where: { id: approvalRow.id },
    data: {
      isCompleteStep: true,
      updatedBy: actor.profileId,
      updatedAt: now,
    },
  });
  await deactivateInflightSubsets(tx, {
    submissionId: form.id,
    workflowLevelId: approvalRow.workflowLevelId,
    actorId: actor.profileId,
  });

  const approval = toApprovalSnapshot({
    ...approvalRow,
    submissionId: approvalRow.submissionId ?? form.id,
  });
  const result = await completeApprovedLevel(tx, {
    formId: form.id,
    approval,
    actorId: actor.profileId,
    comments,
    signaturesAlreadyDone: true,
    actionStamp: { userId: actor.profileId, delegateUserId: null },
  });

  let formStatus = result.formStatus;
  if (!approval.isFinalApprover) {
    const reset = await tx.formSubmission.updateMany({
      where: {
        id: form.id,
        status: FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
      },
      data: {
        status: FORM_SUBMISSION_STATUS.PENDING,
        updatedBy: actor.profileId,
        updatedAt: new Date(),
      },
    });
    if (reset.count > 0) {
      formStatus = FORM_SUBMISSION_STATUS.PENDING;
    }
  }

  return {
    formStatus,
    levelStatus: result.levelStatus,
    levelCompleted: result.levelCompleted,
    message: result.message,
    currentApprovalId: approval.id,
    subsetId: null,
  };
}

async function deactivateInflightSubsets(
  tx: Tx,
  input: {
    submissionId: string;
    workflowLevelId: string;
    actorId: string;
  },
): Promise<void> {
  const inflight = await tx.submissionApprovalsSubset.findMany({
    where: {
      submissionId: input.submissionId,
      workflowLevelId: input.workflowLevelId,
      isActive: true,
      approvalStatus: {
        in: [
          SUBMISSION_APPROVAL_STATUS.PENDING,
          SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
        ],
      },
    },
    select: { id: true },
  });

  const now = new Date();
  if (inflight.length) {
    await tx.submissionApprovalsSubset.updateMany({
      where: { id: { in: inflight.map((r) => r.id) } },
      data: {
        isCompleteStep: true,
        isActive: false,
        updatedBy: input.actorId,
        updatedAt: now,
      },
    });
  }

  await invalidateDocusealLevelKeys(tx, {
    workflowRunId: input.submissionId,
    levelKeys: [input.workflowLevelId, ...inflight.map((r) => r.id)],
  });
}

function toApprovalSnapshot(row: {
  id: string;
  submissionId: string;
  workflowLevelId: string;
  roleId: string | null;
  userId: string | null;
  delegateUserId: string | null;
  departmentId: string | null;
  approvalStatus: string;
  isReportingManager: boolean;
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
  esignInitiatedAt: Date | null;
  esignCompletedAt: Date | null;
  witnessEsignEnabled: boolean;
  witnessName: string | null;
  witnessEmail: string | null;
  levelOrder: number;
}): PendingApprovalSnapshot {
  return {
    id: row.id,
    submissionId: row.submissionId,
    workflowLevelId: row.workflowLevelId,
    roleId: row.roleId,
    userId: row.userId,
    delegateUserId: row.delegateUserId,
    departmentId: row.departmentId,
    approvalStatus: row.approvalStatus,
    isReportingManager: row.isReportingManager,
    comments: row.comments,
    approveCommentsRequired: row.approveCommentsRequired,
    approveQuestionairePopup: row.approveQuestionairePopup,
    approveQuestionnaireFormTemplateId: row.approveQuestionnaireFormTemplateId,
    rejectCommentsRequired: row.rejectCommentsRequired,
    rejectQuestionnairePopup: row.rejectQuestionnairePopup,
    rejectQuestionnaireFormTemplateId: row.rejectQuestionnaireFormTemplateId,
    referbackCommentsRequired: row.referbackCommentsRequired,
    groupApprovalResolution: row.groupApprovalResolution,
    isFinalApprover: row.isFinalApprover,
    esignEnabled: row.esignEnabled,
    esignInitiatedAt: row.esignInitiatedAt,
    esignCompletedAt: row.esignCompletedAt,
    witnessEsignEnabled: row.witnessEsignEnabled,
    witnessName: row.witnessName,
    witnessEmail: row.witnessEmail,
    levelOrder: row.levelOrder,
  };
}
