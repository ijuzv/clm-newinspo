import {
  BlockStatus,
  SignerStatus,
  type ApprovalLevelState,
  type FinalCountersignatureState,
  type SignatureBlock,
  type SignerState,
  type SigningRole,
} from './esign.types.js';

function voidSigner(s: SignerState): void {
  if (s.status === SignerStatus.Completed) {
    return;
  }
  s.status = SignerStatus.Cancelled;
  s.token = null;
  s.tokenExpiresAt = null;
  s.signingUrl = null;
}

/**
 * After any decline, cancel all other outstanding signers (future levels, witness,
 * primary/secondary) so CLM magic links and resend cannot proceed.
 */
export function cancelRunAfterDecline(
  levels: Record<string, ApprovalLevelState>,
  final: FinalCountersignatureState | null,
  declinedBlock: SignatureBlock,
  declinedLevelKey: string | null,
  declinedRole: SigningRole,
): void {
  for (const [levelKey, level] of Object.entries(levels)) {
    const isDeclinedLevel =
      declinedBlock === 'level' && declinedLevelKey === levelKey;

    if (
      level.status !== BlockStatus.Completed &&
      level.status !== BlockStatus.Declined
    ) {
      level.status = isDeclinedLevel
        ? BlockStatus.Declined
        : BlockStatus.Cancelled;
    }

    for (const role of ['approver', 'witness'] as const) {
      const signer = level.signers[role];
      if (!signer?.email) continue;
      if (
        isDeclinedLevel &&
        role === declinedRole &&
        signer.status === SignerStatus.Declined
      ) {
        continue;
      }
      voidSigner(signer);
    }
  }

  if (!final?.requested) {
    return;
  }

  const isDeclinedFinal = declinedBlock === 'final';
  if (
    final.status !== BlockStatus.Completed &&
    final.status !== BlockStatus.Declined
  ) {
    final.status = isDeclinedFinal
      ? BlockStatus.Declined
      : BlockStatus.Cancelled;
  }

  for (const role of ['primary', 'secondary'] as const) {
    const signer = final.signers[role];
    if (!signer) continue;
    if (
      isDeclinedFinal &&
      role === declinedRole &&
      signer.status === SignerStatus.Declined
    ) {
      continue;
    }
    voidSigner(signer);
  }
}

export function collectSubmissionIds(
  levels: Record<string, ApprovalLevelState>,
  final: FinalCountersignatureState | null,
): string[] {
  const ids = new Set<string>();
  for (const level of Object.values(levels)) {
    const id = level.external?.submissionId;
    if (id) ids.add(String(id));
  }
  const finalId = final?.external?.submissionId;
  if (finalId) ids.add(String(finalId));
  return [...ids];
}
