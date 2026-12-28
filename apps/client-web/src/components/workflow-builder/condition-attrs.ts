import type { WorkflowRule, WorkflowRuleGroup } from '@clm/workflow';

export const ATTR_DEPARTMENT = 'system.department_specific_approval';
export const ATTR_REPORTING_MANAGER = 'system.reporting_manager';

export function isFormAttr(attribute: string) {
  return attribute.startsWith('form.');
}

export function isDepartmentAttr(attribute: string) {
  return attribute === ATTR_DEPARTMENT || attribute === 'system.department';
}

export function isReportingManagerAttr(attribute: string) {
  return attribute === ATTR_REPORTING_MANAGER;
}

export function findRule(
  rules: WorkflowRule[],
  pred: (r: WorkflowRule) => boolean,
): WorkflowRule | undefined {
  return rules.find(pred);
}

export function newRuleId() {
  return `rule_${Math.random().toString(36).slice(2, 8)}`;
}

export function formRuleCount(group: WorkflowRuleGroup | undefined): number {
  return group?.rules.filter((r) => isFormAttr(r.attribute)).length ?? 0;
}
