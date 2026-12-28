import {
  sanitizeZipSegment,
} from '../../proposals/proposal-attachments-zip.js';

export const RFP_ZIP_FOLDER = {
  rfp: 'RFP Documents',
  proposal: 'Proposal Documents',
  clarification: 'Clarification Documents',
} as const;

export function humanizeRfpZipFieldKey(key: string): string {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Zip download name is the RFP code (rfpNumber). */
export function rfpAttachmentsZipFileName(
  rfpNumber: string | null | undefined,
  rfpId: string,
): string {
  return `${sanitizeZipSegment(rfpNumber || rfpId)}.zip`;
}
