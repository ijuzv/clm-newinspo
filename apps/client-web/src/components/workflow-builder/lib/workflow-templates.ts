import {
  createRuleGroup,
  createStepId,
  defaultMetadataStep,
  defaultMetadataWorkflow,
  syncStepActionCompileFields,
  type MetadataWorkflow,
  type MetadataWorkflowStep,
  type WorkflowRule,
  type WorkflowRuleGroup,
} from '@clm/workflow';

export const MSA_WORKFLOW_TEMPLATE_ID = 'msa-approval';

export const MSA_WORKFLOW_TEMPLATE_META = {
  id: MSA_WORKFLOW_TEMPLATE_ID,
  name: 'MSA approval (6 stages)',
  description:
    'Reporting manager → Legal → EGM → Finance → CFO → CEO. Conditions align with the MSA form starter approval type and OMR contract value fields.',
} as const;

const DEED = 'Deed of Novation';
const VALUE = 'form.contract_value_omr';
const APPROVAL_TYPE = 'form.approval_type';
const ATTR_REPORTING_MANAGER = 'system.reporting_manager';
const MSA_FORM_FIELD_KEYS = new Set([
  'owning_department',
  'approval_type',
  'contract_tenure',
  'effective_date',
  'billing_frequency',
  'contract_value_usd',
  'contract_value_omr',
  'payment_terms',
]);
const PERSISTABLE_OPERATORS = new Set<WorkflowRule['operator']>([
  'equals',
  'greater_than',
  'greater_than_or_equal',
  'less_than',
  'less_than_or_equal',
]);

function rule(
  attribute: string,
  operator: WorkflowRule['operator'],
  value?: unknown,
): WorkflowRule {
  return {
    id: `rule_${Math.random().toString(36).slice(2, 10)}`,
    attribute,
    operator,
    value,
  };
}

function formCondition(
  attribute: string,
  operator: WorkflowRule['operator'],
  value: unknown,
): WorkflowRuleGroup {
  return createRuleGroup({
    match: 'all',
    rules: [rule(attribute, operator, value)],
  });
}

function reportingManagerScope(): WorkflowRuleGroup {
  return createRuleGroup({
    match: 'all',
    rules: [rule(ATTR_REPORTING_MANAGER, 'equals', '1')],
  });
}

function valueThreshold(min: number): WorkflowRuleGroup {
  return formCondition(VALUE, 'greater_than_or_equal', min);
}

function step(
  partial: Partial<MetadataWorkflowStep> &
    Pick<MetadataWorkflowStep, 'sequence' | 'name'>,
): MetadataWorkflowStep {
  return syncStepActionCompileFields(
    defaultMetadataStep({
      id: createStepId(),
      ...partial,
    }),
  );
}

/**
 * 6-stage MSA workflow aligned to current designer:
 * Role (+ optional RM/dept scope) → form Conditions → Action defaults → Notifications.
 * Manager → Legal → EGM (novation) → Finance (≥20k) → CFO (≥100k) → CEO (≥250k).
 * Conditions stay flat because the relational workflow schema persists AND rows only.
 */
export function createMsaWorkflowTemplate(): MetadataWorkflow {
  const base = defaultMetadataWorkflow();
  return {
    ...base,
    duplicatePolicy: 'keep_first',
    steps: [
      step({
        sequence: 1,
        name: 'Reporting manager',
        approverType: 'role',
        approverConfig: {
          roleCode: 'reporting_manager',
          resolutionMode: 'single_approver',
        },
        includeWhen: reportingManagerScope(),
      }),
      step({
        sequence: 2,
        name: 'Legal',
        approverType: 'role',
        approverConfig: { roleCode: 'legal', resolutionMode: 'any_from_role' },
      }),
      step({
        sequence: 3,
        name: 'Executive General Manager',
        approverType: 'role',
        approverConfig: {
          roleCode: 'egm',
          resolutionMode: 'single_approver',
        },
        includeWhen: formCondition(APPROVAL_TYPE, 'equals', DEED),
      }),
      step({
        sequence: 4,
        name: 'Finance',
        approverType: 'role',
        approverConfig: {
          roleCode: 'finance',
          resolutionMode: 'any_from_role',
        },
        includeWhen: valueThreshold(20_000),
      }),
      step({
        sequence: 5,
        name: 'CFO',
        approverType: 'role',
        approverConfig: { roleCode: 'cfo', resolutionMode: 'single_approver' },
        includeWhen: valueThreshold(100_000),
      }),
      step({
        sequence: 6,
        name: 'CEO',
        approverType: 'role',
        approverConfig: { roleCode: 'ceo', resolutionMode: 'single_approver' },
        includeWhen: valueThreshold(250_000),
        finalPosition: 'move_to_end',
      }),
    ],
  };
}

/** ponytail: guard — starter must match fields and operators persisted by the MSA form flow. */
if (import.meta.env?.DEV) {
  const sample = createMsaWorkflowTemplate();
  const first = sample.steps[0]!;
  const formRules = sample.steps.flatMap(
    (starterStep) =>
      starterStep.includeWhen?.rules.filter((candidate) =>
        candidate.attribute.startsWith('form.'),
      ) ?? [],
  );
  console.assert(
    sample.steps.length === 6 &&
      first.approverType === 'role' &&
      first.approverConfig.roleCode === 'reporting_manager' &&
      first.action?.reject?.endEntireFlow === true &&
      first.action?.reject?.commentsRequired === true &&
      first.action?.referback?.enabled === true &&
      first.automation?.notifyTargets?.includes('requestor') &&
      first.includeWhen?.rules.some(
        (r) => r.attribute === ATTR_REPORTING_MANAGER,
      ) &&
      sample.steps.some((s) => s.approverConfig.roleCode === 'legal') &&
      sample.steps.some((s) => s.approverConfig.roleCode === 'ceo') &&
      formRules.length === 4 &&
      formRules.every(
        (candidate) =>
          MSA_FORM_FIELD_KEYS.has(candidate.attribute.replace(/^form\./, '')) &&
          PERSISTABLE_OPERATORS.has(candidate.operator),
      ) &&
      sample.steps.every(
        (starterStep) => !starterStep.includeWhen?.groups?.length,
      ),
    'MSA workflow starter drifted',
  );
  const synced = syncStepActionCompileFields(first);
  console.assert(
    synced.stopOnReject === true &&
      synced.rejectPolicy?.behavior === 'end_workflow',
    'syncStepActionCompileFields drifted',
  );
}
