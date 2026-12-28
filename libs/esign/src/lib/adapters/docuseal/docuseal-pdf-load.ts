import type { EsignProvider } from '../../esign.connector.js';

/** DocuSeal first envelope uses the base template; DocuSign always needs a PDF from S3. */
export function esignEnvelopeNeedsPdfLoad(input: {
  preferSigned: boolean;
  provider: EsignProvider;
}): boolean {
  return input.preferSigned || input.provider === 'docusign';
}
