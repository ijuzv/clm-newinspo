import type { TFunction } from 'i18next';

/** Codes that warrant a user-visible notice even when status is completed. */
const COMPLETED_WARNING_CODES = new Set([
  'EMPTY_DOCUMENT',
  'PARTIAL_EXTRACTION',
]);

type DocNoticeInput = {
  status: string | null;
  summary: string | null;
  processingError?: string | null;
};

/** Stable worker codes mirrored in contracts:docProcessingErrors i18n. */
export const DOC_PROCESSING_ERROR_CODES = [
  'SUMMARY_UNAVAILABLE',
  'UNSUPPORTED_FILE_TYPE',
  'AI_QUEUE_UNAVAILABLE',
  'EMPTY_DOCUMENT',
  'PARTIAL_EXTRACTION',
  'ZERO_BYTE_FILE',
  'FILE_CONTENT_TYPE_MISMATCH',
  'INVALID_PDF',
  'PDF_PASSWORD_PROTECTED',
  'DOCUMENT_CONVERSION_FAILED',
  'OCR_NO_TEXT_DETECTED',
  'OCR_UNAVAILABLE',
  'OCR_RUNTIME_ERROR',
  'EXTRACTION_FAILED',
  'DUPLICATE_DOCUMENT',
  'AI_PROCESSING_FAILED',
  'S3_DOWNLOAD_FAILED',
] as const;

function translateProcessingError(t: TFunction, code: string, fallback: string): string {
  const key = `contracts:docProcessingErrors.${code}`;
  const translated = t(key, { defaultValue: '' });
  return translated || fallback;
}

/** Human-readable notice for non-success document outcomes only. */
export function supportingDocumentNotice(
  t: TFunction,
  doc: DocNoticeInput,
): string | null {
  if (
    doc.status === 'processing' ||
    doc.status === 'chunk_ready' ||
    doc.status === 'pending'
  ) {
    return t('contracts:docProcessingErrors.PROCESSING', {
      defaultValue: 'Processing…',
    });
  }

  if (!doc.processingError?.trim()) return null;

  const code = doc.processingError.match(/^([A-Z_]+):/)?.[1];
  const message = doc.processingError.replace(/^[A-Z_]+:\s*/, '').trim();
  if (!message) return null;

  const display = code
    ? translateProcessingError(t, code, message)
    : message;

  if (doc.status === 'failed') return display;

  if (doc.status === 'completed' && code === 'DUPLICATE_DOCUMENT') return null;

  if (doc.status === 'completed' && code && COMPLETED_WARNING_CODES.has(code)) {
    return display;
  }

  return null;
}

export function hasProcessingSupportingDocuments(
  docs: Array<{ status: string | null }> | null | undefined,
): boolean {
  return (
    docs?.some(
      (doc) =>
        doc.status === 'processing' ||
        doc.status === 'chunk_ready' ||
        doc.status === 'pending',
    ) ?? false
  );
}
