import assert from 'node:assert/strict';
import { normalizeCode } from '../profile/paths.js';

// Mirror maps from nav-labels (avoid importing i18n in the check).
const FEATURE_I18N: Record<string, string> = {
  overview: 'navigation:features.overview',
  procurement: 'navigation:features.procurement',
  'contract-lifecycle': 'navigation:features.contractLifecycle',
};
const MODULE_I18N: Record<string, string> = {
  dashboard: 'navigation:dashboard',
  'vendor-management': 'navigation:vendorManagement',
  contracts: 'navigation:inbox',
  'rfp-management': 'navigation:rfpManagement',
};

assert.equal(normalizeCode('contract_lifecycle'), 'contract-lifecycle');
assert.equal(FEATURE_I18N[normalizeCode('procurement')], 'navigation:features.procurement');
assert.equal(MODULE_I18N[normalizeCode('vendor_management')], 'navigation:vendorManagement');
assert.equal(MODULE_I18N[normalizeCode('RFP_MANAGEMENT')], 'navigation:rfpManagement');
assert.equal(normalizeCode('workflow_builder'), 'workflow-builder');
assert.equal(normalizeCode('notification_builder'), 'notification-builder');
assert.equal(normalizeCode('configurations'), 'configurations');

console.log('nav-labels.check: ok');
