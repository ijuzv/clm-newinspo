/**
 * Runnable self-check for submissions prefix sum (mocked S3).
 * Run: npx tsx apps/client-api/src/app/tenant-capacity/sum-submissions-prefix-bytes.check.ts
 */
import assert from 'node:assert/strict';
import {
  submissionsPrefix,
  sumSubmissionsPrefixBytes,
} from './sum-submissions-prefix-bytes.js';

assert.equal(submissionsPrefix('acme'), 'acme/Submissions/');
assert.equal(submissionsPrefix('ABC'), 'ABC/Submissions/');

async function main() {
  let page = 0;
  const total = await sumSubmissionsPrefixBytes({
    bucket: 'test-bucket',
    clientSlug: 'acme',
    send: async () => {
      page += 1;
      if (page === 1) {
        return {
          Contents: [{ Size: 100 }, { Size: 250 }, { Size: 0 }],
          IsTruncated: true,
          NextContinuationToken: 'next',
        };
      }
      return {
        Contents: [{ Size: 50 }],
        IsTruncated: false,
      };
    },
  });
  assert.equal(total, 400n);
  assert.equal(page, 2);
  console.log('sum-submissions-prefix-bytes.check.ts: ok');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
