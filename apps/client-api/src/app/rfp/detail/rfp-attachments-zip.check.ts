/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/detail/rfp-attachments-zip.check.ts
 */
import assert from 'node:assert/strict';
import { buildUniqueZipPaths } from '../../proposals/proposal-attachments-zip.js';
import {
  humanizeRfpZipFieldKey,
  rfpAttachmentsZipFileName,
  RFP_ZIP_FOLDER,
} from './rfp-attachments-zip.js';

assert.equal(humanizeRfpZipFieldKey('scope_of_work'), 'Scope Of Work');
assert.equal(rfpAttachmentsZipFileName('RFP/001', 'fallback'), 'RFP_001.zip');
assert.equal(rfpAttachmentsZipFileName(null, 'id-1'), 'id-1.zip');

assert.deepEqual(
  buildUniqueZipPaths([
    {
      sourceFolder: RFP_ZIP_FOLDER.rfp,
      categoryName: 'Scope Of Work',
      fileName: 'spec.pdf',
    },
    {
      sourceFolder: RFP_ZIP_FOLDER.proposal,
      categoryName: 'Zenith IT',
      fileName: 'bid.pdf',
    },
    {
      sourceFolder: RFP_ZIP_FOLDER.clarification,
      categoryName: null,
      fileName: 'note.txt',
    },
  ]),
  [
    'RFP Documents/Scope Of Work/spec.pdf',
    'Proposal Documents/Zenith IT/bid.pdf',
    'Clarification Documents/Uncategorized/note.txt',
  ],
);

console.log('rfp-attachments-zip.check.ts: ok');
