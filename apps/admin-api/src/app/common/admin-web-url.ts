/** Hosted admin SPA host zones — keep in sync with apps/infra/lib/domains.config.ts */
const STAGE_FE_ZONE: Record<string, string> = {
  dev: 'dev.sstcloud.app',
  qa: 'qa.sstcloud.app',
  prod: 'sstcloud.app',
};

function firstHttpsOrigin(raw?: string): string | undefined {
  if (!raw) return undefined;
  for (const part of raw.split(',')) {
    const origin = part.trim().replace(/\/$/, '');
    if (/^https:\/\//i.test(origin)) return origin;
  }
  return undefined;
}

/**
 * Admin web origin for mail deep-links.
 * Priority: ADMIN_WEB_URL → AUTH_TRUSTED_ORIGINS (https) →
 * https://admin-clm-{region}.{ENV zone} → localhost:4201
 *
 * Deployed admin-api historically had AUTH_TRUSTED_ORIGINS but not ADMIN_WEB_URL
 * or ENV, so mail fell through to localhost and landed in spam.
 */
export function resolveAdminWebBaseUrl(
  env: NodeJS.Dict<string> = process.env,
): string {
  const explicit = env.ADMIN_WEB_URL?.trim().replace(/\/$/, '');
  if (explicit) return explicit;

  const trusted = firstHttpsOrigin(env.AUTH_TRUSTED_ORIGINS);
  if (trusted) return trusted;

  const stage = (env.ENV ?? env.STAGE ?? '').trim().toLowerCase();
  const region = (
    env.ADMIN_WEB_REGION ??
    env.AWS_REGION ??
    'ap-southeast-2'
  ).trim();

  const zone = STAGE_FE_ZONE[stage];
  if (zone) {
    const token = region.replace(/-/g, '');
    return `https://admin-clm-${token}.${zone}`;
  }

  return 'http://localhost:4201';
}

export function adminWebUrl(
  path: string,
  env: NodeJS.Dict<string> = process.env,
): string {
  const base = resolveAdminWebBaseUrl(env);
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalized}`;
}

/**
 * Guest invite deep-link → Tenant Workspace onboarding.
 * Destination: `{ADMIN_WEB_URL}/workspace/onboarding`
 * If the guest is signed out, the SPA auth guard sends them to
 * `/sign-in?redirect=…` and after login returns here.
 */
export function tenantInviteFormUrl(
  slug: string,
  env: NodeJS.Dict<string> = process.env,
): string {
  void slug; // slug kept for call-site compatibility; workspace resolves by guest email
  return adminWebUrl('/workspace/onboarding', env);
}
