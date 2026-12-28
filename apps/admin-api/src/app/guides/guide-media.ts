import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const ALLOWED = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'application/pdf',
  'application/zip',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const EXTENSIONS: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  pdf: 'application/pdf',
  zip: 'application/zip',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

let client: S3Client | undefined;

function bucket(): string {
  const name = process.env.GUIDE_MEDIA_BUCKET?.trim();
  if (!name) {
    throw new ServiceUnavailableException(
      'GUIDE_MEDIA_BUCKET is not configured.',
    );
  }
  return name;
}

function s3(): S3Client {
  if (!client) {
    client = new S3Client({
      region: process.env.AWS_REGION ?? 'ap-southeast-2',
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }
  return client;
}

function contentTypeFor(filename: string, contentType: string): string {
  const trimmed = contentType.trim();
  if (trimmed && trimmed !== 'application/octet-stream') return trimmed;
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  return EXTENSIONS[ext] ?? trimmed;
}

export async function presignGuideUpload(input: {
  filename: string;
  contentType: string;
}): Promise<{ uploadUrl: string; fileKey: string }> {
  const filename = input.filename.trim();
  if (!filename) throw new BadRequestException('filename is required');
  const contentType = contentTypeFor(filename, input.contentType ?? '');
  if (!ALLOWED.has(contentType)) {
    throw new BadRequestException(`Unsupported contentType: ${contentType}`);
  }
  const safe = filename.replace(/[^\w.-]+/g, '_').slice(0, 120);
  const fileKey = `guides/${crypto.randomUUID()}-${safe}`;
  const uploadUrl = await getSignedUrl(
    s3(),
    new PutObjectCommand({
      Bucket: bucket(),
      Key: fileKey,
      ContentType: contentType,
    }),
    { expiresIn: 900 },
  );
  return { uploadUrl, fileKey };
}

export async function presignGuideDownload(
  fileKey: string | null | undefined,
): Promise<string | null> {
  const key = fileKey?.trim();
  if (!key || !key.startsWith('guides/')) return null;
  if (!process.env.GUIDE_MEDIA_BUCKET?.trim()) return null;
  try {
    return await getSignedUrl(
      s3(),
      new GetObjectCommand({ Bucket: bucket(), Key: key }),
      { expiresIn: 900 },
    );
  } catch {
    return null;
  }
}
