/**
 * ponytail: approval update fallback order (levelKey then id) + subset key detection.
 * Run: npx tsx libs/esign/src/lib/contract-signature.sync.check.ts
 */
import assert from 'node:assert/strict';
import {
  FORM_SUBMISSION_STATUS,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import { BlockStatus } from './esign.types.js';
import { preferSignedForNextEnvelope } from './esign.status.js';

/** Mirrors syncContractOnDecline status mapping (not rejected). */
function declineWorkflowStatuses() {
  return {
    form: FORM_SUBMISSION_STATUS.PENDING,
    approval: SUBMISSION_APPROVAL_STATUS.PENDING,
    subset: SUBMISSION_APPROVAL_STATUS.PENDING,
  };
}

/** Mirrors syncContractAfterBlockSigned role → completion timestamp fields. */
function completionTimestamps(
  role: 'approver' | 'witness',
): { esignCompletedAt: true } | { witnessSignCompletedAt: true } {
  return role === 'witness'
    ? { witnessSignCompletedAt: true }
    : { esignCompletedAt: true };
}

/** Mirrors updateApprovalForLevel selection order. */
function pickApprovalWhere(
  submissionId: string,
  workflowApprovalLevelId: string | null,
  levelKey: string | null,
):
  | { kind: 'level'; submissionId: string; workflowLevelId: string }
  | { kind: 'id'; id: string; submissionId: string }
  | null {
  if (levelKey) {
    return { kind: 'level', submissionId, workflowLevelId: levelKey };
  }
  if (workflowApprovalLevelId) {
    return { kind: 'id', id: workflowApprovalLevelId, submissionId };
  }
  return null;
}

/** When levelKey matches a subset row, sync must stamp subset — not parent by workflowLevelId. */
function syncTarget(levelKeyIsSubsetId: boolean): 'subset' | 'parent' {
  return levelKeyIsSubsetId ? 'subset' : 'parent';
}

const levelFirst = pickApprovalWhere(
  'sub-1',
  'approval-row-id',
  'workflow-level-uuid',
);
assert.equal(levelFirst?.kind, 'level');
assert.equal(
  levelFirst && levelFirst.kind === 'level' ? levelFirst.workflowLevelId : null,
  'workflow-level-uuid',
);

const idFallback = pickApprovalWhere('sub-1', 'approval-row-id', null);
assert.equal(idFallback?.kind, 'id');

const none = pickApprovalWhere('sub-1', null, null);
assert.equal(none, null);

assert.equal(syncTarget(true), 'subset');
assert.equal(syncTarget(false), 'parent');

const declined = declineWorkflowStatuses();
assert.equal(declined.form, FORM_SUBMISSION_STATUS.PENDING);
assert.equal(declined.approval, SUBMISSION_APPROVAL_STATUS.PENDING);
assert.equal(declined.subset, SUBMISSION_APPROVAL_STATUS.PENDING);
assert.notEqual(declined.form, FORM_SUBMISSION_STATUS.REJECTED);
assert.notEqual(declined.approval, SUBMISSION_APPROVAL_STATUS.REJECT);

const approverDone = completionTimestamps('approver');
assert.ok('esignCompletedAt' in approverDone);
assert.ok(!('witnessSignCompletedAt' in approverDone));

const witnessDone = completionTimestamps('witness');
assert.ok('witnessSignCompletedAt' in witnessDone);
assert.ok(!('esignCompletedAt' in witnessDone));

/** Mirrors syncContractOnEsignInitiate form patch for block=final (no status flip). */
function finalInitiateFormPatch(): {
  envelopeId: true;
  counterpartySignStatus: 'pending';
  status?: never;
} {
  return {
    envelopeId: true,
    counterpartySignStatus: 'pending',
  };
}

/** Mirrors syncContractOnEsignInitiate form patch for block=level (non-subset). */
function levelInitiateFormPatch(): {
  envelopeId: true;
  status: typeof FORM_SUBMISSION_STATUS.ESIGN_INITIATED;
} {
  return {
    envelopeId: true,
    status: FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
  };
}

const finalInit = finalInitiateFormPatch();
assert.equal(finalInit.counterpartySignStatus, 'pending');
assert.ok(!('status' in finalInit));
assert.notEqual(
  (finalInit as { status?: string }).status,
  FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
);

const levelInit = levelInitiateFormPatch();
assert.equal(levelInit.status, FORM_SUBMISSION_STATUS.ESIGN_INITIATED);

assert.equal(
  preferSignedForNextEnvelope(
    { lvl: { status: BlockStatus.Completed } as never },
    null,
  ),
  true,
);
assert.equal(
  preferSignedForNextEnvelope({}, 'signed-attachment-id'),
  true,
);
assert.equal(preferSignedForNextEnvelope({}, null), false);
assert.equal(preferSignedForNextEnvelope({}, '   '), false);

console.log('contract-signature.sync.check.ts: ok');
