/**
 * Run: pnpm exec tsx apps/client-web/src/features/proposals/components/clarification-attachment-list.check.ts
 */
import assert from 'node:assert/strict';
import { clarificationDisplayFileName } from '../lib/clarification-display-file-name.js';

assert.equal(
  clarificationDisplayFileName(
    'c0d70084-fe6c-410d-bdef-3c641032b4bc-Eudora_Development_Agreement.docx',
  ),
  'Eudora_Development_Agreement.docx',
);
assert.equal(
  clarificationDisplayFileName(
    'c0d70084-fe6c-410d-bdef-3c641032b4bc-Very_Long_Name_That_Should_Truncate_Nicely.docx',
  ),
  'Very_Long_Name_That_Should_Tru….docx',
);
assert.equal(clarificationDisplayFileName('short.pdf'), 'short.pdf');
assert.equal(clarificationDisplayFileName(null), 'Attachment');

console.log('clarification-attachment-list.check.ts: ok');
