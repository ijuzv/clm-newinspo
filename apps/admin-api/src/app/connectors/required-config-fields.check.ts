/**
 * Run: npx tsx apps/admin-api/src/app/connectors/required-config-fields.check.ts
 */
import assert from 'node:assert/strict';
import { missingRequiredConfigKeys } from './required-config-fields.js';

assert.deepEqual(
  missingRequiredConfigKeys('docuseal', { baseUrl: 'https://x' }).sort(),
  ['apiKey', 'signingHost', 'templateId', 'webhookSecret'].sort(),
);
assert.equal(
  missingRequiredConfigKeys('docuseal', {
    baseUrl: 'https://x',
    apiKey: 'k',
    templateId: 't',
    signingHost: 'https://s',
    webhookSecret: 'w',
  }).length,
  0,
);
assert.equal(missingRequiredConfigKeys('email', {}).length, 0);
assert.deepEqual(
  missingRequiredConfigKeys('docusign', {
    basePath: 'https://demo.docusign.net/restapi',
    integrationKey: 'k',
    userId: 'u',
    accountId: 'a',
    rsaPrivateKey: 'pem',
    webhookHmacKey: 'hmac',
  }),
  [],
);
assert.ok(
  !missingRequiredConfigKeys('docusign', {
    basePath: 'https://demo.docusign.net/restapi',
    integrationKey: 'k',
    userId: 'u',
    accountId: 'a',
    rsaPrivateKey: 'pem',
    webhookHmacKey: 'hmac',
  }).includes('oauthBasePath'),
);

console.log('required-config-fields.check: ok');
