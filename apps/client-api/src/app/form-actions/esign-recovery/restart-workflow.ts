import {
  FORM_SUBMISSION_STATUS,
  GROUP_APPROVAL_RESOLUTION,
  SUBMISSION_APPROVAL_STATUS,
  computeSlaExceedsAt,
} from '@clm/workflow';
import type { Prisma } from '@clm/client-database';
import {
  approvalEsignClearData,
  FORM_ESIGN_CLEAR_ON_RESTART,
} from '../../form-submissions/refer-back-resubmit/esign-clear-fields.js';
import {
  completeApprovedLevel,
  openNextUpcomingLevel,
} from '../form-action-engine/segments/advance.level.js';
import {
  countApprovedSubsetVotes,
  countEligibleApprovers,
  isGroupQuorumMode,
  majorityThreshold,
} from '../form-action-engine/segments/group-resolution.js';
import type { PendingApprovalSnapshot } from '../form-action-engine/validators/common.validation.js';
import type { EsignStuckRow } from './stuck-esign.js';
import { invalidateDocusealLevelKeys } from './invalidate-docuseal-level.js';

type Tx = Prisma.TransactionClient;

export async function restartStuckEsignSlot(
  tx: Tx,
  input: { formId: string; stuckRow: EsignStuckRow; actorId: string },
): Promise<{ message: string; formStatus: string }> {
  const now = new Date();
  const { formId, stuckRow, actorId } = input;

  if (stuckRow.kind === 'parent') {
    return restartAnyoneParentSlot(tx, { formId, stuckRow, actorId, now });
  }
  return restartGroupSubsetSlot(tx, { formId, stuckRow, actorId, now });
}

async function restartAnyoneParentSlot(
  tx: Tx,
  input: {
    formId: string;
    stuckRow: EsignStuckRow;
    actorId: string;
    now: Date;
  },
): Promise<{ message: string; formStatus: string }> {
  const { formId, stuckRow, actorId, now } = input;

  const parent = await tx.submissionApprovals.findFirstOrThrow({
    where: {
      id: stuckRow.id,
      submissionId: formId,
      isActive: true,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
    },
  });

  const slaExceedsAt = computeSlaExceedsAt(
    {
      slaEnabled: parent.slaEnabled,
      slaDuration: parent.slaDuration,
      slaUnit: parent.slaUnit,
    },
    now,
  );

  await tx.submissionQuestionnaires.deleteMany({
    where: { submissionApprovalId: parent.id },
  });

  await tx.submissionApprovals.update({
    where: { id: parent.id },
    data: {
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      userId: null,
      delegateUserId: null,
      actionAt: null,
      comments: null,
      slaExceedsAt,
      ...approvalEsignClearData(),
      updatedBy: actorId,
      updatedAt: now,
    },
  });

  const form = await tx.formSubmission.findUniqueOrThrow({
    where: { id: formId },
    select: { status: true, envelopeId: true },
  });

  if (form.status === FORM_SUBMISSION_STATUS.ESIGN_INITIATED) {
    await tx.formSubmission.update({
      where: { id: formId },
      data: {
        status: FORM_SUBMISSION_STATUS.PENDING,
        ...FORM_ESIGN_CLEAR_ON_RESTART,
        updatedBy: actorId,
        updatedAt: now,
      },
    });
  }

  await invalidateDocusealLevelKeys(tx, {
    workflowRunId: formId,
    levelKeys: [parent.workflowLevelId],
  });

  return {
    message: 'Workflow restarted for this approval level',
    formStatus: FORM_SUBMISSION_STATUS.PENDING,
  };
}

async function restartGroupSubsetSlot(
  tx: Tx,
  input: {
    formId: string;
    stuckRow: EsignStuckRow;
    actorId: string;
    now: Date;
  },
): Promise<{ message: string; formStatus: string }> {
  const { formId, stuckRow, actorId, now } = input;

  const subset = await tx.submissionApprovalsSubset.findFirstOrThrow({
    where: {
      id: stuckRow.id,
      submissionId: formId,
      isActive: true,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
    },
  });

  const parent = await tx.submissionApprovals.findFirstOrThrow({
    where: {
      submissionId: formId,
      workflowLevelId: subset.workflowLevelId,
      isActive: true,
    },
  });

  const initiatorId =
    subset.delegateUserId ?? subset.updatedBy ?? subset.userId;

  await tx.submissionSubsetQuestionnaires.deleteMany({
    where: { submissionApprovalSubsetId: subset.id },
  });

  if (initiatorId) {
    await tx.submissionQuestionnaires.deleteMany({
      where: {
        submissionApprovalId: parent.id,
        createdBy: initiatorId,
      },
    });
  }

  await tx.submissionApprovalsSubset.update({
    where: { id: subset.id },
    data: {
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      actionAt: null,
      comments: null,
      delegateUserId: null,
      ...approvalEsignClearData(),
      updatedBy: actorId,
      updatedAt: now,
    },
  });

  await invalidateDocusealLevelKeys(tx, {
    workflowRunId: formId,
    levelKeys: [subset.id, subset.workflowLevelId],
  });

  const advanced = await tryAdvanceGroupLevelAfterQuorum(tx, {
    formId,
    parent,
    actorId,
    now,
  });

  if (advanced) {
    const form = await tx.formSubmission.findUniqueOrThrow({
      where: { id: formId },
      select: { status: true },
    });
    return {
      message: 'Workflow restarted; approval level completed after quorum check',
      formStatus: form.status,
    };
  }

  const form = await tx.formSubmission.findUniqueOrThrow({
    where: { id: formId },
    select: { status: true },
  });

  return {
    message: 'Workflow restarted for this e-sign slot',
    formStatus: form.status,
  };
}

async function tryAdvanceGroupLevelAfterQuorum(
  tx: Tx,
  input: {
    formId: string;
    parent: {
      id: string;
      submissionId: string | null;
      workflowLevelId: string;
      roleId: string | null;
      departmentId: string | null;
      groupApprovalResolution: string | null;
      approvalStatus: string;
      isFinalApprover: boolean;
      userId: string | null;
      delegateUserId: string | null;
      comments: string | null;
      approveCommentsRequired: boolean;
      approveQuestionairePopup: boolean;
      approveQuestionnaireFormTemplateId: string | null;
      rejectCommentsRequired: boolean;
      rejectQuestionnairePopup: boolean;
      rejectQuestionnaireFormTemplateId: string | null;
      referbackCommentsRequired: boolean;
      esignEnabled: boolean;
      witnessEsignEnabled: boolean;
      witnessName: string | null;
      witnessEmail: string | null;
      levelOrder: number;
      isReportingManager: boolean;
      esignInitiatedAt: Date | null;
      esignCompletedAt: Date | null;
      updatedBy: string | null;
    };
    actorId: string;
    now: Date;
  },
): Promise<boolean> {
  const { formId, parent, actorId, now } = input;
  if (!parent.submissionId) return false;
  if (parent.approvalStatus === SUBMISSION_APPROVAL_STATUS.APPROVED) {
    return false;
  }
  if (!isGroupQuorumMode(parent.groupApprovalResolution)) {
    return false;
  }

  const eligible = await countEligibleApprovers(tx, {
    roleId: parent.roleId,
    departmentId: parent.departmentId,
  });

  let required = 1;
  if (parent.groupApprovalResolution === GROUP_APPROVAL_RESOLUTION.EVERYONE) {
    required = eligible;
  } else if (parent.groupApprovalResolution === GROUP_APPROVAL_RESOLUTION.MAJORITY) {
    required = majorityThreshold(eligible);
  }

  const approvedVotes = await countApprovedSubsetVotes(tx, {
    submissionId: formId,
    workflowLevelId: parent.workflowLevelId,
  });

  const quorumMet = approvedVotes >= required;
  const noEligibleUsers = eligible <= 0;

  if (!quorumMet && !noEligibleUsers) {
    return false;
  }

  const approval: PendingApprovalSnapshot = {
    id: parent.id,
    submissionId: parent.submissionId ?? formId,
    workflowLevelId: parent.workflowLevelId,
    roleId: parent.roleId,
    userId: parent.userId,
    delegateUserId: parent.delegateUserId,
    departmentId: parent.departmentId,
    approvalStatus: parent.approvalStatus,
    isReportingManager: parent.isReportingManager,
    esignEnabled: parent.esignEnabled,
    esignInitiatedAt: parent.esignInitiatedAt,
    esignCompletedAt: parent.esignCompletedAt,
    comments: parent.comments,
    approveCommentsRequired: parent.approveCommentsRequired,
    approveQuestionairePopup: parent.approveQuestionairePopup,
    approveQuestionnaireFormTemplateId: parent.approveQuestionnaireFormTemplateId,
    rejectCommentsRequired: parent.rejectCommentsRequired,
    rejectQuestionnairePopup: parent.rejectQuestionnairePopup,
    rejectQuestionnaireFormTemplateId: parent.rejectQuestionnaireFormTemplateId,
    referbackCommentsRequired: parent.referbackCommentsRequired,
    groupApprovalResolution: parent.groupApprovalResolution,
    isFinalApprover: parent.isFinalApprover,
    witnessEsignEnabled: parent.witnessEsignEnabled,
    witnessName: parent.witnessName,
    witnessEmail: parent.witnessEmail,
    levelOrder: parent.levelOrder,
  };

  await completeApprovedLevel(tx, {
    formId,
    approval,
    actorId,
    comments: parent.comments,
    witnessName: parent.witnessName,
    witnessEmail: parent.witnessEmail,
    signaturesAlreadyDone: parent.esignEnabled,
  });

  if (!parent.isFinalApprover) {
    await openNextUpcomingLevel(tx, formId, actorId, now);
  }

  return true;
}
