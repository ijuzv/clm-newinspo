/**
 * Runnable check for admin group-quorum bypass decision.
 * Run: npx tsx apps/client-api/src/app/form-actions/form-action-engine/segments/approve.segment.check.ts
 */
import { GROUP_APPROVAL_RESOLUTION, SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { shouldAdminBypassGroupQuorum } from './approve.segment.js';
import type { LoadedActionContext } from '../validators/common.validation.js';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

const baseApproval = {
  id: 'a1',
  submissionId: 'f1',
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
  groupApprovalResolution: GROUP_APPROVAL_RESOLUTION.EVERYONE,
  isFinalApprover: false,
  esignEnabled: false,
  esignInitiatedAt: null,
  esignCompletedAt: null,
  witnessEsignEnabled: false,
  witnessName: null,
  witnessEmail: null,
  levelOrder: 1,
};

function ctx(input: {
  isAdmin: boolean;
  roleIds: string[];
  departmentIds: string[];
}): LoadedActionContext {
  return {
    form: {
      id: 'f1',
      status: 'pending',
      isActive: true,
      createdBy: 'req-1',
      departmentId: 'dept-a',
    },
    approval: baseApproval,
    actor: {
      profileId: 'admin-1',
      isAdmin: input.isAdmin,
      roleIds: input.roleIds,
      departmentIds: input.departmentIds,
      hasDelegateUserRole: false,
    },
    requestorManagers: null,
    delegationEnabled: false,
    delegationCtx: null,
    delegationAccess: {
      inBucket: false,
      canAct: false,
      slotOwnerId: null,
      isDelegateActing: false,
    },
  };
}

assert(
  !shouldAdminBypassGroupQuorum(
    ctx({ isAdmin: false, roleIds: ['role-finance'], departmentIds: ['dept-a'] }),
  ),
  'non-admin never bypasses',
);

assert(
  shouldAdminBypassGroupQuorum(
    ctx({ isAdmin: true, roleIds: [], departmentIds: [] }),
  ),
  'admin-only bypasses group quorum',
);

assert(
  shouldAdminBypassGroupQuorum(
    ctx({ isAdmin: true, roleIds: ['role-legal'], departmentIds: ['dept-b'] }),
  ),
  'admin + non-matching role/dept bypasses',
);

assert(
  !shouldAdminBypassGroupQuorum(
    ctx({ isAdmin: true, roleIds: ['role-finance'], departmentIds: ['dept-a'] }),
  ),
  'admin + matching role/dept uses subset quorum',
);

console.log('approve.segment.check: ok');
