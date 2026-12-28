/** v1 processable supporting-document types (form file fields only). */

const PROCESSABLE_EXT = new Set([
  'pdf',
  'txt',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'png',
  'jpg',
  'jpeg',
]);

const PROCESSABLE_MIME = new Set([
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png',
  'image/jpeg',
]);

export function isProcessableFile(
  fileType: string | null | undefined,
  fileName: string | null | undefined,
): boolean {
  const mime = fileType?.trim().toLowerCase();
  if (mime && PROCESSABLE_MIME.has(mime)) return true;
  const ext = fileName?.split('.').pop()?.trim().toLowerCase();
  return ext ? PROCESSABLE_EXT.has(ext) : false;
}

export type QueueFileRecord = {
  fileAttachmentId: string;
  fileKey: string;
  originalFileName: string | null;
  fileType: string | null;
};

export type DocumentProcessingMessage = {
  submissionId: string;
  files: QueueFileRecord[];
};

/** One SQS message per file so each extraction gets its own Lambda timeout. */
export function buildPerFileProcessingMessages(
  submissionId: string,
  files: QueueFileRecord[],
): DocumentProcessingMessage[] {
  return files.map((file) => ({ submissionId, files: [file] }));
}
