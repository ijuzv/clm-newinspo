/**
 * Shared S3 presign helpers for feature services.
 * No Nest module / HTTP controller — call from services that own the route.
 */

import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';

export type S3PresignPurpose = 'avatar' | 'document';

export type CreateUploadUrlInput = {
  filename: string;
  contentType: string;
  purpose?: S3PresignPurpose;
  /**
   * When set, key is `{clientSlug}/Submissions/{folder}/{uuid}-{filename}`
   * (form field label or fixed folders like MSADocument / MSAGenerated).
   */
  folder?: string;
  /** When true, only `application/pdf` is accepted. */
  pdfOnly?: boolean;
};

export type CreateUploadUrlResult = {
  uploadUrl: string;
  fileKey: string;
};

export type CreateDownloadUrlResult = {
  downloadUrl: string;
};

const ALLOWED_CONTENT_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png',
  'image/jpeg',
  'text/plain',
]);

/** Infer MIME from extension when the browser sends empty / octet-stream. */
const EXTENSION_CONTENT_TYPES: Record<string, string> = {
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

const PRESIGN_EXPIRES_SECONDS = 900;

let cachedClient: S3Client | undefined;

function getClient(): S3Client {
  if (!cachedClient) {
    cachedClient = new S3Client({
      region: process.env.AWS_REGION ?? 'ap-southeast-2',
      // Browser PUT cannot satisfy SDK flexible checksums on presigned URLs
      // (x-amz-checksum-crc32=AAAAAA== causes S3 403).
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }
  return cachedClient;
}

function bucketName(): string {
  const bucket = process.env.STORAGE_BUCKET_NAME?.trim();
  if (!bucket) {
    throw new ServiceUnavailableException(
      'STORAGE_BUCKET_NAME is not configured',
    );
  }
  return bucket;
}

function clientSlug(): string {
  return process.env.CLIENT_SLUG?.trim() || 'local';
}

/** Exported for self-check / tests. */
export function sanitizeFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop()?.trim() || 'file';
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180);
}

/** Exported for self-check / tests. */
export function sanitizeFolder(folder: string): string {
  const trimmed = folder.trim() || 'Documents';
  return trimmed
    .replace(/[^a-zA-Z0-9._ -]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 120);
}

/** Exported for self-check / tests. */
export function buildFileKey(
  purpose: S3PresignPurpose,
  filename: string,
  id: string = randomUUID(),
): string {
  return `${clientSlug()}/${purpose}/${id}-${sanitizeFilename(filename)}`;
}

/** Exported for self-check / tests. */
export function buildSubmissionFileKey(
  folderSegment: string,
  filename: string,
  id: string = randomUUID(),
): string {
  return `${clientSlug()}/Submissions/${sanitizeFolder(folderSegment)}/${id}-${sanitizeFilename(filename)}`;
}

export function assertOwnedFileKey(fileKey: string): string {
  const key = fileKey.trim();
  if (!key) {
    throw new BadRequestException('fileKey is required');
  }
  if (key.includes('..') || key.startsWith('/')) {
    throw new BadRequestException('Invalid fileKey');
  }
  if (!key.startsWith(`${clientSlug()}/`)) {
    throw new BadRequestException('fileKey does not belong to this client');
  }
  return key;
}

function validateUploadInput(input: CreateUploadUrlInput): void {
  if (!input.filename?.trim()) {
    throw new BadRequestException('filename is required');
  }
  if (!input.contentType?.trim()) {
    throw new BadRequestException('contentType is required');
  }
  if (input.pdfOnly) {
    if (input.contentType !== 'application/pdf') {
      throw new BadRequestException('Only PDF uploads are allowed');
    }
  } else if (!ALLOWED_CONTENT_TYPES.has(input.contentType)) {
    throw new BadRequestException(
      `Unsupported contentType: ${input.contentType}`,
    );
  }
  if (
    input.purpose &&
    input.purpose !== 'avatar' &&
    input.purpose !== 'document'
  ) {
    throw new BadRequestException('purpose must be avatar or document');
  }
  if (input.folder !== undefined && !input.folder.trim()) {
    throw new BadRequestException('folder is required when provided');
  }
}

/** Exported for self-check / tests. */
export function resolveUploadContentType(
  filename: string,
  contentType: string,
): string {
  const trimmed = contentType?.trim() ?? '';
  if (trimmed && trimmed !== 'application/octet-stream') return trimmed;
  const ext = filename.split('.').pop()?.trim().toLowerCase();
  if (ext && EXTENSION_CONTENT_TYPES[ext]) return EXTENSION_CONTENT_TYPES[ext];
  return trimmed || 'application/octet-stream';
}

export async function createPresignedUploadUrl(
  input: CreateUploadUrlInput,
): Promise<CreateUploadUrlResult> {
  const contentType = resolveUploadContentType(
    input.filename,
    input.contentType,
  );
  validateUploadInput({ ...input, contentType });
  const fileKey = input.folder?.trim()
    ? buildSubmissionFileKey(input.folder, input.filename)
    : buildFileKey(input.purpose ?? 'document', input.filename);

  const uploadUrl = await getSignedUrl(
    getClient(),
    new PutObjectCommand({
      Bucket: bucketName(),
      Key: fileKey,
      ContentType: contentType,
    }),
    {
      expiresIn: PRESIGN_EXPIRES_SECONDS,
      unhoistableHeaders: new Set([
        'x-amz-checksum-crc32',
        'x-amz-checksum-crc32c',
        'x-amz-checksum-sha1',
        'x-amz-checksum-sha256',
        'x-amz-sdk-checksum-algorithm',
      ]),
    },
  );

  return { uploadUrl, fileKey };
}

/**
 * Upload raw bytes (e.g. generated MSA PDF) with the same key layout as uploads.
 */
export async function putObjectBytes(input: {
  fileKey: string;
  body: Uint8Array;
  contentType: string;
}): Promise<void> {
  const key = assertOwnedFileKey(input.fileKey);
  await getClient().send(
    new PutObjectCommand({
      Bucket: bucketName(),
      Key: key,
      Body: input.body,
      ContentType: input.contentType,
    }),
  );
}

export async function getObjectBytes(fileKey: string): Promise<Buffer> {
  const key = assertOwnedFileKey(fileKey);
  const res = await getClient().send(
    new GetObjectCommand({
      Bucket: bucketName(),
      Key: key,
    }),
  );
  const bytes = await res.Body?.transformToByteArray();
  if (!bytes) {
    throw new ServiceUnavailableException('Empty S3 object');
  }
  return Buffer.from(bytes);
}

export async function createPresignedDownloadUrl(
  fileKey: string,
): Promise<CreateDownloadUrlResult> {
  const key = assertOwnedFileKey(fileKey);
  const downloadUrl = await getSignedUrl(
    getClient(),
    new GetObjectCommand({
      Bucket: bucketName(),
      Key: key,
    }),
    { expiresIn: PRESIGN_EXPIRES_SECONDS },
  );
  return { downloadUrl };
}

/**
 * Best-effort download URL; returns null when bucket is unset or signing fails.
 * Use on read paths so missing S3 config does not 500 the whole resource GET.
 */
export async function tryPresignedDownloadUrl(
  fileKey: string | null | undefined,
): Promise<string | null> {
  if (!fileKey?.trim()) return null;
  if (!process.env.STORAGE_BUCKET_NAME?.trim()) return null;
  try {
    const { downloadUrl } = await createPresignedDownloadUrl(fileKey);
    return downloadUrl;
  } catch {
    return null;
  }
}

/**
 * Sign each distinct fileKey once, then reuse. Same URLs as calling
 * {@link tryPresignedDownloadUrl} per row — less AWS work when keys repeat.
 */
export async function presignDownloadUrlsByFileKey(
  fileKeys: Iterable<string | null | undefined>,
): Promise<Map<string, string | null>> {
  const unique = [
    ...new Set(
      [...fileKeys]
        .map((key) => key?.trim() ?? '')
        .filter((key) => key.length > 0),
    ),
  ];
  const out = new Map<string, string | null>();
  await Promise.all(
    unique.map(async (fileKey) => {
      out.set(fileKey, await tryPresignedDownloadUrl(fileKey));
    }),
  );
  return out;
}
