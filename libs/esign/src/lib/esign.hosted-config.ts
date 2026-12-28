import type { EsignProvider } from './esign.connector.js';
import { testEsignCredentials } from './esign.credential-test.js';
import { EsignError } from './esign.types.js';

export const ESIGN_SECRET_CONFIG_KEYS = [
  'apiKey',
  'webhookSecret',
  'rsaPrivateKey',
  'integrationKey',
  'userId',
  'accountId',
  'webhookHmacKey',
  'connectConfigurationId',
  'templateId',
  'signingHost',
  'baseUrl',
  'basePath',
  'oauthBasePath',
] as const;

/** Reads the seeded hosted row for a vendor (ConnectorRepository satisfies this). */
export type HostedEsignSource = {
  findHosted(
    provider: EsignProvider,
  ): Promise<{ config: Record<string, unknown> } | null>;
};

/** Hosted keys may only be sent to these vendor hosts, whatever is stored in the DB. */
const HOSTED_URL_HOSTS: Record<string, Array<string | RegExp>> = {
  baseUrl: ['api.docuseal.com', 'api.docuseal.eu'],
  signingHost: ['docuseal.com', 'docuseal.eu'],
  basePath: ['demo.docusign.net', /^[a-z0-9-]+\.docusign\.net$/],
  oauthBasePath: ['account-d.docusign.com', 'account.docusign.com'],
};

/** Throws when a URL field points outside HOSTED_URL_HOSTS. Empty = adapter default. */
export function assertHostedUrlsAllowed(config: Record<string, unknown>): void {
  for (const [field, hosts] of Object.entries(HOSTED_URL_HOSTS)) {
    const raw = String(config[field] ?? '').trim();
    if (!raw) continue;
    // oauthBasePath is stored as a bare host (account-d.docusign.com).
    const withScheme =
      field === 'oauthBasePath' && !raw.includes('://') ? `https://${raw}` : raw;
    let url: URL;
    try {
      url = new URL(withScheme);
    } catch {
      throw new EsignError(
        `Hosted e-sign credentials invalid: ${field} is not a URL`,
        'VALIDATION',
      );
    }
    const host = url.hostname.toLowerCase();
    const ok =
      url.protocol === 'https:' &&
      !url.port &&
      hosts.some((h) => (typeof h === 'string' ? h === host : h.test(host)));
    if (!ok) {
      throw new EsignError(
        `Hosted e-sign credentials invalid: ${field} host not allowed`,
        'VALIDATION',
      );
    }
  }
}

// ponytail: env fallback disabled (AWS env keys are being removed); hosted keys come
// only from the seeded DB rows. Delete this block once no deployment needs it.
// function env(name: string): string {
//   return (process.env[name] ?? '').trim();
// }
//
// function requireEnv(name: string): string {
//   const v = env(name);
//   if (!v) {
//     throw new EsignError(
//       `Hosted e-sign credentials are not set up for this deployment (${name})`,
//       'VALIDATION',
//     );
//   }
//   return v;
// }
//
// function envHostedConfig(provider: EsignProvider): Record<string, unknown> {
//   if (provider === 'docuseal') {
//     return {
//       baseUrl: env('DOCUSEAL_BASE_URL') || 'https://api.docuseal.com',
//       apiKey: requireEnv('DOCUSEAL_API_KEY'),
//       templateId: requireEnv('DOCUSEAL_TEMPLATE_ID'),
//       webhookSecret: env('DOCUSEAL_WEBHOOK_SECRET'),
//       signingHost:
//         env('DOCUSEAL_SIGNING_HOST') ||
//         env('DOCUSEAL_SIGNING_HOST_PUBLIC') ||
//         'https://docuseal.com',
//     };
//   }
//   return {
//     basePath: env('DOCUSIGN_BASE_PATH') || 'https://demo.docusign.net/restapi',
//     oauthBasePath: env('DOCUSIGN_OAUTH_BASE_PATH') || 'account-d.docusign.com',
//     integrationKey: requireEnv('DOCUSIGN_INTEGRATION_KEY'),
//     userId: requireEnv('DOCUSIGN_USER_ID'),
//     accountId: requireEnv('DOCUSIGN_ACCOUNT_ID'),
//     rsaPrivateKey: requireEnv('DOCUSIGN_RSA_PRIVATE_KEY'),
//     webhookHmacKey: env('DOCUSIGN_WEBHOOK_HMAC_KEY'),
//     connectConfigurationId: env('DOCUSIGN_CONNECT_CONFIGURATION_ID'),
//   };
// }

/**
 * Overlay the hosted keys (seeded row for this vendor) onto connector config
 * when useHostedCredentials is true. Read on every call (no cache) so DB edits apply at once.
 */
export async function overlayHostedEsignConfig(
  source: HostedEsignSource,
  provider: EsignProvider,
  config: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const hosted = await source.findHosted(provider);
  if (!hosted) {
    throw new EsignError(
      'Hosted e-sign credentials are not set up for this deployment',
      'VALIDATION',
    );
  }
  // Strip first so a URL from the tenant's own config can never pair with hosted keys.
  const merged = { ...stripEsignSecrets(config), ...hosted.config };
  assertHostedUrlsAllowed(merged);
  return merged;
}

/**
 * Save the hosted keys for one vendor: merge into the seeded row, check URLs,
 * live-test, then write. Bad keys are never saved. Used by the seed script (and later the admin portal).
 */
export async function setHostedEsignCredentials(
  source: HostedEsignSource & {
    upsertHosted(
      provider: EsignProvider,
      keys: Record<string, unknown>,
    ): Promise<{ id: string }>;
  },
  provider: EsignProvider,
  keys: Record<string, unknown>,
): Promise<{ id: string }> {
  const stored = (await source.findHosted(provider))?.config ?? {};
  const merged = { ...stored, ...keys };
  assertHostedUrlsAllowed(merged);
  await testEsignCredentials(provider, merged);
  return source.upsertHosted(provider, keys);
}

export function stripEsignSecrets(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const out = { ...config };
  for (const key of ESIGN_SECRET_CONFIG_KEYS) {
    delete out[key];
  }
  return out;
}
