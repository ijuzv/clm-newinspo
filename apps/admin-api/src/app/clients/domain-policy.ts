export type EnvironmentStage = 'dev' | 'qa' | 'prod';

export function getEnvironmentStage(): EnvironmentStage {
  const env = (
    process.env.ENV ??
    process.env.STAGE ??
    process.env.NODE_ENV ??
    ''
  ).trim().toLowerCase();

  if (env === 'prod' || env === 'production') return 'prod';
  if (env === 'qa' || env === 'staging') return 'qa';
  return 'dev';
}

/**
 * Returns the strict domain suffix for the given environment stage:
 * - dev:  -clm.dev.sstcloud.app
 * - qa:   -clm.qa.sstcloud.app
 * - prod: .clm.sstcloud.app
 */
export function getDomainSuffix(stage: EnvironmentStage = getEnvironmentStage()): string {
  switch (stage) {
    case 'prod':
      return process.env.DOMAIN_SUFFIX_PROD || '.clm.sstcloud.app';
    case 'qa':
      return process.env.DOMAIN_SUFFIX_QA || '-clm.qa.sstcloud.app';
    case 'dev':
    default:
      return process.env.DOMAIN_SUFFIX_DEV || '-clm.dev.sstcloud.app';
  }
}

export function getDomainPatternDescription(stage: EnvironmentStage = getEnvironmentStage()): string {
  const suffix = getDomainSuffix(stage);
  return `{name}${suffix}`;
}

export const DOMAIN_PREFIX_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

export interface DomainValidationResult {
  valid: boolean;
  prefix: string;
  domain: string;
  suffix: string;
  error?: string;
}

/**
 * Validates prefix and returns fully qualified product domain.
 * Ensures clients can only avail domains provisioned by our products.
 */
export function buildProductDomain(
  prefixOrDomain?: string | null,
  stage: EnvironmentStage = getEnvironmentStage(),
): DomainValidationResult {
  const suffix = getDomainSuffix(stage);
  const raw = (prefixOrDomain ?? '').trim().toLowerCase();

  if (!raw) {
    return {
      valid: false,
      prefix: '',
      domain: '',
      suffix,
      error: 'Domain prefix is required.',
    };
  }

  // If already ends with current environment suffix, extract prefix
  let prefix = raw;
  if (raw.endsWith(suffix)) {
    prefix = raw.slice(0, -suffix.length);
  } else if (raw.includes('.')) {
    return {
      valid: false,
      prefix: '',
      domain: '',
      suffix,
      error: `Domain must use the provisioned product suffix "${suffix}". Enter only your organization prefix.`,
    };
  }

  // Remove any stray leading or trailing hyphens
  prefix = prefix.replace(/^-+|-+$/g, '');

  if (!prefix) {
    return {
      valid: false,
      prefix: '',
      domain: '',
      suffix,
      error: 'Domain prefix is required.',
    };
  }

  if (!DOMAIN_PREFIX_REGEX.test(prefix)) {
    return {
      valid: false,
      prefix,
      domain: '',
      suffix,
      error: 'Prefix must contain only lowercase alphanumeric characters and single hyphens (no spaces or special symbols).',
    };
  }

  if (prefix.length < 2 || prefix.length > 63) {
    return {
      valid: false,
      prefix,
      domain: '',
      suffix,
      error: 'Prefix must be between 2 and 63 characters.',
    };
  }

  const reserved = new Set([
    'admin',
    'api',
    'auth',
    'clm',
    'master',
    'system',
    'root',
    'localhost',
    'test',
    'demo',
    'staging',
    'production',
    'dev',
    'qa',
    'mail',
    'docs',
  ]);
  if (reserved.has(prefix)) {
    return {
      valid: false,
      prefix,
      domain: '',
      suffix,
      error: `Prefix "${prefix}" is reserved. Please choose a different prefix.`,
    };
  }

  return {
    valid: true,
    prefix,
    domain: `${prefix}${suffix}`,
    suffix,
  };
}
