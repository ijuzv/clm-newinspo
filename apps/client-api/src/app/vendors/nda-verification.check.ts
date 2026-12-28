/**
 * Run: npx tsx apps/client-api/src/app/vendors/nda-verification.check.ts
 */
import {
  NDA_APPROVED,
  NDA_REJECT_COMMENT_MAX,
  NDA_REJECTED,
  approveNdaPatch,
  asNdaVerification,
  rejectNdaPatch,
  vendorNdaUploadPatch,
  verifiedNdaDeactivatePatch,
} from './nda-verification.js';

const upload = vendorNdaUploadPatch();
console.assert(upload.verified === null && upload.rejectComments === null, 'upload clears review');
const approvedDeactivate = verifiedNdaDeactivatePatch({
  fileAttachmentId: 'file-1',
  verified: NDA_APPROVED,
});
console.assert(
  approvedDeactivate.reset === true && approvedDeactivate.signedFileId === 'file-1',
  'deactivate approved resets signed file',
);
console.assert(
  verifiedNdaDeactivatePatch({ fileAttachmentId: 'file-1', verified: null }).reset === true,
  'deactivate pending clears signed file',
);
console.assert(
  verifiedNdaDeactivatePatch({ fileAttachmentId: null, verified: NDA_REJECTED }).reset === true,
  'deactivate rejected clears review',
);
console.assert(
  verifiedNdaDeactivatePatch({ fileAttachmentId: null, verified: null }).reset === false,
  'deactivate with no nda leaves the vendor',
);

console.assert(asNdaVerification('Approved') === NDA_APPROVED, 'approved');
console.assert(asNdaVerification(false as unknown as string) === null, 'legacy false is empty');
console.assert(asNdaVerification('nope') === null, 'unknown is empty');

const pending = { fileAttachmentId: 'file-1', verified: null };
const approved = approveNdaPatch(pending);
console.assert(approved.kind === 'ok' && approved.verified === NDA_APPROVED, 'approve');
console.assert(
  approveNdaPatch({ fileAttachmentId: 'file-1', verified: NDA_APPROVED }).kind === 'already',
  'approve twice',
);
console.assert(
  approveNdaPatch({ fileAttachmentId: null, verified: null }).kind === 'missing-file',
  'approve without file',
);

const rejected = rejectNdaPatch(pending, '  blurry signature  ');
console.assert(
  rejected.kind === 'ok' &&
    rejected.verified === NDA_REJECTED &&
    rejected.fileAttachmentId === null &&
    rejected.rejectComments === 'blurry signature',
  'reject clears file and stores comment',
);
console.assert(rejectNdaPatch(pending, '   ').kind === 'comment-required', 'blank comment');
console.assert(
  rejectNdaPatch(pending, 'x'.repeat(NDA_REJECT_COMMENT_MAX + 1)).kind === 'comment-too-long',
  'long comment',
);
console.assert(
  rejectNdaPatch({ fileAttachmentId: null }, 'no file').kind === 'missing-file',
  'reject without file',
);

console.log('nda-verification.check.ts: ok');
