import {
  BlockStatus,
  OverallStatus,
  type ApprovalLevelState,
  type FinalCountersignatureState,
} from './esign.types.js';

const TRANSITIONS: Record<BlockStatus, BlockStatus[]> = {
  [BlockStatus.Pending]: [BlockStatus.Sent, BlockStatus.Failed],
  [BlockStatus.Sent]: [
    BlockStatus.Signing,
    BlockStatus.WaitingForWitness,
    BlockStatus.Completed,
    BlockStatus.Declined,
    BlockStatus.Expired,
    BlockStatus.Cancelled,
  ],
  [BlockStatus.Signing]: [
    BlockStatus.WaitingForWitness,
    BlockStatus.Completed,
    BlockStatus.Declined,
    BlockStatus.Cancelled,
  ],
  [BlockStatus.WaitingForWitness]: [
    BlockStatus.Completed,
    BlockStatus.Declined,
    BlockStatus.Cancelled,
  ],
  [BlockStatus.Completed]: [],
  [BlockStatus.Declined]: [],
  [BlockStatus.Cancelled]: [],
  [BlockStatus.Failed]: [],
  [BlockStatus.Expired]: [],
};

export function canTransition(from: string, to: string): boolean {
  const allowed = TRANSITIONS[from as BlockStatus];
  if (!allowed) return false;
  return allowed.includes(to as BlockStatus);
}

/**
 * Derive overallStatus from current approvalLevels + finalCountersignature.
 * Never set overallStatus as a standalone literal — always recompute via this.
 */
export function deriveOverallStatus(
  approvalLevels: Record<string, ApprovalLevelState>,
  finalCountersignature: FinalCountersignatureState | null | undefined,
): OverallStatus {
  const levels = Object.values(approvalLevels);
  const final = finalCountersignature ?? null;

  if (levels.some((l) => l.status === BlockStatus.Failed)) {
    return OverallStatus.Failed;
  }
  if (
    levels.some((l) => l.status === BlockStatus.Declined) ||
    (final?.requested && final.status === BlockStatus.Declined)
  ) {
    return OverallStatus.Declined;
  }
  if (
    levels.some((l) => l.status === BlockStatus.Cancelled) ||
    (final?.requested && final.status === BlockStatus.Cancelled)
  ) {
    return OverallStatus.Cancelled;
  }

  const levelsComplete =
    levels.length > 0 &&
    levels.every((l) => l.status === BlockStatus.Completed);

  const finalComplete =
    !final ||
    !final.requested ||
    final.mode === 'manual' ||
    (final.mode === 'automatic' && final.status === BlockStatus.Completed);

  if (levelsComplete && finalComplete) {
    return OverallStatus.Completed;
  }

  // Completed with no levels but automatic final completed
  if (
    levels.length === 0 &&
    final?.requested &&
    final.mode === 'automatic' &&
    final.status === BlockStatus.Completed
  ) {
    return OverallStatus.Completed;
  }

  const somethingStarted =
    levels.some((l) => l.status !== BlockStatus.Pending) ||
    (final?.requested &&
      final.mode === 'automatic' &&
      final.status !== BlockStatus.Pending);

  if (somethingStarted) {
    return OverallStatus.InProgress;
  }

  return OverallStatus.Pending;
}

/** Whether the next envelope should load the cumulative signed PDF. */
export function preferSignedForNextEnvelope(
  approvalLevels: Record<string, ApprovalLevelState>,
  signedAttachmentId: string | null | undefined,
): boolean {
  if (signedAttachmentId?.trim()) return true;
  return Object.values(approvalLevels).some(
    (l) => l.status === BlockStatus.Completed,
  );
}
