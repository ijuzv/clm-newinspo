/**
 * ponytail: approver scope → submissionApprovals snapshot at instantiate.
 * Run: npx tsx libs/workflow/src/lib/instantiation/approver-scope.check.ts
 */
import assert from 'node:assert/strict';
import {
  SUBMISSION_APPROVAL_STATUS,
  WORKFLOW_LEVEL_APPROVER_TYPE,
} from '../constants/status.js';
import { buildApprovalPlan } from './approval-plan.js';
import type { WorkflowLevelInput } from './types.js';

const baseLevel = (
  approverType: string,
  id: string,
): WorkflowLevelInput => ({
  id,
  levelOrder: 1,
  roleId: 'R1',
  approverType,
  businessLogicEnabled: false,
});

const deptId = 'DEPT-INSURANCE';

const rolePlan = buildApprovalPlan({
  levels: [baseLevel(WORKFLOW_LEVEL_APPROVER_TYPE.ROLE_BASED, 'L_ROLE')],
  fieldValues: [],
  departmentId: deptId,
});
assert.equal(rolePlan.length, 1);
assert.equal(rolePlan[0]!.departmentId, null);
assert.equal(rolePlan[0]!.isReportingManager, false);

const deptPlan = buildApprovalPlan({
  levels: [
    baseLevel(WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED, 'L_DEPT'),
  ],
  fieldValues: [],
  departmentId: deptId,
});
assert.equal(deptPlan[0]!.departmentId, deptId);
assert.equal(deptPlan[0]!.isReportingManager, false);

const rmPlan = buildApprovalPlan({
  levels: [baseLevel(WORKFLOW_LEVEL_APPROVER_TYPE.REPORTING_MANAGER, 'L_RM')],
  fieldValues: [],
  departmentId: deptId,
  requestorManagers: {
    primaryManagerId: 'mgr-1',
    secondaryManagerId: null,
  },
});
assert.equal(rmPlan[0]!.departmentId, null);
assert.equal(rmPlan[0]!.isReportingManager, true);
assert.equal(rmPlan[0]!.approvalStatus, SUBMISSION_APPROVAL_STATUS.PENDING);

console.log('approver-scope.check: ok');
