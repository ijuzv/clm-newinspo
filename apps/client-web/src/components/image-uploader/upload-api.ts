import { clientFetch } from '../../lib/query.js';

export type PresignUploadRequest = {
  filename: string;
  contentType: string;
  purpose?: 'avatar' | 'document';
  /** Form-submission Submissions folder segment. */
  folder?: string;
  /** When true (MSA), only PDF is allowed. */
  pdfOnly?: boolean;
};

export type PresignUploadResponse = {
  uploadUrl: string;
  fileKey: string;
};

export type UploadedFileMeta = {
  fileKey: string;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
};

/**
 * Request a presigned PUT URL from a feature-owned endpoint
 * (e.g. `/profile/presign-upload` or `/form-submissions/presign-upload`).
 */
export async function requestPresignedUploadUrl(
  input: PresignUploadRequest,
  presignPath: string,
): Promise<PresignUploadResponse> {
  return clientFetch<PresignUploadResponse>(presignPath, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function uploadToPresignedUrl(
  uploadUrl: string,
  file: File,
  contentType?: string,
): Promise<void> {
  const type = contentType || file.type || 'application/octet-stream';
  const url = new URL(uploadUrl);
  const headers: Record<string, string> = { 'Content-Type': type };

  // Preserve signed checksum headers if present on the URL.
  for (const [key, value] of url.searchParams.entries()) {
    if (key.toLowerCase().startsWith('x-amz-checksum-') && value) {
      headers[key] = value;
    }
  }

  const res = await fetch(uploadUrl, {
    method: 'PUT',
    body: file,
    headers,
  });
  if (!res.ok) {
    const detail = (await res.text()).trim();
    const hint =
      res.status === 403
        ? ' — check server AWS credentials have s3:PutObject on the bucket (not browser keys)'
        : '';
    throw new Error(
      `Upload failed (${res.status})${hint}${detail ? `: ${detail.slice(0, 200)}` : ''}`,
    );
  }
}

const FORM_SUBMISSION_EXTENSIONS: Record<string, string> = {
  pdf: 'application/pdf',
  txt: 'text/plain',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

function resolveUploadContentType(file: File): string {
  const trimmed = file.type?.trim() ?? '';
  if (trimmed && trimmed !== 'application/octet-stream') return trimmed;
  const ext = file.name.split('.').pop()?.trim().toLowerCase();
  if (ext && FORM_SUBMISSION_EXTENSIONS[ext]) {
    return FORM_SUBMISSION_EXTENSIONS[ext];
  }
  return trimmed || 'application/octet-stream';
}

/** Presign + PUT; returns metadata to send on the page save POST. */
export async function uploadFileViaPresign(
  file: File,
  options: {
    presignPath: string;
    purpose?: PresignUploadRequest['purpose'];
    folder?: string;
    pdfOnly?: boolean;
  },
): Promise<UploadedFileMeta> {
  const contentType = resolveUploadContentType(file);
  const presign = await requestPresignedUploadUrl(
    {
      filename: file.name,
      contentType,
      purpose: options.purpose,
      folder: options.folder,
      pdfOnly: options.pdfOnly,
    },
    options.presignPath,
  );
  await uploadToPresignedUrl(presign.uploadUrl, file, contentType);
  return {
    fileKey: presign.fileKey,
    originalFileName: file.name,
    contentType,
    sizeBytes: file.size,
  };
}
