/** Codes that warrant a user-visible notice even when status is completed. */

const COMPLETED_WARNING_CODES = new Set([

  'EMPTY_DOCUMENT',

  'PARTIAL_EXTRACTION',

]);



type DocNoticeInput = {

  status: string | null;

  summary: string | null;

  processingError: string | null;

};



function parseProcessingCode(processingError: string): string | null {

  const match = processingError.match(/^([A-Z_]+):/);

  return match?.[1] ?? null;

}



/** Human-readable notice for non-success document outcomes only. */

export function supportingDocumentNotice(doc: DocNoticeInput): string | null {

  if (doc.status === 'processing' || doc.status === 'chunk_ready' || doc.status === 'pending') {
    return 'Processing…';
  }



  if (!doc.processingError?.trim()) return null;



  const code = parseProcessingCode(doc.processingError);

  const message = doc.processingError.replace(/^[A-Z_]+:\s*/, '').trim();

  if (!message) return null;



  if (doc.status === 'failed') return message;



  // Duplicate reuse is completed with summary — error is audit metadata only.

  if (doc.status === 'completed' && code === 'DUPLICATE_DOCUMENT') return null;



  if (doc.status === 'completed' && code && COMPLETED_WARNING_CODES.has(code)) {

    return message;

  }



  return null;

}



export function shouldIncludeProcessingError(doc: DocNoticeInput): boolean {

  return supportingDocumentNotice(doc) != null;

}



/** Legacy duplicate path stored failed + this error instead of copying summary. */

export function isDuplicateDocumentError(

  processingError: string | null | undefined,

): boolean {

  if (!processingError?.trim()) return false;

  return (

    processingError.startsWith('DUPLICATE_DOCUMENT:') ||

    processingError.toLowerCase().includes('identical completed document')

  );

}

