import type { WorkflowContext } from '../engine-core/types.js';
import type {
  ApprovalFlowStep,
  AssigneeConfig,
} from '../workflow-step-builder.js';
import {
  defaultMetadataStep,
  type ApproverConfig,
  type ApproverType,
  type MetadataWorkflowStep,
} from './types.js';

export function approverConfigToAssignee(
  step: MetadataWorkflowStep,
  context: WorkflowContext = {},
): AssigneeConfig {
  const config = step.approverConfig;
  switch (step.approverType) {
    case 'manager_hierarchy':
      return { type: 'manager', hierarchyLevel: config.hierarchyLevel ?? 1 };
    case 'specific_user':
      return { type: 'user', userId: config.userId };
    case 'role':
      return { type: 'role', roleCode: config.roleCode };
    case 'group':
      return { type: 'group', groupCode: config.groupCode };
    case 'dynamic_user_field': {
      const fieldId = config.userFieldId ?? '';
      const userId = String(context[`form.${fieldId}`] ?? '');
      return userId
        ? { type: 'user', userId }
        : { type: 'form_field', fieldId };
    }
    case 'department_role':
      return {
        type: 'department_role',
        roleCode: config.roleCode,
        departmentId: config.departmentId,
        departmentSource:
          config.departmentSource === 'requester' ? 'submitter' : 'fixed',
      };
    default:
      return { type: 'manager', hierarchyLevel: 1 };
  }
}

export function approverSummary(step: MetadataWorkflowStep): string {
  const c = step.approverConfig;
  switch (step.approverType) {
    case 'manager_hierarchy':
      return `Manager (level ${c.hierarchyLevel ?? 1})`;
    case 'specific_user':
      return c.userId ? `User ${c.userId}` : 'Specific user';
    case 'role':
      return c.roleCode ? `Role: ${c.roleCode}` : 'Role';
    case 'group':
      return c.groupCode ? `Group: ${c.groupCode}` : 'Group';
    default:
      return step.name;
  }
}

export function approvalFlowStepToMetadataStep(
  step: ApprovalFlowStep,
  sequence: number,
): MetadataWorkflowStep {
  const a = step.assignee;
  let approverType: ApproverType = 'manager_hierarchy';
  let approverConfig: ApproverConfig = {};

  switch (a.type) {
    case 'manager':
      approverType = 'manager_hierarchy';
      approverConfig = { hierarchyLevel: a.hierarchyLevel ?? 1 };
      break;
    case 'user':
      approverType = 'specific_user';
      approverConfig = { userId: a.userId };
      break;
    case 'role':
      approverType = 'role';
      approverConfig = { roleCode: a.roleCode };
      break;
    case 'group':
      approverType = 'group';
      approverConfig = { groupCode: a.groupCode };
      break;
    default:
      break;
  }

  return defaultMetadataStep({
    id: step.id,
    sequence,
    name: step.label,
    approverType,
    approverConfig,
    slaHours: step.slaHours,
  });
}
