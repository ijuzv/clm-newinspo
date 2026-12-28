import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@clm/client-database';
import {
  GROUP_APPROVAL_RESOLUTION,
  REFERBACK_REINITIATE_FLOW,
  SUBMISSION_APPROVAL_STATUS,
  computeSlaExceedsAt,
} from '@clm/workflow';
import {
  approvalEsignClearData,
  FORM_ESIGN_CLEAR_ON_RESTART,
} from '../../form-submissions/refer-back-resubmit/esign-clear-fields.js';

type Tx = Prisma.TransactionClient;

export type ReferbackResubmitMode =
  (typeof REFERBACK_REINITIATE_FLOW)[keyof typeof REFERBACK_REINITIATE_FLOW];

export type ApplyReferbackResubmitResult = {
  mode: ReferbackResubmitMode;
  workflowLevelId: string;
  userId: string | null;
  isGroupLevel: boolean;
};

type ReferbackScope =
  | { kind: 'form'; submissionId: string }
  | { kind: 'rfp'; rfpSubmissionId: string };

type ReferbackBehavior = {
  /** Delete submissionApprovalsSubset rows on restart (contracts only). */
  clearSubsetOnRestart: boolean;
  /** Clear formSubmission signed/envelope fields on restart (contracts only). */
  clearFormEsignOnRestart: boolean;
  /** Re-open matching subset row on resume for group levels (contracts only). */
  syncSubsetOnResume: boolean;
  /** Return workflow slot metadata for post-resubmit e-sign sync (contracts only). */
  returnEsignMeta: boolean;
};

const FORM_BEHAVIOR: ReferbackBehavior = {
  clearSubsetOnRestart: true,
  clearFormEsignOnRestart: true,
  syncSubsetOnResume: true,
  returnEsignMeta: true,
};

const RFP_BEHAVIOR: ReferbackBehavior = {
  clearSubsetOnRestart: false,
  clearFormEsignOnRestart: false,
  syncSubsetOnResume: false,
  returnEsignMeta: false,
};

/**
 * In-place refer-back resubmit (frozen): no workflow re-instantiation.
 * Uses referbackReinitiateFlow snapshotted on the refer-back level row.
 */
export async function applyReferbackResubmit(
  tx: Tx,
  input: { submissionId: string; actorId: string },
): Promise<ApplyReferbackResubmitResult> {
  const result = await applyReferbackResubmitCore(
    tx,
    { kind: 'form', submissionId: input.submissionId },
    input.actorId,
    FORM_BEHAVIOR,
  );
  return result as ApplyReferbackResubmitResult;
}

/** Same resume/restart rules as contracts, keyed by rfpSubmissionId. */
export async function applyRfpReferbackResubmit(
  tx: Tx,
  input: { rfpSubmissionId: string; actorId: string },
): Promise<void> {
  await applyReferbackResubmitCore(
    tx,
    { kind: 'rfp', rfpSubmissionId: input.rfpSubmissionId },
    input.actorId,
    RFP_BEHAVIOR,
  );
}

async function applyReferbackResubmitCore(
  tx: Tx,
  scope: ReferbackScope,
  actorId: string,
  behavior: ReferbackBehavior,
): Promise<ApplyReferbackResubmitResult | void> {
  const referBackRow = await findReferBackApproval(tx, scope);
  const mode = resolveReinitiateFlow(referBackRow.referbackReinitiateFlow);
  const esignMeta = referbackEsignMeta(referBackRow);
  const now = new Date();

  const allApprovals = await loadSortedApprovals(tx, scope);
  if (!allApprovals.length) {
    throw new BadRequestException(
      scope.kind === 'form'
        ? 'No workflow approvals found for this form'
        : 'No workflow approvals found for this RFP',
    );
  }

  if (mode === REFERBACK_REINITIATE_FLOW.RESTART) {
    if (behavior.clearSubsetOnRestart && scope.kind === 'form') {
      await tx.submissionApprovalsSubset.deleteMany({
        where: { submissionId: scope.submissionId },
      });
    }

    for (let i = 0; i < allApprovals.length; i += 1) {
      const row = allApprovals[i]!;
      const isFirst = i === 0;
      const slaExceedsAt = isFirst
        ? computeSlaExceedsAt(
            {
              slaEnabled: row.slaEnabled,
              slaDuration: row.slaDuration,
              slaUnit: row.slaUnit,
            },
            now,
          )
        : null;

      await tx.submissionApprovals.update({
        where: { id: row.id },
        data: {
          approvalStatus: isFirst
            ? SUBMISSION_APPROVAL_STATUS.PENDING
            : SUBMISSION_APPROVAL_STATUS.UPCOMING,
          userId: null,
          delegateUserId: null,
          actionAt: null,
          comments: null,
          isAutoApproved: false,
          slaExceedsAt,
          ...approvalEsignClearData(),
          updatedBy: actorId,
          updatedAt: now,
        },
      });
    }

    if (behavior.clearFormEsignOnRestart && scope.kind === 'form') {
      await tx.formSubmission.update({
        where: { id: scope.submissionId },
        data: FORM_ESIGN_CLEAR_ON_RESTART,
      });
    }

    if (behavior.returnEsignMeta) {
      return { mode, ...esignMeta };
    }
    return;
  }

  // --- resume ---
  const slotOwnerId = referBackRow.userId;
  const isGroupLevel = esignMeta.isGroupLevel;

  await tx.submissionApprovals.update({
    where: { id: referBackRow.id },
    data: {
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      userId: null,
      delegateUserId: null,
      actionAt: null,
      comments: null,
      slaExceedsAt: computeSlaExceedsAt(
        {
          slaEnabled: referBackRow.slaEnabled,
          slaDuration: referBackRow.slaDuration,
          slaUnit: referBackRow.slaUnit,
        },
        now,
      ),
      ...approvalEsignClearData(),
      updatedBy: actorId,
      updatedAt: now,
    },
  });

  if (
    behavior.syncSubsetOnResume &&
    scope.kind === 'form' &&
    isGroupLevel &&
    slotOwnerId
  ) {
    const subsetRow = await tx.submissionApprovalsSubset.findFirst({
      where: {
        submissionId: scope.submissionId,
        workflowLevelId: referBackRow.workflowLevelId,
        userId: slotOwnerId,
        isActive: true,
      },
    });
    if (subsetRow) {
      await tx.submissionApprovalsSubset.update({
        where: { id: subsetRow.id },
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
    }
  }

  if (behavior.returnEsignMeta) {
    return { mode, ...esignMeta };
  }
}

function referbackEsignMeta(row: {
  workflowLevelId: string;
  userId: string | null;
  groupApprovalResolution: string | null;
}): Pick<
  ApplyReferbackResubmitResult,
  'workflowLevelId' | 'userId' | 'isGroupLevel'
> {
  return {
    workflowLevelId: row.workflowLevelId,
    userId: row.userId,
    isGroupLevel: isGroupResolution(row.groupApprovalResolution),
  };
}

async function findReferBackApproval(tx: Tx, scope: ReferbackScope) {
  const rows = await tx.submissionApprovals.findMany({
    where: {
      isActive: true,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.REFER_BACK,
      ...(scope.kind === 'form'
        ? { submissionId: scope.submissionId }
        : {
            rfpSubmissionId: scope.rfpSubmissionId,
            isProposalEvaluation: false,
          }),
    },
  });
  if (!rows.length) {
    throw new BadRequestException(
      'No refer-back workflow level found to resubmit',
    );
  }
  rows.sort((a, b) => b.levelOrder - a.levelOrder);
  return rows[0]!;
}

async function loadSortedApprovals(tx: Tx, scope: ReferbackScope) {
  const rows = await tx.submissionApprovals.findMany({
    where: {
      isActive: true,
      ...(scope.kind === 'form'
        ? { submissionId: scope.submissionId }
        : {
            rfpSubmissionId: scope.rfpSubmissionId,
            isProposalEvaluation: false,
          }),
    },
  });
  rows.sort((a, b) => a.levelOrder - b.levelOrder);
  return rows;
}

export function resolveReinitiateFlow(
  value: string | null,
): ReferbackResubmitMode {
  if (value === REFERBACK_REINITIATE_FLOW.RESTART) {
    return REFERBACK_REINITIATE_FLOW.RESTART;
  }
  return REFERBACK_REINITIATE_FLOW.RESUME;
}

export function isGroupResolution(value: string | null): boolean {
  return (
    value === GROUP_APPROVAL_RESOLUTION.EVERYONE ||
    value === GROUP_APPROVAL_RESOLUTION.MAJORITY
  );
}
