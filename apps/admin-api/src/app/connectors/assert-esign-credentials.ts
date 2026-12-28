import {
  assertHostedUrlsAllowed,
  EsignError,
  testEsignCredentials,
} from '@clm/esign/credentials';
import { ApiError } from '../common/api-error.js';

/**
 * Live DocuSeal/DocuSign check. Other connector types are ignored.
 * Import only `@clm/esign/credentials` — the package root barrel is a TDZ cycle.
 */
export async function assertEsignCredentials(
  code: string,
  config: Record<string, unknown>,
): Promise<void> {
  if (code !== 'docuseal' && code !== 'docusign') return;
  try {
    assertHostedUrlsAllowed(config);
    await testEsignCredentials(code, config);
  } catch (err) {
    if (err instanceof EsignError) {
      throw new ApiError('VALIDATION_ERROR', err.message);
    }
    throw err;
  }
}
