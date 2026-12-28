import {
  adminWebUrl,
  resolveAdminWebBaseUrl,
  tenantInviteFormUrl,
} from './admin-web-url.js';

const trusted = resolveAdminWebBaseUrl({
  AUTH_TRUSTED_ORIGINS:
    'http://localhost:4201,https://admin-clm-apsoutheast2.dev.sstcloud.app',
});
if (trusted !== 'https://admin-clm-apsoutheast2.dev.sstcloud.app') {
  throw new Error(`should prefer https AUTH_TRUSTED_ORIGINS, got ${trusted}`);
}

const explicit = resolveAdminWebBaseUrl({
  ADMIN_WEB_URL: 'https://admin.example.test/',
  AUTH_TRUSTED_ORIGINS: 'https://ignored.example',
});
if (explicit !== 'https://admin.example.test') {
  throw new Error(`ADMIN_WEB_URL should win, got ${explicit}`);
}

const staged = resolveAdminWebBaseUrl({
  ENV: 'dev',
  AWS_REGION: 'ap-southeast-2',
});
if (staged !== 'https://admin-clm-apsoutheast2.dev.sstcloud.app') {
  throw new Error(`ENV+region should build hosted origin, got ${staged}`);
}

const local = resolveAdminWebBaseUrl({});
if (local !== 'http://localhost:4201') {
  throw new Error(`local fallback expected, got ${local}`);
}

const qa = resolveAdminWebBaseUrl({
  ENV: 'qa',
  AWS_REGION: 'ap-southeast-2',
});
if (qa !== 'https://admin-clm-apsoutheast2.qa.sstcloud.app') {
  throw new Error(`qa origin expected, got ${qa}`);
}

const prod = resolveAdminWebBaseUrl({
  ENV: 'prod',
  AWS_REGION: 'ap-southeast-2',
});
if (prod !== 'https://admin-clm-apsoutheast2.sstcloud.app') {
  throw new Error(`prod origin expected, got ${prod}`);
}

const localInvite = tenantInviteFormUrl('dfdf', {
  ADMIN_WEB_URL: 'http://localhost:4201',
});
if (localInvite !== 'http://localhost:4201/workspace/onboarding') {
  throw new Error(
    `local invite should be workspace onboarding, got ${localInvite}`,
  );
}

const invite = tenantInviteFormUrl('acme', {
  ENV: 'dev',
  AWS_REGION: 'ap-southeast-2',
});
if (
  invite !==
  'https://admin-clm-apsoutheast2.dev.sstcloud.app/workspace/onboarding'
) {
  throw new Error(`invite should be a https workspace URL, got ${invite}`);
}
if (/localhost|sign-in\?redirect=/i.test(invite)) {
  throw new Error('hosted invite URL must not be localhost or a login-redirect');
}

const path = adminWebUrl('organizations/activation', {
  ADMIN_WEB_URL: 'https://admin.example.test',
});
if (path !== 'https://admin.example.test/organizations/activation') {
  throw new Error(`path join failed, got ${path}`);
}

console.log('admin-web-url.check: ok');
