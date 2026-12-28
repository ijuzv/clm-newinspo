/**
 * ponytail: self-check for processable file-type filter.
 * Run: npx tsx apps/client-api/src/app/documents/processable-file-types.check.ts
 */
import {
  buildPerFileProcessingMessages,
  isProcessableFile,
} from './processable-file-types.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

assert(isProcessableFile('application/pdf', 'a.pdf'), 'pdf mime');
assert(isProcessableFile(null, 'notes.TXT'), 'txt ext');
assert(isProcessableFile(null, 'scan.JPEG'), 'jpeg ext');
assert(isProcessableFile(null, 'photo.png'), 'png ext');
assert(isProcessableFile(null, 'annex.docx'), 'docx ext');
assert(isProcessableFile(null, 'sheet.xlsx'), 'xlsx ext');
assert(isProcessableFile(null, 'legacy.xls'), 'xls ext');
assert(!isProcessableFile(null, 'clip.mp4'), 'video skipped');
assert(!isProcessableFile(null, null), 'empty skipped');

const messages = buildPerFileProcessingMessages('sub-1', [
  {
    fileAttachmentId: 'a1',
    fileKey: 'k1',
    originalFileName: 'one.pdf',
    fileType: 'application/pdf',
  },
  {
    fileAttachmentId: 'a2',
    fileKey: 'k2',
    originalFileName: 'two.docx',
    fileType: null,
  },
]);
assert(messages.length === 2, 'one message per file');
assert(
  messages.every(
    (m) => m.submissionId === 'sub-1' && m.files.length === 1,
  ),
  'each message carries a single file',
);
assert(messages[0]?.files[0]?.fileAttachmentId === 'a1', 'file order preserved');

console.log('processable-file-types.check.ts ok');
