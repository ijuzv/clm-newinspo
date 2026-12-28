#!/usr/bin/env node
/**
 * Low-level CDK deploy wrapper. Prefer scripts/deploy.mjs for full build + deploy.
 */
import { spawnSync } from 'node:child_process';
import { dirname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const infraDir = dirname(dirname(fileURLToPath(import.meta.url)));

// Keep in sync with lib/clients.config.ts
const CLIENTS = [
  { slug: 'acme', region: 'ap-southeast-2' },
  { slug: 'dhofar', region: 'ap-southeast-2' },
];

const STAGES = ['dev', 'qa', 'prod'];
const PRIMARY_REGION = 'ap-southeast-2';

const regionToken = (region) => region.replace(/-/g, '');

const activeRegions = () => [...new Set(CLIENTS.map((c) => c.region))];

const sharedStackName = (env, region) =>
  `${env}-${regionToken(region)}-shared-clm`;

const oidcStackName = (env, region) => `${env}-${regionToken(region)}-oidc-clm`;

const adminStackName = (env, region) =>
  `${env}-${regionToken(region)}-admin-clm`;

const clientStackName = (env, region, slug) =>
  `${env}-${regionToken(region)}-${slug}-clm`;

const env = process.env.ENV;
const deployTarget = process.env.DEPLOY_TARGET ?? 'all';
const client = process.env.CLIENT;
let region = process.env.REGION;
const cdkApp = process.env.CDK_APP ? normalize(process.env.CDK_APP) : undefined;
const dryRun = process.argv.includes('--dry-run');

if (!env || !STAGES.includes(env)) {
  console.error('ENV required: dev | qa | prod');
  process.exit(1);
}
if (!cdkApp) {
  console.error('CDK_APP required (e.g. bin/app.ts)');
  process.exit(1);
}

if (deployTarget === 'client' && client) {
  const entry = CLIENTS.find((c) => c.slug === client);
  if (!entry) {
    console.error(`Unknown client: ${client}`);
    process.exit(1);
  }
  if (region && region !== entry.region) {
    console.error(
      `REGION=${region} does not match ${client} home region ${entry.region}`,
    );
    process.exit(1);
  }
  region = entry.region;
}

if ((deployTarget === 'shared' || deployTarget === 'admin') && !region) {
  console.error('REGION required for deploy-shared / deploy-admin');
  process.exit(1);
}

if (deployTarget === 'client' && !client) {
  console.error('CLIENT required when DEPLOY_TARGET=client');
  process.exit(1);
}

const stacks = [];

if (deployTarget === 'oidc') {
  stacks.push(oidcStackName(env, region ?? PRIMARY_REGION));
}

if (deployTarget === 'shared' || deployTarget === 'all') {
  const regions =
    deployTarget === 'all' ? activeRegions() : [region ?? PRIMARY_REGION];
  for (const r of regions) {
    stacks.push(sharedStackName(env, r));
  }
}

if (deployTarget === 'admin' || deployTarget === 'all') {
  const regions =
    deployTarget === 'all' ? activeRegions() : [region ?? PRIMARY_REGION];
  for (const r of regions) {
    stacks.push(adminStackName(env, r));
  }
}

if (deployTarget === 'client' || deployTarget === 'all') {
  const entries = client ? CLIENTS.filter((c) => c.slug === client) : CLIENTS;
  for (const { slug, region: r } of entries) {
    stacks.push(clientStackName(env, r, slug));
  }
}

if (stacks.length === 0) {
  console.error('No stacks to deploy');
  process.exit(1);
}

const deployEnv = {
  ...process.env,
  AWS_MAX_ATTEMPTS: process.env.AWS_MAX_ATTEMPTS ?? '5',
  AWS_RETRY_MODE: process.env.AWS_RETRY_MODE ?? 'adaptive',
};
if (region) {
  deployEnv.REGION = region;
}

const args = [
  'deploy',
  ...stacks,
  '--require-approval',
  'never',
  '--asset-parallelism',
  'false',
  '--app',
  `npx tsx ${cdkApp}`,
];

if (process.env.AWS_PROFILE) {
  args.push('--profile', process.env.AWS_PROFILE);
}

if (dryRun) {
  console.log('cdk', args.join(' '));
  process.exit(0);
}

const cdkCli = resolve(infraDir, '../../node_modules/aws-cdk/bin/cdk');

const result = spawnSync('node', [cdkCli, ...args], {
  stdio: 'inherit',
  env: deployEnv,
  cwd: infraDir,
  shell: false,
});

if (result.error) {
  console.error(`Failed to run cdk: ${result.error.message}`);
  console.error('Ensure AWS CDK is installed (pnpm exec cdk --version).');
  process.exit(1);
}

process.exit(result.status ?? 1);
