/**
 * ponytail: assert-based check for RM bucket + skip helpers.
 * Run: npx tsx apps/client-api/src/app/form-detail/tab-access/tab-access.check.ts
 */
import assert from 'node:assert/strict';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { CONTRACT_DETAIL_TAB_TYPES } from '../constants/tab-types.js';
import {
  actorIsRequestorManager,
  assertTabRecordAccess,
  isApprovalInActorBucket,
} from './tab-access.js';

const actor = {
  profileId: 'MGR',
  isAdmin: false,
  roleIds: [],
  departmentIds: [],
};

assert.equal(
  actorIsRequestorManager(actor, {
    primaryManagerId: 'MGR',
    secondaryManagerId: null,
  }),
  true,
);

const rmRow = {
  id: 'a1',
  roleId: null,
  userId: null,
  delegateUserId: null,
  departmentId: null,
  approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
  isReportingManager: true,
  esignEnabled: false,
  esignInitiatedAt: null,
  esignCompletedAt: null,
};

assert.equal(
  isApprovalInActorBucket(rmRow, actor, {
    primaryManagerId: 'MGR',
    secondaryManagerId: null,
  }),
  true,
);

assert.equal(
  isApprovalInActorBucket(rmRow, actor, {
    primaryManagerId: 'OTHER',
    secondaryManagerId: null,
  }),
  false,
);

const approvedListBase = {
  tabType: CONTRACT_DETAIL_TAB_TYPES.MY_APPROVED_LIST,
  actor,
  createdBy: 'OTHER',
  submissionDepartmentId: null,
  formStatus: 'approved',
  approvals: [] as typeof rmRow[],
};

assert.doesNotThrow(() =>
  assertTabRecordAccess({
    ...approvedListBase,
    actorHasSubsetApproval: true,
  }),
);

assert.throws(
  () =>
    assertTabRecordAccess({
      ...approvedListBase,
      actorHasSubsetApproval: false,
    }),
  (err: unknown) =>
    err instanceof Error && err.message === 'You have not approved this form',
);

const esignActor = {
  profileId: 'SIGNER',
  isAdmin: false,
  roleIds: [],
  departmentIds: [],
};

assert.doesNotThrow(() =>
  assertTabRecordAccess({
    tabType: CONTRACT_DETAIL_TAB_TYPES.ESIGN_APPROVALS,
    actor: esignActor,
    createdBy: 'OTHER',
    submissionDepartmentId: null,
    formStatus: 'esign-initiated',
    hasStuckEsign: true,
    actorHasEsignInvolvement: true,
    approvals: [
      {
        ...rmRow,
        userId: 'SIGNER',
        approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
        isReportingManager: false,
      },
    ],
  }),
);

assert.throws(
  () =>
    assertTabRecordAccess({
      tabType: CONTRACT_DETAIL_TAB_TYPES.ESIGN_APPROVALS,
      actor: esignActor,
      createdBy: 'OTHER',
      submissionDepartmentId: null,
      formStatus: 'esign-initiated',
      hasStuckEsign: true,
      actorHasEsignInvolvement: false,
      approvals: [
        {
          ...rmRow,
          userId: 'OTHER',
          approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
          isReportingManager: false,
        },
      ],
    }),
  (err: unknown) =>
    err instanceof Error && err.message === 'You have not approved this form',
);

const delegateActor = {
  profileId: 'DELEGATE',
  isAdmin: false,
  roleIds: [],
  departmentIds: [],
  hasDelegateUserRole: true,
};

assert.doesNotThrow(() =>
  assertTabRecordAccess({
    tabType: CONTRACT_DETAIL_TAB_TYPES.MY_APPROVALS,
    actor: delegateActor,
    createdBy: 'OTHER',
    submissionDepartmentId: null,
    formStatus: 'pending',
    approvals: [rmRow],
    pendingApprovalInBucket: false,
    delegateAdminTabBypass: true,
  }),
);

assert.throws(
  () =>
    assertTabRecordAccess({
      tabType: CONTRACT_DETAIL_TAB_TYPES.MY_APPROVALS,
      actor: delegateActor,
      createdBy: 'OTHER',
      submissionDepartmentId: null,
      formStatus: 'pending',
      approvals: [rmRow],
      pendingApprovalInBucket: false,
      delegateAdminTabBypass: false,
    }),
  (err: unknown) =>
    err instanceof Error &&
    err.message === 'No pending approval in your bucket',
);

console.log('tab-access.check.ts: ok');
