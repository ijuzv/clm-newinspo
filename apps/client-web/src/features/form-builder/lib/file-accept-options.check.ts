/**
 * ponytail: self-check for file accept parse/format.
 * Run: npx tsx apps/client-web/src/features/form-builder/lib/file-accept-options.check.ts
 */
import assert from 'node:assert/strict';
import {
  FILE_ACCEPT_OPTIONS,
  formatFileAccept,
  parseFileAcceptValues,
} from './file-accept-options.js';

assert.equal(parseFileAcceptValues('').length, 0);
assert.equal(formatFileAccept([]), '');

const pdf = 'application/pdf,.pdf';
assert.deepEqual(parseFileAcceptValues(pdf), ['pdf']);
assert.equal(formatFileAccept(['pdf']), pdf);

assert.deepEqual(parseFileAcceptValues('.pdf'), ['pdf']);

const word = FILE_ACCEPT_OPTIONS.find((o) => o.value === 'word')!.accept;
assert.deepEqual(parseFileAcceptValues(word), ['word']);

const mixed = `${pdf},image/png,.png`;
assert.deepEqual(parseFileAcceptValues(mixed).sort(), ['pdf', 'png']);

assert.equal(
  formatFileAccept(['pdf', 'png']),
  'application/pdf,.pdf,image/png,.png',
);

console.log('file-accept-options.check.ts ok');
