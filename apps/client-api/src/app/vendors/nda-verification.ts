export const NDA_APPROVED = 'Approved';
export const NDA_REJECTED = 'Rejected';
export const NDA_REJECT_COMMENT_MAX = 2000;

export type NdaVerification = typeof NDA_APPROVED | typeof NDA_REJECTED | null;

export function asNdaVerification(
  value: string | null | undefined,
): NdaVerification {
  if (value === NDA_APPROVED || value === NDA_REJECTED) return value;
  return null;
}

/** A new vendor upload starts the review again. */
export function vendorNdaUploadPatch(): {
  verified: null;
  rejectComments: null;
} {
  return { verified: null, rejectComments: null };
}

/**
 * Deactivating a vendor with a signed file or a review status returns NDA
 * to the initial stage. The signed file id is the attachment to mark inactive.
 */
export function verifiedNdaDeactivatePatch(org: {
  verified: string | null;
  fileAttachmentId: string | null;
}): { reset: false } | { reset: true; signedFileId: string | null } {
  const hasReview =
    org.verified === NDA_APPROVED || org.verified === NDA_REJECTED;
  if (!org.fileAttachmentId && !hasReview) return { reset: false };
  return { reset: true, signedFileId: org.fileAttachmentId };
}

export function approveNdaPatch(org: {
  fileAttachmentId: string | null;
  verified: string | null;
}):
  | { kind: 'already' }
  | { kind: 'missing-file' }
  | { kind: 'ok'; verified: typeof NDA_APPROVED; rejectComments: null } {
  if (!org.fileAttachmentId) return { kind: 'missing-file' };
  if (org.verified === NDA_APPROVED) return { kind: 'already' };
  return { kind: 'ok', verified: NDA_APPROVED, rejectComments: null };
}

export function rejectNdaPatch(
  org: { fileAttachmentId: string | null },
  comment: string,
):
  | { kind: 'missing-file' }
  | { kind: 'comment-required' }
  | { kind: 'comment-too-long' }
  | {
      kind: 'ok';
      verified: typeof NDA_REJECTED;
      fileAttachmentId: null;
      rejectComments: string;
    } {
  const rejectComments = comment.trim();
  if (!rejectComments) return { kind: 'comment-required' };
  if (rejectComments.length > NDA_REJECT_COMMENT_MAX) {
    return { kind: 'comment-too-long' };
  }
  if (!org.fileAttachmentId) return { kind: 'missing-file' };
  return {
    kind: 'ok',
    verified: NDA_REJECTED,
    fileAttachmentId: null,
    rejectComments,
  };
}
