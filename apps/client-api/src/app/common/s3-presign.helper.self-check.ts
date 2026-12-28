import {
  buildFileKey,
  buildSubmissionFileKey,
  resolveUploadContentType,
  sanitizeFilename,
  sanitizeFolder,
  presignDownloadUrlsByFileKey,
} from './s3-presign.helper.js';
function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

assert(sanitizeFilename('Invoice 2026.pdf') === 'Invoice_2026.pdf', 'sanitize');
assert(
  sanitizeFilename('../../etc/passwd') === 'passwd',
  'path segments stripped',
);

assert(
  sanitizeFolder('Additional Documents') === 'Additional_Documents',
  'folder spaces',
);

const key = buildFileKey('document', 'msa.pdf', 'fixed-id');
assert(key.endsWith('/document/fixed-id-msa.pdf'), `key shape: ${key}`);
assert(!key.includes('..'), 'no path traversal in key');

const subKey = buildSubmissionFileKey(
  'Additional Documents',
  'scan.pdf',
  'fixed-id',
);
assert(
  subKey.includes('/Submissions/Additional_Documents/fixed-id-scan.pdf'),
  `submission key: ${subKey}`,
);

assert(
  resolveUploadContentType('notes.txt', 'text/plain') === 'text/plain',
  'txt mime preserved',
);
assert(
  resolveUploadContentType('notes.txt', 'application/octet-stream') ===
    'text/plain',
  'txt inferred from extension',
);
assert(
  resolveUploadContentType('notes.txt', '') === 'text/plain',
  'txt inferred when empty',
);

async function checkDedupePresign() {
  const prev = process.env.STORAGE_BUCKET_NAME;
  process.env.STORAGE_BUCKET_NAME = '';
  try {
    const map = await presignDownloadUrlsByFileKey([
      'a/key.pdf',
      'a/key.pdf',
      ' b/key.pdf ',
      '',
      null,
      undefined,
    ]);
    assert(map.size === 2, `unique keys only, got ${map.size}`);
    assert(map.get('a/key.pdf') === null, 'missing bucket → null');
    assert(map.get('b/key.pdf') === null, 'trimmed key signed once');
  } finally {
    if (prev === undefined) delete process.env.STORAGE_BUCKET_NAME;
    else process.env.STORAGE_BUCKET_NAME = prev;
  }
}

void checkDedupePresign().then(() => {
  console.log('s3-presign.helper.self-check: ok');
});
