import { BadRequestException } from '@nestjs/common';
import { EsignNestService } from '@clm/esign';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { PendingApprovalSnapshot } from './form-action-engine/validators/common.validation.js';
import { resolveEsignInitiateCallbacks } from '../esign/esign-callback-workflow.service.js';

export async function initiateEsignAfterApprove(input: {
  esign: EsignNestService;
  formId: string;
  approval: PendingApprovalSnapshot;
  session: UserSession;
  witnessName?: string | null;
  witnessEmail?: string | null;
  subsetId?: string | null;
  contractTitle?: string | null;
}): Promise<string | null> {
  const email = input.session.user.email?.trim();
  if (!email) {
    throw new BadRequestException('Approver email is required to start e-sign');
  }
  const name =
    input.session.user.name?.trim() ||
    email;
  const requiresWitness = !!input.approval.witnessEsignEnabled;
  const witnessName = input.witnessName?.trim() || input.approval.witnessName;
  const witnessEmail = input.witnessEmail?.trim() || input.approval.witnessEmail;
  if (requiresWitness && (!witnessName || !witnessEmail)) {
    throw new BadRequestException('Witness name and email are required');
  }

  const levelKey =
    input.subsetId?.trim() || input.approval.workflowLevelId;
  const callbacks = resolveEsignInitiateCallbacks({});
  const row = await input.esign.initiateLevelSigning({
    contractSubmissionId: input.formId,
    workflowApprovalLevelId: input.approval.id,
    levelKey,
    stepName: 'Approval',
    stepOrder: input.approval.levelOrder ?? 1,
    requiresWitness,
    approver: { name, email },
    ...(requiresWitness && witnessName && witnessEmail
      ? { witness: { name: witnessName, email: witnessEmail } }
      : {}),
    ...(input.contractTitle ? { contractTitle: input.contractTitle } : {}),
    ...callbacks,
  });
  return input.esign.signUrlForLevel(row, levelKey);
}
