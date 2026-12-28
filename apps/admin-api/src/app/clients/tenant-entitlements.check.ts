import {
  assertEntitlementRules,
  slugifyTenantName,
} from './tenant-entitlements.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

assert(slugifyTenantName('Acme Corp!') === 'acme-corp', 'slugify basic');
assert(slugifyTenantName('  ') === 'tenant', 'slugify empty');
assert(slugifyTenantName('A'.repeat(200)).length <= 80, 'slugify max length');

const baseFeatures = [
  { id: 'f-settings', featureCode: 'settings' },
  { id: 'f-proc', featureCode: 'procurement' },
  { id: 'f-cm', featureCode: 'contract_management' },
  { id: 'f-vendor', featureCode: 'vendor' },
  { id: 'f-cust', featureCode: 'customization' },
];
const baseModules = [
  {
    id: 'm-rfp',
    code: 'rfp_management',
    featureId: 'f-proc',
    isAddon: false,
    parentModuleId: null,
  },
  {
    id: 'm-prp',
    code: 'proposals_management',
    featureId: 'f-proc',
    isAddon: false,
    parentModuleId: null,
  },
  {
    id: 'm-life',
    code: 'contract_lifecycle',
    featureId: 'f-cm',
    isAddon: false,
    parentModuleId: null,
  },
  {
    id: 'm-repo',
    code: 'contract_repository',
    featureId: 'f-cm',
    isAddon: false,
    parentModuleId: null,
  },
  {
    id: 'm-ai',
    code: 'add_on_ai_summary',
    featureId: 'f-cm',
    isAddon: true,
    parentModuleId: 'm-life',
  },
  {
    id: 'm-vm',
    code: 'vendor_management',
    featureId: 'f-vendor',
    isAddon: false,
    parentModuleId: null,
  },
  {
    id: 'm-form',
    code: 'form_builder',
    featureId: 'f-cust',
    isAddon: false,
    parentModuleId: null,
  },
  {
    id: 'm-wf',
    code: 'workflow_builder',
    featureId: 'f-cust',
    isAddon: false,
    parentModuleId: null,
  },
  {
    id: 'm-notif',
    code: 'notification_builder',
    featureId: 'f-cust',
    isAddon: false,
    parentModuleId: null,
  },
];

function expectThrow(fn: () => void, msg: string) {
  let threw = false;
  try {
    fn();
  } catch {
    threw = true;
  }
  assert(threw, msg);
}

expectThrow(
  () =>
    assertEntitlementRules({
      features: [baseFeatures[1]!],
      modules: [baseModules[0]!],
    }),
  'rfp/prp pair required',
);

assertEntitlementRules({
  features: [baseFeatures[1]!],
  modules: [baseModules[0]!, baseModules[1]!],
});

expectThrow(
  () =>
    assertEntitlementRules({
      features: [baseFeatures[3]!],
      modules: [],
    }),
  'vendor management required',
);

expectThrow(
  () =>
    assertEntitlementRules({
      features: [baseFeatures[4]!],
      modules: [],
    }),
  'workflow/notification required',
);

// Form optional; workflow + notification required.
assertEntitlementRules({
  features: [baseFeatures[4]!],
  modules: [baseModules[7]!, baseModules[8]!],
});

assertEntitlementRules({
  features: [baseFeatures[4]!],
  modules: [baseModules[6]!, baseModules[7]!, baseModules[8]!],
});

expectThrow(
  () =>
    assertEntitlementRules({
      features: [baseFeatures[2]!],
      modules: [baseModules[4]!],
    }),
  'ai summary needs lifecycle',
);

assertEntitlementRules({
  features: [baseFeatures[2]!],
  modules: [baseModules[2]!, baseModules[3]!, baseModules[4]!],
});

console.log('tenant-entitlements.check: ok');
