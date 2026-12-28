/**
 * Run: pnpm exec tsx apps/client-web/src/features/rfp-management/lib/rfp-attachment-groups.check.ts
 */
import assert from 'node:assert/strict';
import { buildRfpAttachmentGroups } from './rfp-attachment-groups.js';

const groups = buildRfpAttachmentGroups(
  [
    {
      id: '1',
      kind: 'field',
      fieldKey: 'supporting_documents',
      originalFileName: 'a.pdf',
      downloadUrl: 'https://example.com/a.pdf',
    },
    {
      id: '2',
      kind: 'field',
      fieldKey: 'supporting_documents',
      originalFileName: 'b.pdf',
      downloadUrl: 'https://example.com/b.pdf',
    },
    {
      id: '3',
      kind: 'field',
      fieldKey: 'rfp_document',
      originalFileName: 'main.pdf',
      downloadUrl: 'https://example.com/main.pdf',
    },
  ],
  [
    {
      fieldKey: 'supporting_documents',
      label: 'Supporting Documents',
      type: 'file',
      value: null,
      displayValue: '',
    },
  ],
);

assert.equal(groups.length, 2);
const supporting = groups.find((g) => g.fieldKey === 'supporting_documents');
assert.equal(supporting?.label, 'Supporting Documents');
assert.equal(supporting?.files.length, 2);
assert.equal(supporting?.files[0]?.name, 'a.pdf');
assert.equal(supporting?.files[1]?.name, 'b.pdf');

console.log('rfp-attachment-groups.check.ts: ok');
