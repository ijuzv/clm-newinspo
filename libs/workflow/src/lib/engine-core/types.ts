export type RuleOperator =
  | 'equals'
  | 'not_equals'
  | 'greater_than'
  | 'greater_than_or_equal'
  | 'less_than'
  | 'less_than_or_equal'
  | 'in'
  | 'not_in'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'ends_with'
  | 'true'
  | 'false'
  | 'exists'
  | 'missing'
  | 'before'
  | 'after'
  | 'between'
  | 'formula';

export type LogicalGroup = 'all' | 'any';

export interface WorkflowRule {
  id: string;
  attribute: string;
  operator: RuleOperator;
  value?: unknown;
  values?: unknown[];
  formula?: string;
}

export interface WorkflowRuleGroup {
  id: string;
  match: LogicalGroup;
  rules: WorkflowRule[];
  groups?: WorkflowRuleGroup[];
}

export type WorkflowContext = Record<string, unknown>;

export function createRuleGroup(
  partial?: Partial<WorkflowRuleGroup>,
): WorkflowRuleGroup {
  return {
    id: partial?.id ?? `rgroup_${Math.random().toString(36).slice(2, 10)}`,
    match: partial?.match ?? 'all',
    rules: partial?.rules ?? [],
    groups: partial?.groups,
  };
}
