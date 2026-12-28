/**
 * No network. Run: npx tsx --conditions @clm/source apps/admin-api/src/app/connectors/assert-esign-credentials.check.ts
 */
import assert from 'node:assert/strict';
import { ApiError } from '../common/api-error.js';
import { assertEsignCredentials } from './assert-esign-credentials.js';

async function main(): Promise<void> {
  await assertEsignCredentials('smtp', {});

  try {
    await assertEsignCredentials('docuseal', {});
    assert.fail('empty DocuSeal config should throw');
  } catch (err) {
    assert.ok(err instanceof ApiError);
    const body = err.getResponse();
    const message =
      body && typeof body === 'object' && 'message' in body
        ? String((body as { message: unknown }).message)
        : err.message;
    assert.match(message, /apiKey and templateId are required/);
  }

  console.log('assert-esign-credentials.check: ok');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
