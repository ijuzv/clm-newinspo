import { buildEntitlementSyncDiff } from './entitlement-sync-diff.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const first = buildEntitlementSyncDiff(
  {
    featureCodes: ['contract_management', 'settings'],
    moduleCodes: ['contract_lifecycle', 'ask_ai'],
    addonCodes: ['add_on_ai_summary'],
  },
  null,
);
assert(first.features.newlyEnabled.includes('contract_management'), 'new feature');
assert(first.features.existing.length === 0, 'no existing on first sync');
assert(first.modules.newlyEnabled.includes('ask_ai'), 'new ask_ai module');
assert(first.addons.newlyEnabled.includes('add_on_ai_summary'), 'new addon');

const next = buildEntitlementSyncDiff(
  {
    featureCodes: ['contract_management', 'procurement'],
    moduleCodes: ['contract_lifecycle', 'rfp_management', 'ask_ai'],
    addonCodes: [],
  },
  {
    featureCodes: ['contract_management', 'settings'],
    moduleCodes: ['contract_lifecycle', 'ask_ai'],
    addonCodes: ['add_on_ai_summary'],
  },
);
assert(next.features.existing.includes('contract_management'), 'kept feature');
assert(next.features.newlyEnabled.includes('procurement'), 'added feature');
assert(next.features.removed.includes('settings'), 'removed feature');
assert(next.addons.removed.includes('add_on_ai_summary'), 'removed addon');
assert(next.modules.newlyEnabled.includes('rfp_management'), 'added module');
assert(next.modules.existing.includes('ask_ai'), 'kept ask_ai module');

console.log('entitlement-sync-diff.check: ok');
