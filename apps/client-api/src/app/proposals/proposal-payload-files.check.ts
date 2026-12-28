/**
 * Run: pnpm exec tsx apps/client-api/src/app/proposals/proposal-payload-files.check.ts
 */
import assert from 'node:assert/strict';
import { collectPayloadFiles } from './proposal-payload-files.js';

const fields = [
  { id: 'prp-documents', type: 'file', fieldKey: 'proposal_documents' },
  { id: 'prp-summary', type: 'richtext', fieldKey: 'proposal_summary' },
];

const files = collectPayloadFiles(fields, {
  proposal_documents: [
    {
      path: 'tenant/proposal/a.pdf',
      name: 'Quote.pdf',
      type: 'application/pdf',
      size: 1200,
    },
    { fileKey: 'tenant/proposal/b.docx', originalFileName: 'SOW.docx' },
  ],
  proposal_summary: 'ignored',
});

assert.equal(files.length, 2);
assert.equal(files[0]?.fileKey, 'tenant/proposal/a.pdf');
assert.equal(files[0]?.originalFileName, 'Quote.pdf');
assert.equal(files[0]?.sizeBytes, 1200);
assert.equal(files[1]?.fileKey, 'tenant/proposal/b.docx');
assert.equal(files[1]?.originalFileName, 'SOW.docx');
assert.equal(collectPayloadFiles(fields, {}).length, 0);
assert.equal(collectPayloadFiles(fields, { proposal_documents: '' }).length, 0);

console.log('proposal-payload-files.check.ts: ok');
