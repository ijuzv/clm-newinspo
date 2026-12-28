import { esignEnvelopeNeedsPdfLoad } from './docuseal-pdf-load.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

assert(
  esignEnvelopeNeedsPdfLoad({ preferSigned: false, provider: 'docuseal' }) ===
    false,
  'DocuSeal first envelope should not require S3 PDF',
);
assert(
  esignEnvelopeNeedsPdfLoad({ preferSigned: true, provider: 'docuseal' }) ===
    true,
  'DocuSeal later envelope should load signed PDF',
);
assert(
  esignEnvelopeNeedsPdfLoad({ preferSigned: false, provider: 'docusign' }) ===
    true,
  'DocuSign first envelope should load original PDF',
);

console.log('docuseal pdf-load self-check ok');
