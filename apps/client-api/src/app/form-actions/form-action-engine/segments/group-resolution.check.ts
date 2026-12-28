/**
 * Runnable check for majority threshold (no test framework).
 * Run: npx tsx apps/client-api/src/app/form-actions/form-action-engine/segments/group-resolution.check.ts
 */
import {
  GROUP_APPROVAL_RESOLUTION,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import { isGroupQuorumMode, majorityThreshold } from './group-resolution.js';
import { buildActionStamp } from '../../../delegation/delegation.stamp.js';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

assert(majorityThreshold(1) === 1, 'n=1 → 1');
assert(majorityThreshold(2) === 2, 'n=2 → 2');
assert(majorityThreshold(3) === 2, 'n=3 → 2');
assert(majorityThreshold(4) === 3, 'n=4 → 3');
assert(majorityThreshold(5) === 3, 'n=5 → 3');
assert(majorityThreshold(0) === 1, 'n=0 → 1');

assert(isGroupQuorumMode(GROUP_APPROVAL_RESOLUTION.EVERYONE), 'everyone');
assert(isGroupQuorumMode(GROUP_APPROVAL_RESOLUTION.MAJORITY), 'majority');
assert(!isGroupQuorumMode(GROUP_APPROVAL_RESOLUTION.ANYONE), 'anyone');
assert(!isGroupQuorumMode(null), 'null');

// Owner key: contract uses submissionId; RFP uses rfpSubmissionId (mutually exclusive at DB).
assert(
  majorityThreshold(3) === 2 && isGroupQuorumMode(GROUP_APPROVAL_RESOLUTION.MAJORITY),
  'majority quorum still uses same threshold for RFP and contract',
);

assert(
  SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED === 'esign-initiated',
  'esign-initiated status',
);

const ownerStamp = buildActionStamp({
  slotOwnerId: 'owner-1',
  isDelegateActing: false,
  actorId: 'owner-1',
});
assert(
  ownerStamp.userId === 'owner-1' && ownerStamp.delegateUserId === null,
  'subset owner stamp: userId=slot, delegateUserId=null',
);

const delegateStamp = buildActionStamp({
  slotOwnerId: 'owner-1',
  isDelegateActing: true,
  actorId: 'delegate-1',
});
assert(
  delegateStamp.userId === 'owner-1' &&
    delegateStamp.delegateUserId === 'delegate-1',
  'subset delegate stamp: userId=slot, delegateUserId=actor',
);

console.log('group-resolution.check: ok');
