/** Keep in sync with lib/domains.config.ts */

const STAGE_FE_ZONE = {
  dev: 'dev.sstcloud.app',
  qa: 'trial.trufyre.app',
  prod: 'sstcloud.app',
};

const STAGE_BE_ZONE = {
  dev: 'dev-api.sstcloud.app',
  qa: 'trial-api.trufyre.app',
  prod: 'clm-api.sstcloud.app',
};

export const regionToken = (region) => region.replace(/-/g, '');

export const clientWebHost = (stage, slug) =>
  stage === 'qa'
    ? `${slug}.${STAGE_FE_ZONE[stage]}`
    : `${slug}-clm.${STAGE_FE_ZONE[stage]}`;

export const clientApiHost = (stage, slug) =>
  stage === 'qa'
    ? `${slug}.${STAGE_BE_ZONE[stage]}`
    : `${slug}-clm.${STAGE_BE_ZONE[stage]}`;

export const adminWebHost = (stage, region) =>
  `admin-clm-${regionToken(region)}.${STAGE_FE_ZONE[stage]}`;

export const adminApiHost = (stage, region) =>
  `admin-clm-${regionToken(region)}.${STAGE_BE_ZONE[stage]}`;

export const apiBaseUrl = (hostname) => `https://${hostname}/api`;

/** Vite + Lambda env for a client deploy */
export function clientDeployUrls(stage, slug, adminRegion) {
  const clientApi = clientApiHost(stage, slug);
  const adminApi = adminApiHost(stage, adminRegion);
  return {
    VITE_API_URL: apiBaseUrl(clientApi),
    VITE_ADMIN_API_URL: apiBaseUrl(adminApi),
    clientWebUrl: `https://${clientWebHost(stage, slug)}`,
    clientApiUrl: apiBaseUrl(clientApi),
  };
}

/** Vite env for an admin regional deploy */
export function adminDeployUrls(stage, region) {
  const adminApi = adminApiHost(stage, region);
  return {
    VITE_ADMIN_API_URL: apiBaseUrl(adminApi),
    adminWebUrl: `https://${adminWebHost(stage, region)}`,
    adminApiUrl: apiBaseUrl(adminApi),
  };
}
