import type {
  MetadataWorkflowStep,
  WorkflowRule,
  WorkflowRuleGroup,
} from '@clm/workflow';
import {
  buildPreviewContext,
  evaluateRule,
  stepMatchesRules,
} from '@clm/workflow';
import type { FormField } from '../../../features/form-builder/lib/form-types.js';
import type { WorkflowDirectory } from '../../../lib/workflow-setups-api.js';

export type PreviewQuestionnaire = { id: string; title: string };

export type PreviewRule = {
  id: string;
  field: string;
  operator: string;
  value?: string;
  actual?: string;
  passed?: boolean;
};

export type PreviewRuleGroup = {
  id: string;
  match: 'all' | 'any';
  rules: PreviewRule[];
  groups: PreviewRuleGroup[];
};

export type StepConditionExplanation = {
  included: boolean;
  reason: 'disabled' | 'always' | 'matched' | 'unmatched';
  match: 'all' | 'any';
  rules: PreviewRule[];
  failed: PreviewRule[];
  summary: string;
};

const OPERATOR_LABELS: Record<string, string> = {
  equals: 'Equals',
  not_equals: 'Does not equal',
  greater_than: 'Greater than',
  greater_than_or_equal: 'Greater than or equal',
  less_than: 'Less than',
  less_than_or_equal: 'Less than or equal',
  in: 'Is one of',
  not_in: 'Is not one of',
  contains: 'Contains',
  not_contains: 'Does not contain',
  starts_with: 'Starts with',
  ends_with: 'Ends with',
  true: 'Is true',
  false: 'Is false',
  exists: 'Has a value',
  missing: 'Has no value',
  before: 'Before',
  after: 'After',
  between: 'Between',
  formula: 'Matches formula',
};

function humanize(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function displayValue(rule: WorkflowRule): string | undefined {
  if (['exists', 'missing', 'true', 'false'].includes(rule.operator)) {
    return undefined;
  }
  if (rule.formula) return rule.formula;
  if (rule.values?.length) return rule.values.map(String).join(', ');
  if (rule.value == null || rule.value === '') return 'Not set';
  if (Array.isArray(rule.value)) return rule.value.map(String).join(', ');
  return String(rule.value);
}

function formatActual(value: unknown): string {
  if (value === undefined || value === null || value === '') return 'empty';
  if (typeof value === 'object' && value !== null && 'amount' in value) {
    return String((value as { amount: unknown }).amount);
  }
  if (Array.isArray(value)) return value.map(String).join(', ');
  return String(value);
}

function fieldLabel(attribute: string, formFields: FormField[]): string {
  if (attribute.startsWith('form.')) {
    const fieldKey = attribute.slice('form.'.length);
    const field = formFields.find(
      (candidate) => candidate.fieldKey === fieldKey,
    );
    return field?.label ? `${field.label} (${fieldKey})` : fieldKey;
  }
  if (attribute === 'system.department_specific_approval') {
    return 'Department scope';
  }
  if (attribute === 'system.reporting_manager') return 'Reporting manager';
  return humanize(attribute.replace(/^system\./, ''));
}

function isFormRule(rule: WorkflowRule): boolean {
  return rule.attribute.startsWith('form.');
}

function toPreviewRule(
  rule: WorkflowRule,
  formFields: FormField[],
  actual?: string,
  passed?: boolean,
): PreviewRule {
  return {
    id: rule.id,
    field: fieldLabel(rule.attribute, formFields),
    operator: OPERATOR_LABELS[rule.operator] ?? humanize(rule.operator),
    value: displayValue(rule),
    actual,
    passed,
  };
}

export function describeRuleGroup(
  group: WorkflowRuleGroup | undefined,
  formFields: FormField[],
): PreviewRuleGroup {
  return {
    id: group?.id ?? 'conditions',
    match: group?.match ?? 'all',
    rules: (group?.rules ?? [])
      .filter(isFormRule)
      .map((rule) => toPreviewRule(rule, formFields)),
    groups: (group?.groups ?? []).map((child) =>
      describeRuleGroup(child, formFields),
    ),
  };
}

/** Explain why a step is included/excluded against sample form values. */
export function explainStepConditions(
  step: MetadataWorkflowStep,
  formFields: FormField[],
  samplePayload: Record<string, unknown>,
): StepConditionExplanation {
  const match = step.includeWhen?.match ?? 'all';
  if (!step.enabled) {
    return {
      included: false,
      reason: 'disabled',
      match,
      rules: [],
      failed: [],
      summary: 'Step is disabled, so it is skipped.',
    };
  }

  const formRules = (step.includeWhen?.rules ?? []).filter(isFormRule);
  if (!formRules.length && !(step.includeWhen?.groups?.length ?? 0)) {
    return {
      included: true,
      reason: 'always',
      match,
      rules: [],
      failed: [],
      summary: 'No form conditions — step always runs.',
    };
  }

  const context = buildPreviewContext(samplePayload);
  const rules = formRules.map((rule) => {
    const passed = evaluateRule(rule, context);
    return toPreviewRule(
      rule,
      formFields,
      formatActual(context[rule.attribute]),
      passed,
    );
  });
  const failed = rules.filter((rule) => rule.passed === false);
  const included = stepMatchesRules(step, context);

  if (included) {
    return {
      included: true,
      reason: 'matched',
      match,
      rules,
      failed: [],
      summary:
        match === 'any'
          ? 'Included — at least one condition matched the sample values.'
          : 'Included — all conditions matched the sample values.',
    };
  }

  const unmet =
    failed.length > 0
      ? failed
          .map(
            (rule) =>
              `${rule.field} ${rule.operator}${rule.value ? ` ${rule.value}` : ''} (sample: ${rule.actual ?? 'empty'})`,
          )
          .join('; ')
      : 'sample values did not satisfy the condition group';

  return {
    included: false,
    reason: 'unmatched',
    match,
    rules,
    failed,
    summary:
      match === 'any'
        ? `Not included — none of the conditions matched. Unmet: ${unmet}`
        : `Not included — every condition must match (AND). Unmet: ${unmet}`,
  };
}

function allRules(group: WorkflowRuleGroup | undefined): WorkflowRule[] {
  if (!group) return [];
  return [
    ...group.rules,
    ...(group.groups ?? []).flatMap((child) => allRules(child)),
  ];
}

function questionnaireTitle(
  id: string | undefined,
  questionnaires: PreviewQuestionnaire[],
): string {
  if (!id) return 'Not selected';
  return questionnaires.find((form) => form.id === id)?.title ?? id;
}

export function buildStepSegmentDetails(
  step: MetadataWorkflowStep,
  directory: WorkflowDirectory,
  questionnaires: PreviewQuestionnaire[],
  labels?: { approve: string; reject: string; referback: string },
) {
  const matchedRole = directory.roles.find(
    (candidate) =>
      candidate.code === step.approverConfig.roleCode ||
      candidate.id === step.approverConfig.roleId,
  );
  const role = matchedRole?.label ?? step.approverConfig.roleCode;
  const roleCode =
    matchedRole?.code ??
    (matchedRole?.label === step.approverConfig.roleCode
      ? undefined
      : step.approverConfig.roleCode);
  const rules = allRules(step.includeWhen);
  const departmentScope = rules.some(
    (rule) =>
      rule.attribute === 'system.department_specific_approval' ||
      rule.attribute === 'system.department',
  );
  const reportingManager = rules.find(
    (rule) => rule.attribute === 'system.reporting_manager',
  );
  const approve = step.action?.approve;
  const reject = step.action?.reject;
  const referback = step.action?.referback;
  const notifyTargets = step.automation?.notifyTargets ?? [];
  const approveLabel = labels?.approve ?? 'Approve';
  const rejectLabel = labels?.reject ?? 'Reject';
  const referbackLabel = labels?.referback ?? 'Refer back';

  return {
    role: [
      `Approver: ${role || 'Not selected'}${roleCode && roleCode !== role ? ` (${roleCode})` : ''}`,
      `Type: ${humanize(step.approverType)}`,
      `Resolution: ${humanize(step.approverConfig.resolutionMode ?? 'single_approver')}`,
      departmentScope ? 'Scope: Requester department' : 'Scope: Any department',
      reportingManager
        ? `Reporting manager: Level ${reportingManager.value ?? 1}`
        : 'Reporting manager: Not required',
    ],
    action: [
      step.action?.delegation?.enabled ? 'Delegation: On' : 'Delegation: Off',
      approve?.slaEnabled
        ? `SLA: ${approve.slaDuration ?? approve.slaHours ?? 'Not set'} ${approve.slaUnit ?? 'hours'}; ${humanize(approve.onSlaMiss ?? 'auto_approve')} on miss`
        : 'SLA: Off',
      `Group decision: ${humanize(approve?.groupApprover ?? 'anyone')}`,
      `${approveLabel}: comments ${approve?.commentsRequired ? 'required' : 'optional'}; questionnaire ${
        approve?.questionnaireRequired
          ? questionnaireTitle(approve.questionnaireFormId, questionnaires)
          : 'off'
      }`,
      `${rejectLabel}: ${reject?.endEntireFlow === false ? 'continue workflow' : 'end workflow'}; comments ${
        reject?.commentsRequired ? 'required' : 'optional'
      }; questionnaire ${
        reject?.questionnaireRequired
          ? questionnaireTitle(reject.questionnaireFormId, questionnaires)
          : 'off'
      }`,
      referback?.enabled
        ? `${referbackLabel}: ${humanize(referback.resumeMode ?? 'resume')}; comments ${
            referback.commentsRequired ? 'required' : 'optional'
          }`
        : `${referbackLabel}: Off`,
    ],
    delivery: [
      notifyTargets.length
        ? `Notifications: ${notifyTargets
            .map((target) =>
              target === 'requestor' ? 'Requestor' : 'Next-level approvers',
            )
            .join(', ')}`
        : 'Notifications: Off',
      step.automation?.digitalSign
        ? `E-sign: On; witness ${step.automation.witness ? 'required' : 'not required'}`
        : 'E-sign: Off',
    ],
  };
}
