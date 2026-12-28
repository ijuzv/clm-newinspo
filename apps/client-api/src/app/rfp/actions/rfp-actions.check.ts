/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/actions/rfp-actions.check.ts
 */
import assert from 'node:assert/strict';
import {
  GROUP_APPROVAL_RESOLUTION,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import type { LoadedActionContext } from '../../form-actions/form-action-engine/validators/common.validation.js';
import { RFP_STATUS } from '../rfp-status.js';
import { assertRfpCompleteStepAccess } from './segments/rfp-complete-step.segment.js';
import { assertRfpCommonActionAccess } from './rfp-common.validation.js';
import { normalizeGroupResolution } from '../../form-actions/form-action-engine/validators/common.validation.js';
import { shouldAdminBypassGroupQuorum } from '../../form-actions/form-action-engine/segments/approve.segment.js';
import { isGroupQuorumMode } from '../../form-actions/form-action-engine/segments/group-resolution.js';

function ctx(input: {
  isAdmin: boolean;
  group: string | null;
  roleIds?: string[];
  inBucket?: boolean;
}): LoadedActionContext {
  return {
    form: {
      id: 'rfp-1',
      status: RFP_STATUS.PENDING_APPROVAL,
      isActive: true,
      createdBy: 'req-1',
      departmentId: 'dept-a',
    },
    approval: {
      id: 'a1',
      submissionId: 'rfp-1',
      rfpSubmissionId: 'rfp-1',
      workflowLevelId: 'wl1',
      roleId: 'role-finance',
      userId: null,
      delegateUserId: null,
      departmentId: 'dept-a',
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      isReportingManager: false,
      comments: null,
      approveCommentsRequired: false,
      approveQuestionairePopup: false,
      approveQuestionnaireFormTemplateId: null,
      rejectCommentsRequired: false,
      rejectQuestionnairePopup: false,
      rejectQuestionnaireFormTemplateId: null,
      referbackCommentsRequired: false,
      groupApprovalResolution: input.group,
      isFinalApprover: false,
      esignEnabled: false,
      esignInitiatedAt: null,
      esignCompletedAt: null,
      witnessEsignEnabled: false,
      witnessName: null,
      witnessEmail: null,
      levelOrder: 1,
    },
    actor: {
      profileId: 'user-1',
      isAdmin: input.isAdmin,
      roleIds: input.roleIds ?? ['role-other'],
      departmentIds: ['dept-a'],
      hasDelegateUserRole: false,
    },
    requestorManagers: null,
    delegationEnabled: false,
    delegationCtx: null,
    delegationAccess: {
      inBucket: input.inBucket ?? false,
      canAct: false,
      slotOwnerId: null,
      isDelegateActing: false,
    },
  };
}

assert.equal(
  normalizeGroupResolution(GROUP_APPROVAL_RESOLUTION.MAJORITY),
  GROUP_APPROVAL_RESOLUTION.MAJORITY,
);
assert.equal(isGroupQuorumMode(GROUP_APPROVAL_RESOLUTION.EVERYONE), true);
assert.equal(isGroupQuorumMode(GROUP_APPROVAL_RESOLUTION.ANYONE), false);

assert.equal(
  shouldAdminBypassGroupQuorum(
    ctx({ isAdmin: true, group: GROUP_APPROVAL_RESOLUTION.EVERYONE, inBucket: false }),
  ),
  true,
  'admin not in bucket bypasses quorum',
);
assert.equal(
  shouldAdminBypassGroupQuorum(
    ctx({
      isAdmin: true,
      group: GROUP_APPROVAL_RESOLUTION.EVERYONE,
      inBucket: true,
      roleIds: ['role-finance'],
    }),
  ),
  false,
  'admin in bucket must vote',
);

assertRfpCompleteStepAccess({
  canCompleteStep: true,
  formActive: true,
  rfpStatus: RFP_STATUS.PENDING_APPROVAL,
});

let completeThrew = false;
try {
  assertRfpCompleteStepAccess({
    canCompleteStep: true,
    formActive: true,
    rfpStatus: RFP_STATUS.PUBLISHED,
  });
} catch {
  completeThrew = true;
}
assert.equal(completeThrew, true, 'completeStep blocked unless pending approval');

assertRfpCommonActionAccess(
  ctx({
    isAdmin: true,
    group: GROUP_APPROVAL_RESOLUTION.ANYONE,
    roleIds: ['role-finance'],
  }),
);

console.log('rfp-actions.check.ts: ok');
