import {
  diffCodeToggles,
  buildDeltaEntitlementSyncPayload,
  buildFullEntitlementSyncPayload,
  buildTenantOnlySyncPayload,
} from './build-client-entitlement-sync.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const tenant = {
  displayId: 'TRUFYRE-00001',
  name: 'Acme',
  email: 'a@b.co',
  slug: 'acme',
  domain: null,
  logoId: null,
  regionCode: 'us',
  userSeats: 10,
  blobStorageGb: 5,
  status: 'active',
  isActive: true,
  description: null,
  businessUseCase: null,
  expectedUserCount: null,
  termsAcceptedAt: null,
  rejectionReason: null,
};

assert(
  JSON.stringify(diffCodeToggles(['a'], ['a', 'b'])) ===
    JSON.stringify([{ code: 'b', enabled: true }]),
  'diff enable',
);
assert(
  JSON.stringify(diffCodeToggles(['a', 'b'], ['a'])) ===
    JSON.stringify([{ code: 'b', enabled: false }]),
  'diff disable',
);
assert(
  buildDeltaEntitlementSyncPayload({
    tenant,
    features: [],
    modules: [],
    addons: [],
  }) === null,
  'empty delta is null',
);

const delta = buildDeltaEntitlementSyncPayload({
  tenant,
  features: [{ code: 'ai', enabled: true }],
  modules: [{ code: 'ask_ai', enabled: true }],
  addons: [{ code: 'add_on_ai_summary', enabled: true }],
});
assert(delta?.mode === 'delta', 'delta mode');
assert(delta?.modules?.[0]?.code === 'ask_ai', 'ask_ai in modules');
assert(delta?.addons?.[0]?.code === 'add_on_ai_summary', 'addon in delta');

const full = buildFullEntitlementSyncPayload({
  tenant,
  features: [{ code: 'settings' }],
  modules: [
    { code: 'ask_ai', isAddon: false },
    { code: 'users', isAddon: false },
    { code: 'add_on_ai_summary', isAddon: true },
  ],
});
assert(full.mode === 'full', 'full mode');
assert(full.modules?.some((m) => m.code === 'ask_ai'), 'ask_ai in modules');
assert(full.modules?.every((m) => m.code !== 'add_on_ai_summary'), 'addons not in modules');
assert(full.addons?.[0]?.code === 'add_on_ai_summary', 'addon in addons');

assert(buildTenantOnlySyncPayload({ tenant }).mode === 'tenant', 'tenant mode');

console.log('build-client-entitlement-sync.check: ok');
