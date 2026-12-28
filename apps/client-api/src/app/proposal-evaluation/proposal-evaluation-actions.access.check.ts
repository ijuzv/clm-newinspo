/**
 * Run: pnpm exec tsx apps/client-api/src/app/proposal-evaluation/proposal-evaluation-actions.access.check.ts
 */
import assert from 'node:assert/strict';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { RFP_DETAIL_TAB_TYPES } from '../rfp/detail/constants/tab-types.js';
import { RFP_STATUS } from '../rfp/rfp-status.js';
import {
  assertProposalEvalActionAllowed,
  buildProposalEvalAccess,
} from './proposal-eval-access.js';
import { PROPOSAL_EVALUATION_ACTION } from './proposal-evaluation.actions.js';

const adminActor = {
  profileId: 'admin-1',
  isAdmin: true,
  roleIds: [],
  departmentIds: [],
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
};

const adminAccess = buildProposalEvalAccess({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  pending: nonFinalPending,
  actor: adminActor,
});

let blocked = false;
try {
  assertProposalEvalActionAllowed(
    PROPOSAL_EVALUATION_ACTION.COMPLETE_ALL,
    adminAccess,
  );
} catch {
  blocked = true;
}
assert.equal(blocked, true, 'admin out of bucket cannot complete evaluation');
assert.equal(adminAccess.canSkipEvaluation, true);

console.log('proposal-evaluation-actions.access.check.ts: ok');
