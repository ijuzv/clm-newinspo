import { defaultMetadataStep } from '@clm/workflow';
import { buildStepConfigSummary } from './step-config-summary.js';

const directory = {
  users: [],
  roles: [{ id: '1', code: 'legal', label: 'Legal' }],
  groups: [],
  departments: [],
};

const step = defaultMetadataStep({
  name: 'Legal review',
  approverType: 'role',
  approverConfig: { roleCode: 'legal' },
  includeWhen: {
    id: 'g1',
    match: 'all',
    rules: [
      {
        id: 'r1',
        attribute: 'form.contract_value',
        operator: 'greater_than',
        value: 1000,
      },
    ],
    groups: [],
  },
  action: {
    delegation: { enabled: true },
    reject: { endEntireFlow: true },
  },
  automation: {
    digitalSign: true,
    mailNotification: true,
    notifyTargets: ['requestor'],
  },
});

const labels = {
  always: 'Always runs',
  rules: (count: number) => `${count} rule(s)`,
  disabled: 'Off',
  notify: 'Notify',
  esign: 'E-sign',
  noEsign: 'No e-sign',
  referback: 'Refer back',
  delegation: 'Delegation',
  endOnReject: 'End on reject',
  returnSubmitter: 'Return to submitter',
};

const summary = buildStepConfigSummary(step, directory, labels);

console.assert(summary.role === 'Legal', 'Expected Legal role label');
console.assert(
  summary.conditions === '1 rule(s)',
  'Expected rule count summary',
);
console.assert(
  summary.flags.includes('Delegation') &&
    summary.flags.includes('End on reject') &&
    summary.flags.includes('Notify') &&
    summary.flags.includes('E-sign'),
  'Expected delegation/end-on-reject/notify/esign flags',
);

const noSign = buildStepConfigSummary(
  defaultMetadataStep({
    automation: { digitalSign: false, mailNotification: false },
    action: {
      reject: { endEntireFlow: false },
      delegation: { enabled: false },
    },
    stopOnReject: false,
  }),
  directory,
  labels,
);
console.assert(
  noSign.flags.includes('No e-sign') &&
    noSign.flags.includes('Return to submitter') &&
    !noSign.flags.includes('Delegation'),
  'Expected no-esign / return-to-submitter when off',
);

console.log('step-config-summary.check: ok');
