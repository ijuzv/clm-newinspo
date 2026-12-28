/**
 * Run: pnpm exec tsx libs/workflow/src/lib/metadata/chain.check.ts
 */
import { createRuleGroup } from '../engine-core/types.js';
import { generateActiveSteps, stepMatchesRules } from './chain.js';
import { defaultMetadataStep, type MetadataWorkflow } from './types.js';

const rmStep = defaultMetadataStep({
  id: 'rm',
  sequence: 1,
  name: 'Reporting manager',
  approverConfig: { roleCode: 'REPORTING_MANAGER' },
  includeWhen: createRuleGroup({
    match: 'all',
    rules: [
      {
        id: 'rm-scope',
        attribute: 'system.reporting_manager',
        operator: 'equals',
        value: '1',
      },
    ],
  }),
});

const legal = defaultMetadataStep({
  id: 'legal',
  sequence: 2,
  name: 'Legal',
  approverConfig: { roleCode: 'LEGAL' },
});

const finance = defaultMetadataStep({
  id: 'finance',
  sequence: 3,
  name: 'Finance',
  approverConfig: { roleCode: 'FINANCE' },
  includeWhen: createRuleGroup({
    match: 'all',
    rules: [
      {
        id: 'value',
        attribute: 'form.contract_value_omr',
        operator: 'greater_than_or_equal',
        value: 20000,
      },
    ],
  }),
});

console.assert(
  stepMatchesRules(rmStep, {}),
  'Reporting-manager scope alone should always match the path',
);

const workflow: MetadataWorkflow = {
  version: 1,
  duplicatePolicy: 'keep_first',
  steps: [rmStep, legal, finance],
};

const emptyPath = generateActiveSteps(workflow, {});
console.assert(
  emptyPath.map((s) => s.name).join(',') === 'Reporting manager,Legal',
  `Expected RM+Legal with empty sample, got ${emptyPath.map((s) => s.name).join(',')}`,
);

const richPath = generateActiveSteps(workflow, {
  'form.contract_value_omr': 25000,
});
console.assert(
  richPath.map((s) => s.name).join(',') === 'Reporting manager,Legal,Finance',
  `Expected RM+Legal+Finance with value, got ${richPath.map((s) => s.name).join(',')}`,
);

console.log('chain.check: ok');
