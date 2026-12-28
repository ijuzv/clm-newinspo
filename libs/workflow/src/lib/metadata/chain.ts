import { evaluateRuleGroup } from '../engine-core/rules.js';
import type {
  WorkflowContext,
  WorkflowRule,
  WorkflowRuleGroup,
} from '../engine-core/types.js';
import type {
  DuplicatePolicy,
  MetadataWorkflow,
  MetadataWorkflowStep,
} from './types.js';

/** Role-scope flags stored on includeWhen — they configure assignee routing, not path inclusion. */
const ROLE_SCOPE_ATTRIBUTES = new Set([
  'system.reporting_manager',
  'system.department_specific_approval',
  'system.department',
]);

function isPathInclusionRule(rule: WorkflowRule): boolean {
  return !!rule.attribute?.trim() && !ROLE_SCOPE_ATTRIBUTES.has(rule.attribute);
}

function evaluateGroup(
  group: WorkflowRuleGroup,
  context: WorkflowContext,
): boolean {
  const configured = group.rules.filter(isPathInclusionRule);
  const ruleResults = configured.map((rule: WorkflowRule) =>
    evaluateRuleGroup({ id: 'tmp', match: 'all', rules: [rule] }, context),
  );
  const nested = (group.groups ?? []).map((g) => evaluateGroup(g, context));
  const results = [...ruleResults, ...nested];
  if (!results.length) return true;
  return group.match === 'any' ? results.some(Boolean) : results.every(Boolean);
}

export function stepMatchesRules(
  step: MetadataWorkflowStep,
  context: WorkflowContext,
): boolean {
  if (!step.enabled) return false;
  if (!step.includeWhen?.rules.length && !step.includeWhen?.groups?.length) {
    return true;
  }
  return evaluateGroup(step.includeWhen, context);
}

function assigneeKey(
  step: MetadataWorkflowStep,
  context: WorkflowContext,
): string {
  const c = step.approverConfig;
  switch (step.approverType) {
    case 'specific_user':
      return `user:${c.userId ?? ''}`;
    case 'dynamic_user_field':
      return `user:${context[`form.${c.userFieldId}`] ?? ''}`;
    case 'role':
      return `role:${c.roleCode ?? ''}`;
    case 'group':
      return `group:${c.groupCode ?? ''}`;
    case 'manager_hierarchy':
      return `manager:${c.hierarchyLevel ?? 1}`;
    default:
      return step.id;
  }
}

export function applyDuplicatePolicy(
  steps: MetadataWorkflowStep[],
  policy: DuplicatePolicy,
  context: WorkflowContext,
): MetadataWorkflowStep[] {
  if (policy === 'merge') return steps;
  const seen = new Set<string>();
  return steps.filter((step) => {
    const key = assigneeKey(step, context);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function applyFinalPositionSort(
  steps: MetadataWorkflowStep[],
): MetadataWorkflowStep[] {
  const byPriority = (a: MetadataWorkflowStep, b: MetadataWorkflowStep) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.sequence - b.sequence;
  };
  const natural = steps.filter(
    (s) => !s.finalPosition || s.finalPosition === 'default',
  );
  const fixed = steps.filter((s) => s.finalPosition === 'fixed');
  const moveToEnd = steps.filter((s) => s.finalPosition === 'move_to_end');
  return [
    ...natural.sort(byPriority),
    ...fixed.sort(byPriority),
    ...moveToEnd.sort(byPriority),
  ];
}

export function generateActiveSteps(
  workflow: MetadataWorkflow,
  context: WorkflowContext,
): MetadataWorkflowStep[] {
  const enabled = workflow.steps.filter((s) => s.enabled);
  const matched = enabled.filter((s) => stepMatchesRules(s, context));
  const sorted = applyFinalPositionSort(matched);
  return applyDuplicatePolicy(sorted, workflow.duplicatePolicy, context);
}

export function generateConfiguredSteps(
  workflow: MetadataWorkflow,
): MetadataWorkflowStep[] {
  return applyFinalPositionSort(workflow.steps.filter((s) => s.enabled));
}

export function describeConfiguredPath(
  workflow: MetadataWorkflow,
  summarize: (step: MetadataWorkflowStep) => string,
): string {
  const steps = workflow.steps.filter((s) => s.enabled);
  if (!steps.length) return 'Submit → Complete';
  return ['Submit', ...steps.map(summarize), 'Complete'].join(' → ');
}

export function describeApprovalPath(
  workflow: MetadataWorkflow,
  context: WorkflowContext,
  summarize: (step: MetadataWorkflowStep) => string,
): string {
  const steps = generateActiveSteps(workflow, context);
  if (!steps.length) return 'Submit → Complete';
  return ['Submit', ...steps.map(summarize), 'Complete'].join(' → ');
}
