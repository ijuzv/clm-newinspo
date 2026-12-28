/**
 * ponytail: attachment grouping self-check — run with:
 * pnpm exec tsx apps/client-web/src/features/contract-management/lib/attachment-groups.check.ts
 */
import {
  buildAttachmentGroups,
  countAttachmentFiles,
} from './attachment-groups.js';

const groups = buildAttachmentGroups(
  {
    msaDocumentUrl: 'https://cdn.example/msa.pdf',
    signedDocumentUrl: null,
    files: [
      {
        id: '1',
        kind: 'field',
        fieldKey: 'security_docs',
        originalFileName: 'a.pdf',
        downloadUrl: 'https://cdn.example/a.pdf',
      },
      {
        id: '2',
        kind: 'field',
        fieldKey: 'security_docs',
        originalFileName: 'b.pdf',
        downloadUrl: 'https://cdn.example/b.pdf',
      },
      {
        id: '3',
        kind: 'msa',
        fieldKey: null,
        originalFileName: 'skip.pdf',
        downloadUrl: 'https://cdn.example/msa.pdf',
      },
    ],
  },
  [
    {
      fieldKey: 'security_docs',
      label: 'Security docs',
      type: 'file',
      value: [],
      displayValue: '',
    },
  ],
  { msa: 'MSA document', signed: 'Signed document' },
);

const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};

assert(groups.length === 2, `expected 2 groups, got ${groups.length}`);
assert(groups[0]?.key === 'msa', 'first group should be msa');
assert(groups[1]?.label === 'Security docs', 'field label from details');
assert(groups[1]?.files.length === 2, 'two field files');
assert(countAttachmentFiles(groups) === 3, 'msa + 2 files');

console.log('attachment-groups.check: ok');
