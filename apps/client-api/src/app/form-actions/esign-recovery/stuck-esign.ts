import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';

export type EsignStuckRow = {
  kind: 'parent' | 'subset';
  id: string;
  submissionId: string;
  workflowLevelId: string;
  levelOrder: number;
  userId: string | null;
  delegateUserId: string | null;
  /** Subset: actor who recorded the vote (delegate or slot owner). */
  updatedBy: string | null;
};

export type EsignStuckSnapshot = {
  stuck: boolean;
  rows: EsignStuckRow[];
};

/** Row is mid e-sign (approver or witness pending). */
export function isStuckEsignRow(row: {
  approvalStatus: string;
  esignInitiatedAt: Date | null;
  esignCompletedAt: Date | null;
}): boolean {
  if (row.approvalStatus === SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED) {
    return true;
  }
  return row.esignInitiatedAt != null && row.esignCompletedAt == null;
}

export function buildStuckSnapshot(input: {
  parents: Array<{
    id: string;
    submissionId: string | null;
    workflowLevelId: string;
    levelOrder: number;
    userId: string | null;
    delegateUserId: string | null;
    approvalStatus: string;
    esignInitiatedAt: Date | null;
    esignCompletedAt: Date | null;
  }>;
  subsets: Array<{
    id: string;
    submissionId: string | null;
    workflowLevelId: string;
    userId: string | null;
    delegateUserId: string | null;
    updatedBy: string | null;
    approvalStatus: string;
    esignInitiatedAt: Date | null;
    esignCompletedAt: Date | null;
  }>;
  parentLevelOrderByWorkflowLevelId: Map<string, number>;
}): EsignStuckSnapshot {
  const rows: EsignStuckRow[] = [];

  for (const p of input.parents) {
    if (!p.submissionId) continue;
    if (!isStuckEsignRow(p)) continue;
    rows.push({
      kind: 'parent',
      id: p.id,
      submissionId: p.submissionId,
      workflowLevelId: p.workflowLevelId,
      levelOrder: p.levelOrder,
      userId: p.userId,
      delegateUserId: p.delegateUserId,
      updatedBy: null,
    });
  }

  for (const s of input.subsets) {
    if (!s.submissionId) continue;
    if (!isStuckEsignRow(s)) continue;
    rows.push({
      kind: 'subset',
      id: s.id,
      submissionId: s.submissionId,
      workflowLevelId: s.workflowLevelId,
      levelOrder:
        input.parentLevelOrderByWorkflowLevelId.get(s.workflowLevelId) ?? 0,
      userId: s.userId,
      delegateUserId: s.delegateUserId,
      updatedBy: s.updatedBy,
    });
  }

  rows.sort((a, b) => a.levelOrder - b.levelOrder);
  return { stuck: rows.length > 0, rows };
}

/** Primary stuck row — lowest levelOrder. */
export function primaryStuckRow(
  snapshot: EsignStuckSnapshot,
): EsignStuckRow | null {
  return snapshot.rows[0] ?? null;
}

export function isActorEsignInitiator(
  row: EsignStuckRow,
  actorProfileId: string,
): boolean {
  if (row.kind === 'parent') {
    const initiator = row.delegateUserId ?? row.userId;
    return initiator === actorProfileId;
  }
  const initiator = row.delegateUserId ?? row.updatedBy ?? row.userId;
  return initiator === actorProfileId;
}

export function computeEsignRecoveryFlags(input: {
  tabIsEsign: boolean;
  snapshot: EsignStuckSnapshot;
  actorProfileId: string;
  isAdmin: boolean;
}): { isResendEsign: boolean; isRestartWorkflow: boolean } {
  if (!input.tabIsEsign || !input.snapshot.stuck) {
    return { isResendEsign: false, isRestartWorkflow: false };
  }

  const primary = primaryStuckRow(input.snapshot);
  const initiator =
    primary != null && isActorEsignInitiator(primary, input.actorProfileId);

  return {
    isResendEsign: input.isAdmin || initiator,
    isRestartWorkflow: input.isAdmin,
  };
}
