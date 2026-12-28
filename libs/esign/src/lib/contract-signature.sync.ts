import type { Prisma, PrismaClient } from '@clm/client-database';
import {
  FORM_SUBMISSION_STATUS,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import type { SignatureBlock, SigningRole } from './esign.types.js';

type PrismaLike = PrismaClient | Prisma.TransactionClient;

export type SyncAfterBlockSignedInput = {
  contractSubmissionId: string;
  workflowApprovalLevelId: string | null;
  levelKey: string | null;
  block: SignatureBlock;
  role: SigningRole;
  envelopeId: string;
  signedDocumentUrl: string | null;
  completedAt: Date;
  /** True when the whole approval level / final block reached Completed. */
  blockCompleted: boolean;
  envelopeStatus?: string | null;
  envelopsummary?: Prisma.InputJsonValue | null;
};

function clipEnvelopeStatus(status: string | null | undefined): string | null {
  if (!status?.trim()) return null;
  return status.trim().slice(0, 20);
}

/** Resolve subset row when levelKey is a submissionApprovalsSubset.id. */
export async function findSubsetByLevelKey(
  prisma: PrismaLike,
  levelKey: string | null | undefined,
): Promise<{
  id: string;
  submissionId: string | null;
  workflowLevelId: string;
  userId: string | null;
} | null> {
  if (!levelKey) return null;
  const row = await prisma.submissionApprovalsSubset.findFirst({
    where: { id: levelKey, isActive: true },
    select: {
      id: true,
      submissionId: true,
      workflowLevelId: true,
      userId: true,
    },
  });
  return row;
}

/**
 * Update the correct submissionApprovals row without throwing when missing.
 * Prefer levelKey (= workflowLevelId); fall back to approval row id.
 * Do not call when levelKey is a subset id — use updateSubsetForLevelKey.
 */
async function updateApprovalForLevel(
  prisma: PrismaLike,
  submissionId: string,
  workflowApprovalLevelId: string | null,
  levelKey: string | null,
  data: Prisma.submissionApprovalsUncheckedUpdateManyInput,
): Promise<boolean> {
  if (levelKey) {
    const byLevel = await prisma.submissionApprovals.updateMany({
      where: { submissionId, workflowLevelId: levelKey },
      data,
    });
    if (byLevel.count > 0) return true;
  }

  if (workflowApprovalLevelId) {
    const byId = await prisma.submissionApprovals.updateMany({
      where: { id: workflowApprovalLevelId, submissionId },
      data,
    });
    if (byId.count > 0) return true;
  }

  // Last resort: id alone (legacy rows / mismatched submissionId on contractSignatures).
  if (workflowApprovalLevelId) {
    const byIdOnly = await prisma.submissionApprovals.updateMany({
      where: { id: workflowApprovalLevelId },
      data,
    });
    if (byIdOnly.count > 0) return true;
  }

  return false;
}

async function updateSubsetById(
  prisma: PrismaLike,
  subsetId: string,
  data: Prisma.submissionApprovalsSubsetUpdateInput,
): Promise<boolean> {
  const result = await prisma.submissionApprovalsSubset.updateMany({
    where: { id: subsetId, isActive: true },
    data,
  });
  return result.count > 0;
}

/** Mirror DocuSeal submission id + signed PDF URL onto contract and approval rows. */
export async function syncContractAfterBlockSigned(
  prisma: PrismaLike,
  input: SyncAfterBlockSignedInput,
): Promise<void> {
  const submissionId = input.contractSubmissionId;
  const envelopeId = input.envelopeId;
  const signedUrl = input.signedDocumentUrl;
  const now = input.completedAt;
  const envelopeStatus =
    clipEnvelopeStatus(input.envelopeStatus) ??
    (input.blockCompleted ? 'completed' : null);

  const formPatch: Prisma.FormSubmissionUpdateInput = {
    envelopeId,
    updatedAt: now,
  };

  if (input.block === 'final' && input.blockCompleted) {
    formPatch.counterpartySignStatus = 'completed';
    formPatch.counterpartySignCompletedAt = now;
    formPatch.status = FORM_SUBMISSION_STATUS.EXECUTED;
  }

  await prisma.formSubmission.update({
    where: { id: submissionId },
    data: formPatch,
  });

  if (input.block !== 'level') return;

  // Approver done, witness still pending — stamp esignCompletedAt only (no APPROVED).
  if (input.role === 'approver' && !input.blockCompleted) {
    const stamp = {
      envelopeId,
      esignCompletedAt: now,
      ...(envelopeStatus ? { envelopeStatus } : {}),
      updatedAt: now,
    };
    const subset = await findSubsetByLevelKey(prisma, input.levelKey);
    if (subset) {
      const ok = await updateSubsetById(prisma, subset.id, stamp);
      if (!ok) {
        console.error(
          `[docuseal] submissionApprovalsSubset esignCompletedAt missed subsetId=${subset.id}`,
        );
      }
      return;
    }
    const ok = await updateApprovalForLevel(
      prisma,
      submissionId,
      input.workflowApprovalLevelId,
      input.levelKey,
      stamp,
    );
    if (!ok) {
      console.error(
        `[docuseal] submissionApprovals esignCompletedAt missed submissionId=${submissionId} levelKey=${input.levelKey} approvalId=${input.workflowApprovalLevelId}`,
      );
    }
    return;
  }

  if (!input.blockCompleted) return;

  // Block complete: approve; timestamps by role (witness must not overwrite esignCompletedAt).
  const roleStamp =
    input.role === 'witness'
      ? { witnessSignCompletedAt: now }
      : { esignCompletedAt: now };

  const subset = await findSubsetByLevelKey(prisma, input.levelKey);
  if (subset) {
    // Per-voter group e-sign: stamp subset only — parent closes on quorum in callback.
    const coreOk = await updateSubsetById(prisma, subset.id, {
      envelopeId,
      ...roleStamp,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
      actionAt: now,
      ...(envelopeStatus ? { envelopeStatus } : {}),
      updatedAt: now,
    });
    if (!coreOk) {
      console.error(
        `[docuseal] submissionApprovalsSubset approve missed subsetId=${subset.id}`,
      );
    } else if (signedUrl || input.envelopsummary != null) {
      await updateSubsetById(prisma, subset.id, {
        ...(signedUrl ? { esignDocumentUrl: signedUrl } : {}),
        ...(input.envelopsummary != null
          ? { envelopsummary: input.envelopsummary }
          : {}),
        updatedAt: now,
      }).catch((err) => {
        console.error('[docuseal] subset enrich (doc/summary) failed:', err);
      });
    }
    return;
  }

  // Core status first — must not fail because PDF/summary enrichment is flaky.
  const coreOk = await updateApprovalForLevel(
    prisma,
    submissionId,
    input.workflowApprovalLevelId,
    input.levelKey,
    {
      envelopeId,
      ...roleStamp,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
      actionAt: now,
      ...(envelopeStatus ? { envelopeStatus } : {}),
      updatedAt: now,
    },
  );

  if (!coreOk) {
    console.error(
      `[docuseal] submissionApprovals approve missed submissionId=${submissionId} levelKey=${input.levelKey} approvalId=${input.workflowApprovalLevelId}`,
    );
  } else if (signedUrl || input.envelopsummary != null) {
    await updateApprovalForLevel(
      prisma,
      submissionId,
      input.workflowApprovalLevelId,
      input.levelKey,
      {
        ...(signedUrl ? { esignDocumentUrl: signedUrl } : {}),
        ...(input.envelopsummary != null
          ? { envelopsummary: input.envelopsummary }
          : {}),
        updatedAt: now,
      },
    ).catch((err) => {
      console.error('[docuseal] approval enrich (doc/summary) failed:', err);
    });
  }
}

/** Witness magic-link invited after approver completed — stamp initiate time. */
export async function syncWitnessSignInitiated(
  prisma: PrismaLike,
  input: {
    contractSubmissionId: string;
    workflowApprovalLevelId: string | null;
    levelKey: string | null;
    envelopeId?: string | null;
    initiatedAt: Date;
    envelopeStatus?: string | null;
  },
): Promise<void> {
  const envelopeStatus = clipEnvelopeStatus(input.envelopeStatus);
  const data = {
    witnessSignInitiatedAt: input.initiatedAt,
    ...(input.envelopeId
      ? { envelopeId: input.envelopeId }
      : {}),
    ...(envelopeStatus ? { envelopeStatus } : {}),
    updatedAt: input.initiatedAt,
  };

  const subset = await findSubsetByLevelKey(prisma, input.levelKey);
  if (subset) {
    const ok = await updateSubsetById(prisma, subset.id, data);
    if (!ok) {
      console.error(
        `[docuseal] syncWitnessSignInitiated subset missed subsetId=${subset.id}`,
      );
    }
    return;
  }

  const ok = await updateApprovalForLevel(
    prisma,
    input.contractSubmissionId,
    input.workflowApprovalLevelId,
    input.levelKey,
    data,
  );
  if (!ok) {
    console.error(
      `[docuseal] syncWitnessSignInitiated missed submissionId=${input.contractSubmissionId} levelKey=${input.levelKey}`,
    );
  }
}

export type SyncOnInitiateInput = {
  block: SignatureBlock;
  contractSubmissionId: string;
  workflowApprovalLevelId: string | null;
  /** When set to a subset id, stamp subset only — form stays pending. */
  levelKey?: string | null;
  envelopeId: string;
  initiatedAt: Date;
};

export async function syncContractOnEsignInitiate(
  prisma: PrismaLike,
  input: SyncOnInitiateInput,
): Promise<void> {
  const subset = await findSubsetByLevelKey(prisma, input.levelKey);
  if (subset && input.block === 'level') {
    // Group voter: keep form + parent pending so other voters can still act.
    await prisma.formSubmission.update({
      where: { id: input.contractSubmissionId },
      data: {
        envelopeId: input.envelopeId,
        updatedAt: input.initiatedAt,
      },
    });
    await updateSubsetById(prisma, subset.id, {
      envelopeId: input.envelopeId,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
      esignInitiatedAt: input.initiatedAt,
      envelopeStatus: 'pending',
      updatedAt: input.initiatedAt,
    });
    return;
  }

  // Final/counterparty: keep form status as-is (typically completed); only stamp CP fields.
  if (input.block === 'final') {
    await prisma.formSubmission.update({
      where: { id: input.contractSubmissionId },
      data: {
        envelopeId: input.envelopeId,
        counterpartySignInitiatedAt: input.initiatedAt,
        counterpartySignStatus: 'pending',
        updatedAt: input.initiatedAt,
      },
    });
    return;
  }

  await prisma.formSubmission.update({
    where: { id: input.contractSubmissionId },
    data: {
      envelopeId: input.envelopeId,
      status: FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
      updatedAt: input.initiatedAt,
    },
  });

  if (input.workflowApprovalLevelId) {
    await prisma.submissionApprovals.updateMany({
      where: {
        id: input.workflowApprovalLevelId,
        submissionId: input.contractSubmissionId,
      },
      data: {
        envelopeId: input.envelopeId,
        approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
        esignInitiatedAt: input.initiatedAt,
        envelopeStatus: 'pending',
        updatedAt: input.initiatedAt,
      },
    });
  }
}

/** Retrigger online counterparty — never touches formSubmission.status. */
export async function syncCounterpartySignRetriggered(
  prisma: PrismaLike,
  input: {
    contractSubmissionId: string;
    envelopeId: string | null;
    initiatedAt: Date;
  },
): Promise<void> {
  await prisma.formSubmission.update({
    where: { id: input.contractSubmissionId },
    data: {
      ...(input.envelopeId ? { envelopeId: input.envelopeId } : {}),
      counterpartySignStatus: 'pending',
      counterpartySignInitiatedAt: input.initiatedAt,
      updatedAt: input.initiatedAt,
    },
  });
}

export async function syncContractOnDecline(
  prisma: PrismaLike,
  input: {
    contractSubmissionId: string;
    workflowApprovalLevelId: string | null;
    levelKey: string | null;
    declinedAt: Date;
  },
): Promise<void> {
  // DocuSeal decline must not terminalize the workflow — keep rows actionable.
  await prisma.formSubmission.update({
    where: { id: input.contractSubmissionId },
    data: {
      status: FORM_SUBMISSION_STATUS.PENDING,
      updatedAt: input.declinedAt,
    },
  });

  const subset = await findSubsetByLevelKey(prisma, input.levelKey);
  if (subset) {
    await updateSubsetById(prisma, subset.id, {
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      envelopeStatus: 'declined',
      updatedAt: input.declinedAt,
    });
  }

  await updateApprovalForLevel(
    prisma,
    input.contractSubmissionId,
    input.workflowApprovalLevelId,
    subset ? null : input.levelKey,
    {
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      envelopeStatus: 'declined',
      userId: null,
      updatedAt: input.declinedAt,
    },
  );
}
