/** Run: npx tsx libs/esign/src/lib/esign.adapter.check.ts */
import { createHmac, generateKeyPairSync } from 'node:crypto';
import { verifyDocusignConnectHmac } from './adapters/docusign/docusign.hmac.js';
import { parseDocusignRsaPem } from './adapters/docusign/docusign.client.js';
import { templateHasApproverRole } from './esign.credential-test.js';
import { roleFromClientUserId, roleFromSubmitterLabel } from './esign.roles.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const raw = Buffer.from(
  '{"event":"recipient-completed","name":"Jos\\u00e9"}',
  'utf8',
);
const secret = 'hmac-secret';
const signature = createHmac('sha256', secret).update(raw).digest('base64');

assert(
  verifyDocusignConnectHmac(raw, signature, secret),
  'DocuSign Connect HMAC should match the raw POST body',
);
assert(
  !verifyDocusignConnectHmac(raw, signature, 'wrong'),
  'DocuSign Connect HMAC should reject a different secret',
);
assert(
  !verifyDocusignConnectHmac(
    Buffer.from(JSON.stringify(JSON.parse(raw.toString('utf8')))),
    signature,
    secret,
  ),
  'HMAC must not use JSON.stringify of the parsed body (unicode / key order)',
);
assert(
  roleFromClientUserId('run:level:lvl-1:witness') === 'witness',
  'clientUserId should parse signing role',
);
assert(
  roleFromSubmitterLabel('Approver') === 'approver',
  'template role Approver should map',
);
assert(
  templateHasApproverRole({ submitters: [{ name: 'Approver' }] }),
  'DocuSeal template with Approver submitter should pass',
);
assert(
  !templateHasApproverRole({ submitters: [{ name: 'First Party' }] }),
  'DocuSeal template without Approver should fail',
);
try {
  parseDocusignRsaPem('not-a-key');
  throw new Error('expected invalid PEM to throw');
} catch (err) {
  assert(
    err instanceof Error && err.message.includes('not a valid PEM'),
    'invalid PEM should be rejected',
  );
}
{
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  });
  const flattened = privateKey.replace(/\s+/g, ' ').trim();
  parseDocusignRsaPem(flattened);
}

console.log('esign adapter self-check ok');
