/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/clarification-documents.check.ts
 */
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { parseClarificationDocuments, requireClarificationCategoryId, stampDocumentCategory } from './clarification-documents.js';

assert.deepEqual(parseClarificationDocuments(undefined), []);
assert.deepEqual(parseClarificationDocuments([]), []);

const docs = parseClarificationDocuments([
  {
    fileKey: 'local/a.pdf',
    categoryId: 'cat-1',
    originalFileName: 'a.pdf',
    description: ' note ',
  },
]);
assert.equal(docs.length, 1);
assert.equal(docs[0]?.categoryId, 'cat-1');
assert.equal(docs[0]?.description, 'note');

const uncategorized = parseClarificationDocuments([{ fileKey: 'local/a.pdf' }]);
assert.equal(uncategorized[0]?.categoryId, '');
assert.deepEqual(
  stampDocumentCategory(uncategorized, 'q-cat'),
  [{ ...uncategorized[0], categoryId: 'q-cat' }],
);

assert.equal(requireClarificationCategoryId('  cat-9  '), 'cat-9');
assert.throws(
  () => requireClarificationCategoryId('  '),
  (err: unknown) => err instanceof BadRequestException,
);

const legacy = parseClarificationDocuments(undefined, {
  fileKey: 'local/legacy.pdf',
  originalFileName: 'legacy.pdf',
});
assert.equal(legacy.length, 1);
assert.equal(legacy[0]?.categoryId, '');
assert.equal(stampDocumentCategory(legacy, 'other-id')[0]?.categoryId, 'other-id');

const DIRECTIONS = [
  'vendor_to_requestor',
  'requestor_to_vendor',
  'evaluator_to_vendor',
  'vendor_to_evaluator',
] as const;
assert.equal(DIRECTIONS.length, 4);

console.log('clarification-documents.check.ts: ok');
