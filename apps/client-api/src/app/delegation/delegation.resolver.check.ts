/**
 * Runnable delegate resolution checks.
 * Run: npx tsx apps/client-api/src/app/delegation/delegation.resolver.check.ts
 */
import {
  GROUP_APPROVAL_RESOLUTION,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import {
  effectiveDelegationCanAct,
  resolveCompleteStepAllowed,
  resolveDelegationAccess,
} from './delegation.access.js';
import {
  resolveActorSlots,
  resolveSlotForAction,
} from './delegation.resolver.js';
import { buildActionStamp } from './delegation.stamp.js';
import type { DelegationContext } from './delegation.types.js';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

const ctx: DelegationContext = {
  delegationEnabled: true,
  slotOwnerIds: ['B', 'E', 'F'],
  delegateByOwner: new Map([
    ['B', '110'],
    ['E', '111'],
    ['F', '110'],
  ]),
  actedSlotOwnerIds: new Set<string>(),
};

assert(
  resolveActorSlots(ctx, { profileId: '110' }).sort().join(',') === 'B,F',
  'delegate 110 serves B and F slots only',
);

const afterE = { ...ctx, actedSlotOwnerIds: new Set(['E']) };
assert(
  resolveSlotForAction(afterE, { profileId: '111' }) === null,
  '111 blocked after E slot filled by delegate',
);
assert(
  resolveSlotForAction(afterE, { profileId: 'E' }) === null,
  'E blocked after slot filled',
);
assert(
  resolveSlotForAction(afterE, { profileId: '110' })?.slotOwnerId === 'B',
  '110 can still act for B',
);

const access = resolveDelegationAccess({
  approval: {
    id: 'a1',
    submissionId: 's1',
    workflowLevelId: 'w1',
    roleId: 'r1',
    departmentId: null,
    userId: null,
    delegateUserId: null,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
    groupApprovalResolution: GROUP_APPROVAL_RESOLUTION.MAJORITY,
  },
  actor: {
    profileId: '110',
    roleIds: ['delegate_role'],
    departmentIds: [],
    hasDelegateUserRole: true,
  },
  requestorManagers: null,
  delegationEnabled: true,
  ctx,
});
assert(access.inBucket && access.canAct, 'delegate in bucket and can act');
assert(access.slotOwnerId === 'B', 'prefers first unacted slot');

const stamp = buildActionStamp({
  slotOwnerId: 'B',
  isDelegateActing: true,
  actorId: '110',
});
assert(stamp.userId === 'B' && stamp.delegateUserId === '110', 'stamp on behalf');

const outOfBucket = { canAct: false, inBucket: false };
assert(
  effectiveDelegationCanAct(outOfBucket, true) === true,
  'admin out of bucket can act',
);
assert(
  effectiveDelegationCanAct(outOfBucket, false) === false,
  'non-admin out of bucket cannot act',
);
assert(
  effectiveDelegationCanAct({ canAct: false, inBucket: true }, true) === false,
  'admin in bucket with canAct false stays blocked',
);
assert(
  effectiveDelegationCanAct({ canAct: true, inBucket: true }, false) === true,
  'normal canAct true unchanged',
);

assert(
  resolveCompleteStepAllowed({
    isAdmin: true,
    hasDelegateUserRole: false,
    adminDelegatorIds: [],
  }) === true,
  'admin always complete-step',
);
assert(
  resolveCompleteStepAllowed({
    isAdmin: false,
    hasDelegateUserRole: true,
    adminDelegatorIds: ['admin-1'],
  }) === true,
  'admin-delegate always complete-step',
);
assert(
  resolveCompleteStepAllowed({
    isAdmin: false,
    hasDelegateUserRole: false,
    adminDelegatorIds: [],
  }) === false,
  'non-admin-delegate: complete-step off',
);
assert(
  resolveCompleteStepAllowed({
    isAdmin: false,
    hasDelegateUserRole: true,
    adminDelegatorIds: [],
  }) === false,
  'delegate role without admin delegator: complete-step off',
);

console.log('delegation.resolver.check: ok');
