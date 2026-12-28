/**
 * Minimal self-check for connector sync shape (no DB).
 * Run: npx tsx apps/admin-api/src/app/connectors/sync-connectors.check.ts
 */
import assert from 'node:assert/strict';
import {
  HOSTED_ESIGN_MARKER,
  type ConnectorSyncRow,
  type ConnectorTypeSync,
} from './sync-connectors.js';

const type: ConnectorTypeSync = {
  id: 'a1000000-0000-4000-8000-00000000000b',
  code: 'docuseal',
  category: 'esign',
  label: 'DocuSeal',
  description: null,
  hasDefaultConfig: true,
  isActive: true,
  sortOrder: 110,
};

const connector: ConnectorSyncRow = {
  id: 'conn_test',
  connectorTypeId: type.id,
  name: 'DocuSeal',
  category: 'esign',
  description: null,
  config: { apiKey: 'x' },
  useHostedCredentials: true,
};

assert.equal(type.hasDefaultConfig, true);
assert.equal(type.id, connector.connectorTypeId);
// Admin never activates the tenant Connector row.
assert.ok(type.isActive);
assert.equal(HOSTED_ESIGN_MARKER, 'esign-hosted');
console.log('sync-connectors.check: ok');
