/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/detail/tab-access.check.ts
 */
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { RFP_STATUS } from '../rfp-status.js';
import { RFP_DETAIL_TAB_TYPES } from './constants/tab-types.js';
import { assertRfpTabRecordAccess } from './tab-access.js';

const actor = {
  profileId: 'user-1',
  isAdmin: false,
  roleIds: ['role-1'],
  departmentIds: ['dept-1'],
};

const pendingApproval = {
  id: 'ap-1',
  roleId: 'role-1',
  userId: null,
  delegateUserId: null,
  departmentId: 'dept-1',
  approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
  isReportingManager: false,
  esignEnabled: false,
  esignInitiatedAt: null,
  esignCompletedAt: null,
};

function assertThrows403(fn: () => void, message: string) {
  try {
    fn();
    assert.fail(`expected ForbiddenException: ${message}`);
  } catch (err) {
    assert.ok(err instanceof ForbiddenException);
    assert.equal(err.message, message);
  }
}

assert.doesNotThrow(() =>
  assertRfpTabRecordAccess({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
    actor,
    createdBy: 'other',
    submissionDepartmentId: 'dept-1',
    rfpStatus: RFP_STATUS.PENDING_APPROVAL,
    approvals: [pendingApproval],
    pendingApprovalInBucket: true,
  }),
);

assert.doesNotThrow(() =>
  assertRfpTabRecordAccess({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
    actor,
    createdBy: 'other',
    submissionDepartmentId: 'dept-1',
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    approvals: [pendingApproval],
    pendingApprovalInBucket: true,
  }),
);

assertThrows403(
  () =>
    assertRfpTabRecordAccess({
      tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
      actor,
      createdBy: 'other',
      submissionDepartmentId: 'dept-1',
      rfpStatus: RFP_STATUS.UNDER_EVALUATION,
      approvals: [pendingApproval],
      pendingApprovalInBucket: false,
    }),
  'No pending approval in your bucket',
);

const delegateActor = {
  profileId: 'delegate-1',
  isAdmin: false,
  roleIds: [],
  departmentIds: [],
  hasDelegateUserRole: true,
};

assert.doesNotThrow(() =>
  assertRfpTabRecordAccess({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
    actor: delegateActor,
    createdBy: 'other',
    submissionDepartmentId: 'dept-1',
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    approvals: [pendingApproval],
    pendingApprovalInBucket: false,
    delegateAdminTabBypass: true,
  }),
);

assertThrows403(
  () =>
    assertRfpTabRecordAccess({
      tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
      actor: delegateActor,
      createdBy: 'other',
      submissionDepartmentId: 'dept-1',
      rfpStatus: RFP_STATUS.UNDER_EVALUATION,
      approvals: [pendingApproval],
      pendingApprovalInBucket: false,
      delegateAdminTabBypass: false,
    }),
  'No pending approval in your bucket',
);

assertThrows403(
  () =>
    assertRfpTabRecordAccess({
      tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
      actor,
      createdBy: 'other',
      submissionDepartmentId: 'dept-1',
      rfpStatus: RFP_STATUS.OPEN,
      approvals: [pendingApproval],
      pendingApprovalInBucket: true,
    }),
  'RFP is not pending approval',
);

assertThrows403(
  () =>
    assertRfpTabRecordAccess({
      tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
      actor,
      createdBy: 'other',
      submissionDepartmentId: 'dept-1',
      rfpStatus: RFP_STATUS.PUBLISHED,
      approvals: [pendingApproval],
      pendingApprovalInBucket: true,
    }),
  'RFP is not pending approval',
);

assert.doesNotThrow(() =>
  assertRfpTabRecordAccess({
    tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
    actor,
    createdBy: 'user-1',
    submissionDepartmentId: 'dept-1',
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    approvals: [],
  }),
);

assert.doesNotThrow(() =>
  assertRfpTabRecordAccess({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
    actor: { ...actor, isAdmin: true },
    createdBy: 'other',
    submissionDepartmentId: 'dept-1',
    rfpStatus: RFP_STATUS.OPEN,
    approvals: [],
    pendingApprovalInBucket: false,
  }),
);

const approvedPublishRow = {
  id: 'ap-approved',
  roleId: 'role-1',
  userId: 'user-1',
  delegateUserId: null,
  departmentId: 'dept-1',
  approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
  isReportingManager: false,
  esignEnabled: false,
  esignInitiatedAt: null,
  esignCompletedAt: null,
};

assertThrows403(
  () =>
    assertRfpTabRecordAccess({
      tabType: RFP_DETAIL_TAB_TYPES.APPROVED_LIST,
      actor,
      createdBy: 'other',
      submissionDepartmentId: 'dept-1',
      rfpStatus: RFP_STATUS.AWARDED,
      approvals: [pendingApproval],
    }),
  'You have not approved this RFP',
);

assert.doesNotThrow(() =>
  assertRfpTabRecordAccess({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVED_LIST,
    actor,
    createdBy: 'other',
    submissionDepartmentId: 'dept-1',
    rfpStatus: RFP_STATUS.AWARDED,
    approvals: [approvedPublishRow],
  }),
);

assert.doesNotThrow(() =>
  assertRfpTabRecordAccess({
    tabType: RFP_DETAIL_TAB_TYPES.APPROVED_LIST,
    actor,
    createdBy: 'other',
    submissionDepartmentId: 'dept-1',
    rfpStatus: RFP_STATUS.UNDER_EVALUATION,
    approvals: [],
    actorHasSubsetApproval: true,
  }),
);

console.log('tab-access.check.ts: ok');
