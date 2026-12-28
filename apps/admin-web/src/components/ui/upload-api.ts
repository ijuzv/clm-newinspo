import { adminFetch } from '../../lib/api.js';

export type PresignUploadRequest = {
  filename: string;
  contentType: string;
  purpose?: string;
  folder?: string;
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
  /** Local object URL for previewing the just-uploaded file in this tab. */
  previewUrl?: string;
};

export async function uploadFileViaPresign(
  file: File,
  options: {
    presignPath: string;
    purpose?: string;
    folder?: string;
  },
): Promise<UploadedFileMeta> {
  const contentType = file.type || 'application/octet-stream';
  const presign = await adminFetch<PresignUploadResponse>(options.presignPath, {
    method: 'POST',
    body: JSON.stringify({
      filename: file.name,
      contentType,
      purpose: options.purpose,
      folder: options.folder,
    } satisfies PresignUploadRequest),
  });

  const res = await fetch(presign.uploadUrl, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': contentType },
  });
  if (!res.ok) {
    throw new Error(`Upload failed (${res.status})`);
  }

  return {
    fileKey: presign.fileKey,
    originalFileName: file.name,
    contentType,
    sizeBytes: file.size,
    // ponytail: object URLs are never revoked; fine for a few uploads per page, revoke on remove if editors upload heavily.
    previewUrl: URL.createObjectURL(file),
  };
}
