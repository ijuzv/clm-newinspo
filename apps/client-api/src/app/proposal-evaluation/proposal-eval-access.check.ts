/**
 * Run: pnpm exec tsx apps/client-api/src/app/proposal-evaluation/proposal-eval-access.check.ts
 */
import assert from 'node:assert/strict';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { RFP_DETAIL_TAB_TYPES } from '../rfp/detail/constants/tab-types.js';
import { RFP_STATUS } from '../rfp/rfp-status.js';
import { PROPOSAL_STATUS } from './proposal-evaluation.constants.js';
import {
  PROPOSAL_EVALUATION_ACTION,
} from './proposal-evaluation.actions.js';
import {
  assertProposalEvalActionAllowed,
  buildProposalEvalAccess,
  isActorPersonallyInEvalBucket,
  resolveProposalEvalActorMode,
} from './proposal-eval-access.js';
import type { DelegationContext } from '../delegation/delegation.types.js';

const evalActor = {
  profileId: 'eval-1',
  isAdmin: false,
  roleIds: ['role-l1'],
  departmentIds: ['dept-1'],
  hasDelegateUserRole: false,
};
const adminActor = {
  profileId: 'admin-1',
  isAdmin: true,
  roleIds: [],
  departmentIds: [],
  hasDelegateUserRole: false,
};
const delegateActor = {
  profileId: 'del-1',
  isAdmin: false,
  roleIds: [],
  departmentIds: [],
  hasDelegateUserRole: true,
  adminDelegatorIds: ['admin-1'],
  adminDelegatorBuckets: [
    { profileId: 'admin-1', roleIds: ['admin-role'], departmentIds: [] },
  ],
};
const otherActor = {
  profileId: 'other-1',
  isAdmin: false,
  roleIds: ['role-other'],
  departmentIds: ['dept-2'],
  hasDelegateUserRole: false,
};

const nonFinalPending = {
  id: 'ap-1',
  roleId: 'role-l1',
  userId: null,
  delegateUserId: null,
  departmentId: 'dept-1',
  approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
  isReportingManager: false,
  isFinalApprover: false,
  submissionId: 'rfp-1',
  workflowLevelId: 'wl-1',
};
const finalPending = {
  ...nonFinalPending,
  id: 'ap-final',
  roleId: 'role-final',
  isFinalApprover: true,
};

const delegateCtx: DelegationContext = {
  delegationEnabled: true,
  slotOwnerIds: ['owner-1'],
  delegateByOwner: new Map([['owner-1', 'del-approver']]),
  actedSlotOwnerIds: new Set(),
};

const approverDelegate = {
  profileId: 'del-approver',
  isAdmin: false,
  roleIds: [],
  departmentIds: [],
  hasDelegateUserRole: true,
};

const pendingForDelegate = {
  ...nonFinalPending,
  roleId: 'role-owner',
  userId: 'owner-1',
  departmentId: 'dept-x',
};

assert.equal(
  isActorPersonallyInEvalBucket(nonFinalPending, evalActor, null),
  true,
);
assert.equal(
  isActorPersonallyInEvalBucket(nonFinalPending, otherActor, null),
  false,
);

const inBucketMode = resolveProposalEvalActorMode({
  pending: nonFinalPending,
  actor: evalActor,
});
assert.equal(inBucketMode.mode, 'own_role');
assert.equal(inBucketMode.personallyInBucket, true);

const adminMode = resolveProposalEvalActorMode({
  pending: nonFinalPending,
  actor: adminActor,
});
assert.equal(adminMode.mode, 'admin');

const delegateApproverMode = resolveProposalEvalActorMode({
  pending: pendingForDelegate,
  actor: approverDelegate,
  delegationEnabled: true,
  delegationCtx: delegateCtx,
});
assert.equal(delegateApproverMode.mode, 'delegate_approver');

const delegateAdminMode = resolveProposalEvalActorMode({
  pending: nonFinalPending,
  actor: delegateActor,
  adminDelegatorBuckets: delegateActor.adminDelegatorBuckets,
});
assert.equal(delegateAdminMode.mode, 'delegate_admin');

const baseInput = {
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  requestorManagers: null,
};

const inBucketFlags = buildProposalEvalAccess({
  ...baseInput,
  pending: nonFinalPending,
  actor: evalActor,
  proposalStatus: PROPOSAL_STATUS.UNDER_REVIEW,
});
assert.equal(inBucketFlags.canCompleteEvaluation, true);
assert.equal(inBucketFlags.canSkipEvaluation, true);
assert.equal(inBucketFlags.canRecommend, true);
assert.equal(inBucketFlags.canAwardProposal, false);

const adminNonFinal = buildProposalEvalAccess({
  ...baseInput,
  pending: nonFinalPending,
  actor: adminActor,
});
assert.equal(adminNonFinal.canCompleteEvaluation, false);
assert.equal(adminNonFinal.canSkipEvaluation, true);
assert.equal(adminNonFinal.canRecommend, false);

const finalInBucket = buildProposalEvalAccess({
  ...baseInput,
  pending: finalPending,
  actor: { ...evalActor, roleIds: ['role-final'] },
  proposalStatus: PROPOSAL_STATUS.UNDER_REVIEW,
  hasUnderReviewProposal: true,
});
assert.equal(finalInBucket.canSkipEvaluation, false);
assert.equal(finalInBucket.canAwardProposal, true);
assert.equal(finalInBucket.canCancelRfpFinal, true);

const finalSkipBlocked = buildProposalEvalAccess({
  ...baseInput,
  pending: finalPending,
  actor: adminActor,
});
assert.equal(finalSkipBlocked.canSkipEvaluation, false);
assert.equal(finalSkipBlocked.canEscalate, true);

const needClarification = buildProposalEvalAccess({
  ...baseInput,
  pending: nonFinalPending,
  actor: evalActor,
  proposalStatus: PROPOSAL_STATUS.NEED_CLARIFICATION,
});
assert.equal(needClarification.canRecommend, true);
assert.equal(needClarification.canAskClarification, true);

const awardBlockedClarification = buildProposalEvalAccess({
  ...baseInput,
  pending: finalPending,
  actor: { ...evalActor, roleIds: ['role-final'] },
  proposalStatus: PROPOSAL_STATUS.NEED_CLARIFICATION,
});
assert.equal(awardBlockedClarification.canAwardProposal, false);

const delegateRecommend = buildProposalEvalAccess({
  ...baseInput,
  pending: pendingForDelegate,
  actor: approverDelegate,
  delegationEnabled: true,
  delegationCtx: delegateCtx,
  proposalStatus: PROPOSAL_STATUS.UNDER_REVIEW,
});
assert.equal(delegateRecommend.mode, 'delegate_approver');
assert.equal(delegateRecommend.canRecommend, true);
assert.equal(delegateRecommend.canCompleteEvaluation, true);

const delegateFinalAward = buildProposalEvalAccess({
  ...baseInput,
  pending: { ...finalPending, userId: 'owner-1', roleId: 'role-owner' },
  actor: approverDelegate,
  delegationEnabled: true,
  delegationCtx: {
    ...delegateCtx,
    slotOwnerIds: ['owner-1'],
  },
  proposalStatus: PROPOSAL_STATUS.UNDER_REVIEW,
  hasUnderReviewProposal: true,
});
assert.equal(delegateFinalAward.canAwardProposal, true);
assert.equal(delegateFinalAward.canSkipEvaluation, false);

const adminDelegateSkip = buildProposalEvalAccess({
  ...baseInput,
  pending: nonFinalPending,
  actor: delegateActor,
  adminDelegatorBuckets: delegateActor.adminDelegatorBuckets,
});
assert.equal(adminDelegateSkip.canSkipEvaluation, true);
assert.equal(adminDelegateSkip.canRecommend, false);

const delegateInBucketOwnRole = buildProposalEvalAccess({
  ...baseInput,
  pending: nonFinalPending,
  actor: {
    ...approverDelegate,
    roleIds: ['role-l1'],
    departmentIds: ['dept-1'],
  },
  delegationEnabled: true,
  delegationCtx: delegateCtx,
  proposalStatus: PROPOSAL_STATUS.UNDER_REVIEW,
});
assert.equal(delegateInBucketOwnRole.mode, 'own_role');
assert.equal(delegateInBucketOwnRole.canRecommend, true);

assert.doesNotThrow(() =>
  assertProposalEvalActionAllowed(
    PROPOSAL_EVALUATION_ACTION.COMPLETE_ALL,
    inBucketFlags,
  ),
);

let adminCompleteBlocked = false;
try {
  assertProposalEvalActionAllowed(
    PROPOSAL_EVALUATION_ACTION.COMPLETE_ALL,
    adminNonFinal,
  );
} catch {
  adminCompleteBlocked = true;
}
assert.equal(adminCompleteBlocked, true);

console.log('proposal-eval-access.check.ts: ok');
