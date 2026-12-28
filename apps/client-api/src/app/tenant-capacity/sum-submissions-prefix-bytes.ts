/**
 * Sum object sizes under `{clientSlug}/Submissions/` in the tenant documents bucket.
 * Source of truth for tenant.usedBlobStorageBytes (cron reconcile).
 */
import { ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';

export type SumSubmissionsPrefixInput = {
  bucket?: string;
  clientSlug?: string;
  /** Injected for tests. */
  send?: (command: ListObjectsV2Command) => Promise<{
    Contents?: Array<{ Size?: number }>;
    IsTruncated?: boolean;
    NextContinuationToken?: string;
  }>;
};

function resolveBucket(explicit?: string): string {
  const bucket = explicit?.trim() || process.env.STORAGE_BUCKET_NAME?.trim();
  if (!bucket) {
    throw new Error('STORAGE_BUCKET_NAME is not configured');
  }
  return bucket;
}

function resolveClientSlug(explicit?: string): string {
  return explicit?.trim() || process.env.CLIENT_SLUG?.trim() || 'local';
}

/** Prefix used by buildSubmissionFileKey — keep in sync with s3-presign.helper. */
export function submissionsPrefix(clientSlug: string): string {
  return `${clientSlug}/Submissions/`;
}

export async function sumSubmissionsPrefixBytes(
  input: SumSubmissionsPrefixInput = {},
): Promise<bigint> {
  const bucket = resolveBucket(input.bucket);
  const slug = resolveClientSlug(input.clientSlug);
  const prefix = submissionsPrefix(slug);

  let send = input.send;
  if (!send) {
    const client = new S3Client({
      region: process.env.AWS_REGION ?? 'ap-southeast-2',
    });
    send = (command: ListObjectsV2Command) => client.send(command);
  }

  let total = 0n;
  let continuationToken: string | undefined;

  do {
    const res = await send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }),
    );

    for (const obj of res.Contents ?? []) {
      if (obj.Size != null && obj.Size > 0) {
        total += BigInt(obj.Size);
      }
    }

    continuationToken = res.IsTruncated
      ? res.NextContinuationToken
      : undefined;
  } while (continuationToken);

  return total;
}
