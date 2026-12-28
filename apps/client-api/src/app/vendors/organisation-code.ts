import { ApiError } from '../user-management/common/api-error.js';

const ORG_CODE_RE = /^[A-Z]{1,10}$/;

/**
 * Normalize + validate user-given organisation code (A–Z, max 10).
 */
export function parseOrganisationCode(raw: string | null | undefined): string {
  const code = (raw ?? '').trim().toUpperCase();
  if (!ORG_CODE_RE.test(code)) {
    throw new ApiError(
      'VALIDATION_ERROR',
      'Organisation code must be 1–10 letters (A–Z).',
    );
  }
  return code;
}
