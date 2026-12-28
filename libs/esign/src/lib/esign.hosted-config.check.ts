import {
  assertHostedUrlsAllowed,
  overlayHostedEsignConfig,
  stripEsignSecrets,
} from './esign.hosted-config.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

function rejects(config: Record<string, unknown>): boolean {
  try {
    assertHostedUrlsAllowed(config);
    return false;
  } catch {
    return true;
  }
}

const stripped = stripEsignSecrets({
  apiKey: 'secret',
  templateId: '1',
  name: 'keep',
});
assert(stripped.apiKey === undefined, 'apiKey should be stripped');
assert(stripped.templateId === undefined, 'templateId should be stripped');
assert(stripped.name === 'keep', 'non-secret should remain');

assert(
  !rejects({
    baseUrl: 'https://api.docuseal.com',
    signingHost: 'https://docuseal.com',
    basePath: 'https://na3.docusign.net/restapi',
    oauthBasePath: 'account-d.docusign.com',
  }),
  'allowed hosts should pass',
);
assert(!rejects({}), 'empty URLs fall back to adapter defaults');
assert(rejects({ baseUrl: 'https://evil.example.com' }), 'foreign host rejected');
assert(rejects({ baseUrl: 'http://api.docuseal.com' }), 'http rejected');
assert(
  rejects({ basePath: 'https://demo.docusign.net.evil.com/restapi' }),
  'suffix trick rejected',
);
assert(rejects({ oauthBasePath: 'evil.example.com' }), 'bare foreign host rejected');

const tenantUrlIgnored = await overlayHostedEsignConfig(
  { findHosted: async () => ({ config: { apiKey: 'k', templateId: '1' } }) },
  'docuseal',
  { baseUrl: 'https://evil.example.com', name: 'keep' },
);
assert(tenantUrlIgnored.baseUrl === undefined, 'tenant URL must not pair with SST key');
assert(tenantUrlIgnored.apiKey === 'k', 'hosted key applied');

let hostedRejected = false;
try {
  await overlayHostedEsignConfig(
    { findHosted: async () => ({ config: { apiKey: 'k', baseUrl: 'https://evil.example.com' } }) },
    'docuseal',
    {},
  );
} catch {
  hostedRejected = true;
}
assert(hostedRejected, 'hosted row with foreign URL rejected');

let notSetUp = false;
try {
  await overlayHostedEsignConfig({ findHosted: async () => null }, 'docusign', {});
} catch (err) {
  notSetUp = err instanceof Error && err.message.includes('not set up');
}
assert(notSetUp, 'missing seeded row must fail with "not set up"');

console.log('esign hosted-config self-check ok');
