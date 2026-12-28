import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@clm/client-database';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { COMPLETE_STEP_COMMENT } from '../../../common/constants.js';
import type {
  ActionActorBucket,
  PendingApprovalSnapshot,
} from '../../../form-actions/form-action-engine/validators/common.validation.js';
import { RFP_STATUS } from '../../rfp-status.js';
import { completeApprovedRfpLevel } from './rfp-advance.level.js';

type Tx = Prisma.TransactionClient;

const LIVE_LEVEL_STATUSES = [
  SUBMISSION_APPROVAL_STATUS.PENDING,
  SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
] as const;

export function assertRfpCompleteStepAccess(input: {
  canCompleteStep: boolean;
  formActive: boolean;
  rfpStatus: string;
}): void {
  if (!input.formActive) {
    throw new NotFoundException('RFP submission not found');
  }
  if (!input.canCompleteStep) {
    throw new ForbiddenException(
      'Only admin or delegate for admin can complete a workflow step',
    );
  }
  if (input.rfpStatus !== RFP_STATUS.PENDING_APPROVAL) {
    throw new ConflictException(
      `RFP must be pending approval to complete step (current status: ${input.rfpStatus})`,
    );
  }
}

export async function runRfpCompleteStepSegment(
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
  assertRfpCompleteStepAccess({
    canCompleteStep: input.canCompleteStep,
    formActive: form.isActive,
    rfpStatus: form.status,
  });

  const liveLevels = await tx.submissionApprovals.findMany({
    where: {
      rfpSubmissionId: form.id,
      isProposalEvaluation: false,
      isActive: true,
      approvalStatus: { in: [...LIVE_LEVEL_STATUSES] },
    },
  });
  liveLevels.sort((a, b) => a.levelOrder - b.levelOrder);
  const approvalRow = liveLevels[0];
  if (!approvalRow) {
    throw new ConflictException(
      'No pending or esign-initiated workflow level found for this RFP',
    );
  }

  await tx.$queryRaw`
    SELECT id FROM workflow."submissionApprovals"
    WHERE id = ${approvalRow.id}::uuid
    FOR UPDATE
  `;

  const comments = input.comments?.trim() || COMPLETE_STEP_COMMENT;
  const now = new Date();
  await tx.submissionApprovals.update({
    where: { id: approvalRow.id },
    data: {
      isCompleteStep: true,
      updatedBy: actor.profileId,
      updatedAt: now,
    },
  });

  await tx.submissionApprovalsSubset.updateMany({
    where: {
      rfpSubmissionId: form.id,
      workflowLevelId: approvalRow.workflowLevelId,
      isActive: true,
      approvalStatus: {
        in: [
          SUBMISSION_APPROVAL_STATUS.PENDING,
          SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
        ],
      },
    },
    data: {
      isCompleteStep: true,
      isActive: false,
      updatedBy: actor.profileId,
      updatedAt: now,
    },
  });

  const approval = toApprovalSnapshot(approvalRow, form.id);
  const result = await completeApprovedRfpLevel(tx, {
    rfpSubmissionId: form.id,
    approval,
    actorId: actor.profileId,
    comments,
    signaturesAlreadyDone: true,
    actionStamp: { userId: actor.profileId, delegateUserId: null },
  });

  return {
    formStatus: result.formStatus,
    levelStatus: result.levelStatus,
    levelCompleted: result.levelCompleted,
    message: result.message,
    currentApprovalId: approval.id,
    subsetId: null,
  };
}

function toApprovalSnapshot(
  row: {
    id: string;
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
  },
  rfpSubmissionId: string,
): PendingApprovalSnapshot {
  return {
    id: row.id,
    submissionId: rfpSubmissionId,
    rfpSubmissionId,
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
