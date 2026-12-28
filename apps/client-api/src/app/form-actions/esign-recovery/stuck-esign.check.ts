/**
 * Runnable check for e-sign recovery flags.
 * Run: npx tsx apps/client-api/src/app/form-actions/esign-recovery/stuck-esign.check.ts
 */
import {
  buildStuckSnapshot,
  computeEsignRecoveryFlags,
  isActorEsignInitiator,
  isStuckEsignRow,
  primaryStuckRow,
} from './stuck-esign.js';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

assert(
  isStuckEsignRow({
    approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
    esignInitiatedAt: new Date(),
    esignCompletedAt: null,
  }),
  'esign-initiated is stuck',
);

const snapshot = buildStuckSnapshot({
  parents: [
    {
      id: 'p1',
      submissionId: 'f1',
      workflowLevelId: 'wl1',
      levelOrder: 2,
      userId: 'u1',
      delegateUserId: null,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
      esignInitiatedAt: new Date(),
      esignCompletedAt: null,
    },
  ],
  subsets: [
    {
      id: 's1',
      submissionId: 'f2',
      workflowLevelId: 'wl2',
      userId: 'u2',
      delegateUserId: null,
      updatedBy: 'u2',
      approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
      esignInitiatedAt: new Date(),
      esignCompletedAt: null,
    },
  ],
  parentLevelOrderByWorkflowLevelId: new Map([['wl2', 1]]),
});

assert(snapshot.stuck && snapshot.rows.length === 2, 'two stuck rows');
assert(primaryStuckRow(snapshot)?.kind === 'subset', 'lowest levelOrder first');

const adminFlags = computeEsignRecoveryFlags({
  tabIsEsign: true,
  snapshot,
  actorProfileId: 'other',
  isAdmin: true,
});
assert(adminFlags.isResendEsign && adminFlags.isRestartWorkflow, 'admin both');

const anyoneParent = [
  {
    id: 'p1',
    submissionId: 'f1',
    workflowLevelId: 'wl1',
    levelOrder: 2,
    userId: 'u1',
    delegateUserId: null,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
    esignInitiatedAt: new Date(),
    esignCompletedAt: null,
  },
];

const initiatorFlags = computeEsignRecoveryFlags({
  tabIsEsign: true,
  snapshot: buildStuckSnapshot({
    parents: anyoneParent,
    subsets: [],
    parentLevelOrderByWorkflowLevelId: new Map([['wl1', 2]]),
  }),
  actorProfileId: 'u1',
  isAdmin: false,
});
assert(initiatorFlags.isResendEsign && !initiatorFlags.isRestartWorkflow, 'initiator resend only');

assert(
  isActorEsignInitiator(
    {
      kind: 'subset',
      id: 's1',
      submissionId: 'f2',
      workflowLevelId: 'wl2',
      levelOrder: 1,
      userId: 'u2',
      delegateUserId: 'delegate-1',
      updatedBy: 'delegate-1',
    },
    'delegate-1',
  ),
  'subset delegate initiator via delegateUserId',
);

assert(
  isActorEsignInitiator(
    {
      kind: 'subset',
      id: 's1',
      submissionId: 'f2',
      workflowLevelId: 'wl2',
      levelOrder: 1,
      userId: 'u2',
      delegateUserId: null,
      updatedBy: 'delegate-1',
    },
    'delegate-1',
  ),
  'subset delegate initiator via updatedBy (legacy)',
);

const offTab = computeEsignRecoveryFlags({
  tabIsEsign: false,
  snapshot,
  actorProfileId: 'u1',
  isAdmin: true,
});
assert(!offTab.isResendEsign && !offTab.isRestartWorkflow, 'non-esign tab false');

console.log('stuck-esign.check: ok');
