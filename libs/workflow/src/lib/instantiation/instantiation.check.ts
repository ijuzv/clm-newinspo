/**
 * ponytail: assert-based self-check for instantiation plan.
 * Run: npx tsx libs/workflow/src/lib/instantiation/instantiation.check.ts
 * Ceiling: does not hit DB; covers match + pending/upcoming/final only.
 */
import assert from 'node:assert/strict';
import {
  BUSINESS_CONDITION_OPERATOR,
  SUBMISSION_APPROVAL_STATUS,
  WORKFLOW_LEVEL_APPROVER_TYPE,
} from '../constants/status.js';
import { buildApprovalPlan } from './approval-plan.js';
import type { WorkflowLevelInput } from './types.js';

const levels: WorkflowLevelInput[] = [
  {
    id: 'L1',
    levelOrder: 1,
    roleId: 'R1',
    approverType: WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED,
    businessLogicEnabled: false,
    options: { slaEnabled: true, slaDuration: 48, slaUnit: 'hours' },
  },
  {
    id: 'L2',
    levelOrder: 2,
    roleId: 'R2',
    approverType: WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED,
    businessLogicEnabled: true,
    conditions: [
      {
        formTemplateFieldId: 'F_AMOUNT',
        operatorType: BUSINESS_CONDITION_OPERATOR.GREATER_THAN,
        fieldValueFrom: 1000,
      },
    ],
  },
  {
    id: 'L3',
    levelOrder: 3,
    roleId: 'R3',
    approverType: WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED,
    businessLogicEnabled: true,
    delegationApproval: true,
    delegationApproverId: 'U_DELEGATE',
    conditions: [
      {
        formTemplateFieldId: 'F_AMOUNT',
        operatorType: BUSINESS_CONDITION_OPERATOR.LESS_THAN,
        fieldValueFrom: 100,
      },
    ],
  },
  {
    id: 'L4',
    levelOrder: 4,
    roleId: 'R4',
    approverType: WORKFLOW_LEVEL_APPROVER_TYPE.REPORTING_MANAGER,
    businessLogicEnabled: false,
  },
  {
    id: 'L5',
    levelOrder: 5,
    roleId: 'R5',
    approverType: WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED,
    businessLogicEnabled: true,
    conditions: [
      {
        formTemplateFieldId: 'F_AMOUNT',
        operatorType: BUSINESS_CONDITION_OPERATOR.GREATER_THAN_EQUALS,
        fieldValueFrom: 100,
      },
    ],
  },
];

// amount=200 → L1 (always), L2 fail (>1000), L3 fail (<100), L4 always, L5 pass (>=100)
const plan = buildApprovalPlan({
  levels,
  fieldValues: [{ fieldId: 'F_AMOUNT', valueNum: 200 }],
  departmentId: 'D1',
  now: new Date('2026-01-01T00:00:00.000Z'),
});

assert.equal(plan.length, 3);
assert.deepEqual(
  plan.map((r) => r.workflowLevelId),
  ['L1', 'L4', 'L5'],
);
assert.deepEqual(
  plan.map((r) => r.levelOrder),
  [1, 2, 3],
);
assert.equal(plan[0]!.approvalStatus, SUBMISSION_APPROVAL_STATUS.PENDING);
assert.equal(plan[1]!.approvalStatus, SUBMISSION_APPROVAL_STATUS.UPCOMING);
assert.equal(plan[2]!.approvalStatus, SUBMISSION_APPROVAL_STATUS.UPCOMING);
assert.equal(plan[0]!.isFinalApprover, false);
assert.equal(plan[1]!.isFinalApprover, false);
assert.equal(plan[2]!.isFinalApprover, true);
assert.equal(plan[0]!.departmentId, 'D1');
assert.equal(plan[1]!.departmentId, null); // reporting_manager
assert.equal(plan[1]!.isReportingManager, true);
assert.equal(plan[0]!.isReportingManager, false);
assert.ok(plan[0]!.slaExceedsAt);
assert.equal(plan[0]!.slaExceedsAt!.toISOString(), '2026-01-03T00:00:00.000Z');
assert.equal(plan[1]!.slaExceedsAt, null);
assert.equal(plan[2]!.slaExceedsAt, null);

const rmSkip = buildApprovalPlan({
  levels,
  fieldValues: [{ fieldId: 'F_AMOUNT', valueNum: 200 }],
  departmentId: 'D1',
  requestorManagers: { primaryManagerId: null, secondaryManagerId: null },
});
assert.deepEqual(
  rmSkip.map((r) => r.workflowLevelId),
  ['L1', 'L5'],
);
assert.deepEqual(
  rmSkip.map((r) => r.levelOrder),
  [1, 2],
);
assert.equal(rmSkip[1]!.isFinalApprover, true);

// Sparse setup slots (2,3,4) after dropping RM → dense runtime 1,2,3
const sparseSetup: WorkflowLevelInput[] = [
  {
    id: 'RM',
    levelOrder: 1,
    roleId: null,
    approverType: WORKFLOW_LEVEL_APPROVER_TYPE.REPORTING_MANAGER,
    businessLogicEnabled: false,
  },
  {
    id: 'EGM',
    levelOrder: 2,
    roleId: 'R_EGM',
    approverType: WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED,
    businessLogicEnabled: false,
  },
  {
    id: 'CFO',
    levelOrder: 3,
    roleId: 'R_CFO',
    approverType: WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED,
    businessLogicEnabled: false,
  },
  {
    id: 'CEO',
    levelOrder: 4,
    roleId: 'R_CEO',
    approverType: WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED,
    businessLogicEnabled: false,
  },
];
const sparsePlan = buildApprovalPlan({
  levels: sparseSetup,
  fieldValues: [],
  departmentId: 'D1',
  requestorManagers: { primaryManagerId: null, secondaryManagerId: null },
});
assert.deepEqual(
  sparsePlan.map((r) => r.workflowLevelId),
  ['EGM', 'CFO', 'CEO'],
);
assert.deepEqual(
  sparsePlan.map((r) => r.levelOrder),
  [1, 2, 3],
);

const withDelegate = buildApprovalPlan({
  levels: [
    {
      id: 'LD',
      levelOrder: 1,
      roleId: 'R',
      approverType: WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED,
      delegationApproval: true,
      delegationApproverId: 'U_DELEGATE',
    },
  ],
  fieldValues: [],
  departmentId: 'D1',
});
assert.equal(withDelegate[0]!.userId, null);
assert.equal(withDelegate[0]!.delegateUserId, null);
assert.equal(withDelegate[0]!.isReportingManager, false);
assert.equal(withDelegate[0]!.isFinalApprover, true);
assert.equal(
  withDelegate[0]!.approvalStatus,
  SUBMISSION_APPROVAL_STATUS.PENDING,
);

// OR (any): one of two conditions passes → include
const orPlan = buildApprovalPlan({
  levels: [
    {
      id: 'LOR',
      levelOrder: 1,
      roleId: 'R',
      approverType: WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED,
      businessLogicEnabled: true,
      conditionMatch: 'any',
      conditions: [
        {
          formTemplateFieldId: 'F_AMOUNT',
          operatorType: BUSINESS_CONDITION_OPERATOR.GREATER_THAN,
          fieldValueFrom: 1000,
        },
        {
          formTemplateFieldId: 'F_TYPE',
          operatorType: BUSINESS_CONDITION_OPERATOR.CONTAINS,
          fieldValueText: 'Deed',
        },
      ],
    },
  ],
  fieldValues: [
    { fieldId: 'F_AMOUNT', valueNum: 50 },
    { fieldId: 'F_TYPE', valueText: 'Deed of Novation' },
  ],
  departmentId: 'D1',
});
assert.equal(orPlan.length, 1);

// AND (all): same data fails amount → skip
const andPlan = buildApprovalPlan({
  levels: [
    {
      id: 'LAND',
      levelOrder: 1,
      roleId: 'R',
      approverType: WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED,
      businessLogicEnabled: true,
      conditionMatch: 'all',
      conditions: [
        {
          formTemplateFieldId: 'F_AMOUNT',
          operatorType: BUSINESS_CONDITION_OPERATOR.GREATER_THAN,
          fieldValueFrom: 1000,
        },
        {
          formTemplateFieldId: 'F_TYPE',
          operatorType: BUSINESS_CONDITION_OPERATOR.CONTAINS,
          fieldValueText: 'Deed',
        },
      ],
    },
  ],
  fieldValues: [
    { fieldId: 'F_AMOUNT', valueNum: 50 },
    { fieldId: 'F_TYPE', valueText: 'Deed of Novation' },
  ],
  departmentId: 'D1',
});
assert.equal(andPlan.length, 0);

// EGM-style AND: department code equals + budget > threshold → include
// (payload unpack must yield valueText=code, not "[object Object]")
const egmPlan = buildApprovalPlan({
  levels: [
    {
      id: 'EGM',
      levelOrder: 1,
      roleId: 'R_EGM',
      approverType: WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED,
      businessLogicEnabled: true,
      conditionMatch: 'all',
      conditions: [
        {
          formTemplateFieldId: 'F_DEPT',
          operatorType: BUSINESS_CONDITION_OPERATOR.EQUALS,
          fieldValueText: 'technology',
        },
        {
          formTemplateFieldId: 'F_BUDGET',
          operatorType: BUSINESS_CONDITION_OPERATOR.GREATER_THAN,
          fieldValueFrom: 50_000,
        },
      ],
    },
  ],
  fieldValues: [
    { fieldId: 'F_DEPT', valueText: 'technology' },
    { fieldId: 'F_BUDGET', valueNum: 700_000 },
  ],
  departmentId: 'D1',
});
assert.equal(egmPlan.length, 1);
assert.equal(egmPlan[0]!.workflowLevelId, 'EGM');

// Case-insensitive equals: condition "Technology" matches valueText "technology"
const egmCaseInsensitive = buildApprovalPlan({
  levels: [
    {
      id: 'EGM',
      levelOrder: 1,
      roleId: 'R_EGM',
      approverType: WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED,
      businessLogicEnabled: true,
      conditionMatch: 'all',
      conditions: [
        {
          formTemplateFieldId: 'F_DEPT',
          operatorType: BUSINESS_CONDITION_OPERATOR.EQUALS,
          fieldValueText: 'Technology',
        },
        {
          formTemplateFieldId: 'F_BUDGET',
          operatorType: BUSINESS_CONDITION_OPERATOR.GREATER_THAN,
          fieldValueFrom: 50_000,
        },
      ],
    },
  ],
  fieldValues: [
    { fieldId: 'F_DEPT', valueText: 'technology' },
    { fieldId: 'F_BUDGET', valueNum: 700_000 },
  ],
  departmentId: 'D1',
});
assert.equal(egmCaseInsensitive.length, 1);
assert.equal(egmCaseInsensitive[0]!.workflowLevelId, 'EGM');

// Lookup stringify bug would leave valueText as "[object Object]" → skip
const egmBrokenLookup = buildApprovalPlan({
  levels: [
    {
      id: 'EGM',
      levelOrder: 1,
      roleId: 'R_EGM',
      approverType: WORKFLOW_LEVEL_APPROVER_TYPE.DEPARTMENT_BASED,
      businessLogicEnabled: true,
      conditionMatch: 'all',
      conditions: [
        {
          formTemplateFieldId: 'F_DEPT',
          operatorType: BUSINESS_CONDITION_OPERATOR.EQUALS,
          fieldValueText: 'technology',
        },
        {
          formTemplateFieldId: 'F_BUDGET',
          operatorType: BUSINESS_CONDITION_OPERATOR.GREATER_THAN,
          fieldValueFrom: 50_000,
        },
      ],
    },
  ],
  fieldValues: [
    { fieldId: 'F_DEPT', valueText: '[object Object]' },
    { fieldId: 'F_BUDGET', valueNum: 700_000 },
  ],
  departmentId: 'D1',
});
assert.equal(egmBrokenLookup.length, 0);

console.log('instantiation.check.ts: ok');
