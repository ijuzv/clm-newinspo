/**
 * Run: pnpm exec tsx apps/client-api/src/app/proposals/proposal-attachments-zip.check.ts
 */
import assert from 'node:assert/strict';
import {
  buildUniqueZipPaths,
  createProposalAttachmentsArchive,
  proposalAttachmentsZipFileName,
  sanitizeZipSegment,
} from './proposal-attachments-zip.js';

assert.equal(sanitizeZipSegment('RFP Documents'), 'RFP Documents');
assert.equal(sanitizeZipSegment('bad/name?.pdf'), 'bad_name_.pdf');
assert.equal(sanitizeZipSegment('con'), 'con_');

assert.deepEqual(
  buildUniqueZipPaths([
    {
      sourceFolder: 'RFP Documents',
      categoryName: 'Technical',
      fileName: 'spec.pdf',
    },
    {
      sourceFolder: 'RFP Documents',
      categoryName: 'Technical',
      fileName: 'spec.pdf',
    },
    {
      sourceFolder: 'Proposal Documents',
      categoryName: null,
      fileName: null,
    },
  ]),
  [
    'RFP Documents/Technical/spec.pdf',
    'RFP Documents/Technical/spec (1).pdf',
    'Proposal Documents/Uncategorized/document',
  ],
);

assert.equal(
  proposalAttachmentsZipFileName({
    proposalCode: 'PROP/001',
    proposalId: 'fallback',
  }),
  'PROP_001-attachments.zip',
);

async function main() {
  // Include high bytes so UTF-8 mangling would be visible if it ever regresses.
  const body = Buffer.from([0x00, 0x80, 0xfd, 0xff, 0x50, 0x4b]);
  const archive = createProposalAttachmentsArchive([
    {
      sourceFolder: 'RFP Documents',
      categoryName: 'Technical',
      fileName: 'spec.bin',
      body,
    },
  ]);
  const chunks: Buffer[] = [];
  for await (const chunk of archive) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const zip = Buffer.concat(chunks);
  assert(zip.byteLength > 0);
  assert.equal(zip.subarray(0, 2).toString('hex'), '504b');
  assert.equal(zip.includes(Buffer.from([0xef, 0xbf, 0xbd])), false);
  assert.notEqual(zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])), -1);
  console.log('proposal-attachments-zip.check.ts: ok');
}

void main();
