/**
 * ponytail: focused self-check for nested preview rules and segment details.
 * Run: pnpm exec tsx apps/client-web/src/components/workflow-builder/lib/workflow-preview-summary.check.ts
 */
import type { MetadataWorkflowStep, WorkflowRuleGroup } from '@clm/workflow';
import {
  buildStepSegmentDetails,
  describeRuleGroup,
  explainStepConditions,
} from './workflow-preview-summary.js';

const nested: WorkflowRuleGroup = {
  id: 'root',
  match: 'all',
  rules: [
    {
      id: 'amount',
      attribute: 'form.contract_value',
      operator: 'greater_than',
      value: 1000,
    },
  ],
  groups: [
    {
      id: 'dates',
      match: 'any',
      rules: [
        {
          id: 'effective-date',
          attribute: 'form.effective_date',
          operator: 'missing',
        },
      ],
    },
  ],
};

const described = describeRuleGroup(nested, [
  {
    id: 'field-1',
    type: 'currency',
    label: 'Contract value',
    fieldKey: 'contract_value',
  },
]);

console.assert(
  described.rules[0]?.field === 'Contract value (contract_value)' &&
    described.rules[0]?.value === '1000' &&
    described.groups[0]?.match === 'any' &&
    described.groups[0]?.rules[0]?.operator === 'Has no value',
  'Nested condition preview lost rule details',
);

const step = {
  id: 'step-1',
  sequence: 1,
  name: 'Legal approval',
  approverType: 'role',
  approverConfig: { roleCode: 'LEGAL' },
  priority: 1,
  stopOnReject: true,
  enabled: true,
  includeWhen: {
    id: 'root',
    match: 'all',
    rules: [
      {
        id: 'amount',
        attribute: 'form.contract_value',
        operator: 'greater_than',
        value: 1000,
      },
    ],
  },
  action: {
    approve: {
      slaEnabled: true,
      slaDuration: 2,
      slaUnit: 'days',
      onSlaMiss: 'escalate_reporting_manager',
      groupApprover: 'everyone',
    },
  },
} satisfies MetadataWorkflowStep;

const details = buildStepSegmentDetails(
  step,
  {
    roles: [{ code: 'LEGAL', label: 'Legal Counsel' }],
    users: [],
    groups: [],
    departments: [],
  },
  [],
);

console.assert(
  details.role.some((line) => line.includes('Legal Counsel')) &&
    details.action.some((line) => line.includes('2 days')) &&
    details.action.some((line) => line.includes('Everyone')),
  'Segment preview lost configured role or action details',
);

const fields = [
  {
    id: 'field-1',
    type: 'currency' as const,
    label: 'Contract value',
    fieldKey: 'contract_value',
  },
];

const excluded = explainStepConditions(step, fields, {
  contract_value: 100,
});
console.assert(
  excluded.included === false &&
    excluded.failed.length === 1 &&
    excluded.summary.includes('Unmet'),
  'Expected unmet condition explanation when sample is too low',
);

const included = explainStepConditions(step, fields, {
  contract_value: 5000,
});
console.assert(
  included.included === true && included.failed.length === 0,
  'Expected inclusion when sample satisfies condition',
);

console.log('workflow-preview-summary.check: ok');
