/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/cancel/can-cancel-rfp.check.ts
 */
import assert from 'node:assert/strict';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { RFP_DETAIL_TAB_TYPES } from '../detail/constants/tab-types.js';
import { RFP_STATUS } from '../rfp-status.js';
import {
  canCancelRfp,
  canCancelRfpForFinalApprover,
  canCancelRfpForRequestor,
} from './can-cancel-rfp.js';
import { PROPOSAL_STATUS } from '@clm/workflow';
import {
  RFP_CANCEL_MAIL_SEGMENT,
  RFP_CANCEL_PROPOSAL_STATUSES,
  RFP_CANCEL_TAB,
  RFP_CANCEL_TYPE,
  RFP_CANCEL_WORKFLOW_SCOPE,
  isRfpCancelType,
  isRfpRequestorCancelStatus,
} from './rfp-cancel.constants.js';
import {
  resolveCancelMailSegment,
  resolveCancelWorkflowScope,
} from './rfp-cancel-segment.js';

const creator = {
  profileId: 'req-1',
  isAdmin: false,
  roleIds: ['role-a'],
  departmentIds: ['dept-1'],
};
const evalActor = {
  profileId: 'eval-1',
  isAdmin: false,
  roleIds: ['role-final'],
  departmentIds: ['dept-1'],
};
const finalPending = {
  isFinalApprover: true,
  roleId: 'role-final',
  userId: null,
  departmentId: 'dept-1',
  isReportingManager: false,
};
const nonFinalPending = {
  ...finalPending,
  isFinalApprover: false,
  roleId: 'role-l1',
};

assert.equal(isRfpCancelType(RFP_CANCEL_TYPE.REQUESTOR), true);
assert.equal(isRfpCancelType(RFP_CANCEL_TYPE.FINAL_APPROVER), true);
assert.equal(isRfpCancelType('admin'), false);
assert.equal(RFP_CANCEL_TAB.REQUESTOR, RFP_DETAIL_TAB_TYPES.MY_REQUEST);
assert.equal(RFP_CANCEL_TAB.FINAL_APPROVER, RFP_DETAIL_TAB_TYPES.APPROVE_LIST);

for (const status of [
  RFP_STATUS.PENDING_APPROVAL,
  RFP_STATUS.REFER_BACK,
  RFP_STATUS.PUBLISHED,
  RFP_STATUS.OPEN,
  RFP_STATUS.CLOSED,
  RFP_STATUS.NO_PROPOSALS_RECEIVED,
  RFP_STATUS.UNDER_EVALUATION,
]) {
  assert.equal(isRfpRequestorCancelStatus(status), true, status);
  assert.equal(
    canCancelRfpForRequestor({
      tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
      rfpStatus: status,
      createdBy: 'req-1',
      actor: creator,
    }),
    true,
    `requestor cancel ${status}`,
  );
}

for (const status of [
  RFP_STATUS.DRAFT,
  RFP_STATUS.AWARDED,
  RFP_STATUS.CANCELLED,
  RFP_STATUS.REJECTED,
  RFP_STATUS.PREAWARDAPPROVAL,
  RFP_STATUS.SUBMITTED,
]) {
  assert.equal(
    canCancelRfpForRequestor({
      tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
      rfpStatus: status,
      createdBy: 'req-1',
      actor: creator,
    }),
    false,
    `requestor blocked ${status}`,
  );
}

assert.equal(
  canCancelRfp({
    tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
    rfpStatus: RFP_STATUS.CANCELLED,
    createdBy: 'req-1',
    actor: creator,
  }),
  false,
);

assert.equal(
  canCancelRfpForRequestor({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
    rfpStatus: RFP_STATUS.PENDING_APPROVAL,
    createdBy: 'req-1',
    actor: creator,
  }),
  false,
);

assert.equal(
  canCancelRfpForFinalApprover({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    actor: evalActor,
    pendingEval: finalPending,
  }),
  true,
);

assert.equal(
  canCancelRfpForFinalApprover({
    tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    actor: evalActor,
    pendingEval: finalPending,
  }),
  false,
);

assert.equal(
  canCancelRfpForFinalApprover({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    actor: evalActor,
    pendingEval: nonFinalPending,
  }),
  false,
);

assert.equal(
  canCancelRfpForFinalApprover({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    actor: { ...evalActor, roleIds: ['other'] },
    pendingEval: finalPending,
  }),
  false,
);

assert.equal(
  canCancelRfpForFinalApprover({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    actor: { ...evalActor, isAdmin: true, roleIds: [] },
    pendingEval: finalPending,
  }),
  true,
);

assert.equal(
  canCancelRfpForFinalApprover({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    actor: { ...evalActor, isAdmin: true, roleIds: [] },
    pendingEval: nonFinalPending,
  }),
  false,
);

assert.equal(
  resolveCancelMailSegment(
    RFP_CANCEL_TYPE.REQUESTOR,
    RFP_STATUS.PENDING_APPROVAL,
  ),
  RFP_CANCEL_MAIL_SEGMENT.PENDING_PUBLISH,
);
assert.equal(
  resolveCancelMailSegment(RFP_CANCEL_TYPE.REQUESTOR, RFP_STATUS.PUBLISHED),
  RFP_CANCEL_MAIL_SEGMENT.NONE,
);
assert.equal(
  resolveCancelMailSegment(RFP_CANCEL_TYPE.REQUESTOR, RFP_STATUS.OPEN),
  RFP_CANCEL_MAIL_SEGMENT.INVITED_VENDORS,
);
assert.equal(
  resolveCancelMailSegment(RFP_CANCEL_TYPE.REQUESTOR, RFP_STATUS.REFER_BACK),
  RFP_CANCEL_MAIL_SEGMENT.REFER_BACK,
);
assert.equal(
  resolveCancelMailSegment(
    RFP_CANCEL_TYPE.REQUESTOR,
    RFP_STATUS.UNDER_EVALUATION,
  ),
  RFP_CANCEL_MAIL_SEGMENT.SUBMITTED_VENDORS_AND_EVAL,
);
assert.equal(
  resolveCancelMailSegment(
    RFP_CANCEL_TYPE.FINAL_APPROVER,
    RFP_STATUS.UNDER_EVALUATION,
  ),
  RFP_CANCEL_MAIL_SEGMENT.SUBMITTED_VENDORS,
);

assert.equal(
  resolveCancelWorkflowScope(RFP_STATUS.PENDING_APPROVAL),
  RFP_CANCEL_WORKFLOW_SCOPE.PUBLISH,
);
assert.equal(
  resolveCancelWorkflowScope(RFP_STATUS.REFER_BACK),
  RFP_CANCEL_WORKFLOW_SCOPE.PUBLISH,
);
assert.equal(
  resolveCancelWorkflowScope(RFP_STATUS.UNDER_EVALUATION),
  RFP_CANCEL_WORKFLOW_SCOPE.EVAL,
);
assert.equal(resolveCancelWorkflowScope(RFP_STATUS.OPEN), null);
assert.equal(resolveCancelWorkflowScope(RFP_STATUS.PUBLISHED), null);

assert.equal(
  canCancelRfpForFinalApprover({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    actor: { ...evalActor, isAdmin: true, roleIds: [], departmentIds: [] },
    pendingEval: {
      id: 'ap-final',
      ...finalPending,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
    },
  }),
  true,
);

const adminDelegate = {
  profileId: 'del-admin',
  isAdmin: false,
  roleIds: [],
  departmentIds: [],
  hasDelegateUserRole: true,
  adminDelegatorIds: ['admin-1'],
  adminDelegatorBuckets: [
    { profileId: 'admin-1', roleIds: ['admin-role'], departmentIds: [] },
  ],
};
assert.equal(
  canCancelRfpForFinalApprover({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    actor: adminDelegate,
    pendingEval: {
      id: 'ap-final',
      ...finalPending,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
    },
    adminDelegatorBuckets: adminDelegate.adminDelegatorBuckets,
  }),
  true,
);

assert.deepEqual(
  [...RFP_CANCEL_PROPOSAL_STATUSES].sort(),
  [
    PROPOSAL_STATUS.DRAFT,
    PROPOSAL_STATUS.NEED_CLARIFICATION,
    PROPOSAL_STATUS.OPEN,
    PROPOSAL_STATUS.SUBMITTED,
    PROPOSAL_STATUS.UNDER_REVIEW,
  ].sort(),
);

console.log('can-cancel-rfp.check.ts: ok');

