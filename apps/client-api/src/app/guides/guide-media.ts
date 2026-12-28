import {
  GetObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

let client: S3Client | undefined;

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

export async function presignGuideDownload(
  fileKey: string | null | undefined,
): Promise<string | null> {
  const key = fileKey?.trim();
  const bucket = process.env.GUIDE_MEDIA_BUCKET?.trim();
  if (!key || !bucket || !key.startsWith('guides/')) return null;
  try {
    return await getSignedUrl(
      s3(),
      new GetObjectCommand({ Bucket: bucket, Key: key }),
      { expiresIn: 900 },
    );
  } catch {
    return null;
  }
}
