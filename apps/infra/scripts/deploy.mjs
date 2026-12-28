#!/usr/bin/env node
/**
 * CLM deploy orchestrator — builds artifacts with correct VITE_* URLs, then CDK deploy.
 *
 * Usage:
 *   node scripts/deploy.mjs acme-dev [options]
 *   node scripts/deploy.mjs build|shared|admin|client [options]
 *
 * Loads: <repo>/.env and apps/infra/.env (optional create-time secret seeds).
 */
import { spawnSync } from 'node:child_process';
import { config as loadEnv } from 'dotenv';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adminDeployUrls, clientDeployUrls } from './domains.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const INFRA_DIR = resolve(__dirname, '..');
const REPO_ROOT = resolve(INFRA_DIR, '../..');

// Keep in sync with lib/clients.config.ts
const CLIENTS = [
  { slug: 'acme', region: 'ap-southeast-2' },
  { slug: 'dhofar', region: 'ap-southeast-2' },
  { slug: 'globex', region: 'eu-west-1' },
];

const STAGES = ['dev', 'qa', 'prod'];
const DEFAULT_REGION = 'ap-southeast-2';

const HELP = `
CLM deploy script (apps/infra/scripts/deploy.mjs)

Commands:
  acme-dev   Full dev pipeline: shared → admin → acme client (ap-southeast-2)
  build      Build all deploy artifacts (SPAs, Lambdas, migrate image)
  shared     Deploy shared stack only (VPC + admin Aurora)
  admin      Build + deploy admin stack for one region
  client     Build + deploy one client stack
  oidc       Deploy GitHub Actions OIDC provider + IAM deployment role

Options:
  --env, --stage <stage> dev | qa | prod (default: dev)
  --region <region>    AWS region for shared/admin (default: ap-southeast-2)
  --client <slug>      Client slug for "client" / "build" (default: acme)
  --skip-shared        Skip shared deploy in acme-dev (stack already exists)
  --skip-build         Skip build step (CDK deploy only)
  --dry-run            Print steps without executing
  -h, --help           Show this help

Optional env (apps/infra/.env) — seeded into app-secrets on first create only:
  BETTER_AUTH_SECRET, GEMINI_API_KEY, GOOGLE_CLOUD_PROJECT, ...
  After deploy, edit {client}/{stage}/app-secrets in Secrets Manager.

Prerequisite: CDK bootstrapped in target account/region.
  cd apps/infra && pnpm exec cdk bootstrap aws://ACCOUNT/REGION
`.trim();

function parseArgs(argv) {
  const opts = {
    env: 'dev',
    region: DEFAULT_REGION,
    client: 'acme',
    skipShared: false,
    skipBuild: false,
    dryRun: false,
    help: false,
  };
  const positional = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '--env' || arg === '--stage') {
      opts.env = argv[++i];
    } else if (arg === '--region') {
      opts.region = argv[++i];
    } else if (arg === '--client') {
      opts.client = argv[++i];
    } else if (arg === '--profile') {
      opts.profile = argv[++i];
      process.env.AWS_PROFILE = opts.profile;
    } else if (arg === '--skip-shared') {
      opts.skipShared = true;
    } else if (arg === '--skip-build') {
      opts.skipBuild = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (!arg.startsWith('-')) {
      positional.push(arg);
    } else {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    }
  }

  return { command: positional[0], opts };
}

function bootstrapEnv() {
  const initialProfile = process.env.AWS_PROFILE;
  loadEnv({ path: resolve(REPO_ROOT, '.env') });
  loadEnv({ path: resolve(INFRA_DIR, '.env') });
  if (initialProfile) {
    process.env.AWS_PROFILE = initialProfile;
  }
}

function assertStage(stage) {
  if (!STAGES.includes(stage)) {
    console.error(`Invalid --env: ${stage}. Use: ${STAGES.join(' | ')}`);
    process.exit(1);
  }
}

function getClient(slug) {
  const entry = CLIENTS.find((c) => c.slug === slug);
  if (!entry) {
    console.error(
      `Unknown client: ${slug}. Known: ${CLIENTS.map((c) => c.slug).join(', ')}`,
    );
    process.exit(1);
  }
  return entry;
}

const SECRET_SEED_KEYS = [
  'BETTER_AUTH_SECRET',
  'GEMINI_API_KEY',
  'GOOGLE_API_KEY',
  'AUTH0_CLIENT_SECRET',
];

function redactEnv(env) {
  const copy = { ...env };
  for (const key of SECRET_SEED_KEYS) {
    if (copy[key]) copy[key] = '***';
  }
  return copy;
}

function log(step, detail = '') {
  console.log(detail ? `\n▶ ${step} — ${detail}` : `\n▶ ${step}`);
}

function run(cmd, args, extraEnv = {}, cwd = REPO_ROOT) {
  const env = { ...process.env, ...extraEnv };
  const display = [cmd, ...args].join(' ');
  console.log(`  $ ${display}`);

  const result = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    env,
    shell: process.platform === 'win32',
  });

  if (result.status !== 0) {
    console.error(`\n✗ Failed: ${display}`);
    if (result.error) {
      console.error(`  ${result.error.message}`);
    }
    process.exit(result.status ?? 1);
  }
}

function baseDeployEnv(stage, region) {
  /** Optional — only used to seed app-secrets on first CDK create. */
  const seed = {};
  for (const key of [
    'BETTER_AUTH_SECRET',
    'GEMINI_MODEL',
    'GEMINI_VERTEXAI',
    'GEMINI_API_KEY',
    'GEMINI_ENABLED',
    'GOOGLE_API_KEY',
    'GOOGLE_CLOUD_PROJECT',
    'GOOGLE_CLOUD_LOCATION',
    'GOOGLE_APPLICATION_CREDENTIALS',
    'AUTH0_ENABLED',
    'AUTH0_DOMAIN',
    'AUTH0_CLIENT_ID',
    'AUTH0_CLIENT_SECRET',
    'AUTH0_DISABLE_SIGNUP',
  ]) {
    if (process.env[key]) seed[key] = process.env[key];
  }
  return { ENV: stage, REGION: region, ...seed };
}

function buildArtifacts(stage, clientSlug, adminRegion, dryRun) {
  const adminUrls = adminDeployUrls(stage, adminRegion);
  const clientUrls = clientDeployUrls(stage, clientSlug, adminRegion);
  const viteEnv = {
    VITE_ADMIN_API_URL: adminUrls.VITE_ADMIN_API_URL,
    VITE_API_URL: clientUrls.VITE_API_URL,
    VITE_AUTH0_ENABLED: process.env.VITE_AUTH0_ENABLED ?? 'true',
    VITE_APP_URL: process.env.VITE_APP_URL ?? clientUrls.clientWebUrl,
  };

  log('Build', `admin API → ${adminUrls.VITE_ADMIN_API_URL}`);
  console.log(`         client API → ${clientUrls.VITE_API_URL}`);
  console.log(`         auth0 enabled → ${viteEnv.VITE_AUTH0_ENABLED}`);
  console.log(`         app URL → ${viteEnv.VITE_APP_URL}`);

  if (dryRun) {
    return;
  }

  run('pnpm', [
    'nx',
    'run-many',
    '--target=prisma-generate',
    '--no-cloud',
  ]);
  run('pnpm', ['nx', 'build', 'admin-web', '--skip-nx-cache'], viteEnv);
  run('pnpm', ['nx', 'build', 'client-web', '--skip-nx-cache'], viteEnv);
  run('pnpm', ['nx', 'build-lambda', 'admin-api', '--skip-nx-cache']);
  run('pnpm', ['nx', 'build-lambda', 'client-api', '--skip-nx-cache']);
  run('pnpm', ['nx', 'build-lambda', 'notification-worker', '--skip-nx-cache']);
  run('pnpm', ['nx', 'build-lambda', 'scheduled-jobs-worker', '--skip-nx-cache']);
  run('pnpm', ['nx', 'run', 'db-migrate-lambda:build-image']);
}

function deployOidc(stage, region, dryRun) {
  log('Deploy OIDC provider + role', `${stage} / ${region}`);
  const env = baseDeployEnv(stage, region);
  if (dryRun) {
    console.log('  ', redactEnv(env));
    return;
  }
  run(
    'node',
    ['scripts/cdk-deploy.mjs'],
    { ...env, DEPLOY_TARGET: 'oidc', CDK_APP: join('bin', 'app.ts') },
    INFRA_DIR,
  );
}

function deployShared(stage, region, dryRun) {
  log('Deploy shared', `${stage} / ${region}`);
  const env = baseDeployEnv(stage, region);
  if (dryRun) {
    console.log('  ', redactEnv(env));
    return;
  }
  run(
    'node',
    ['scripts/cdk-deploy.mjs'],
    { ...env, DEPLOY_TARGET: 'shared', CDK_APP: join('bin', 'shared.ts') },
    INFRA_DIR,
  );
}

function deployAdmin(stage, region, dryRun) {
  const urls = adminDeployUrls(stage, region);
  log('Deploy admin', urls.adminWebUrl);
  const env = {
    ...baseDeployEnv(stage, region),
    ...urls,
    VITE_ADMIN_API_URL: urls.VITE_ADMIN_API_URL,
  };
  if (dryRun) {
    console.log('  ', redactEnv(env));
    return;
  }
  run(
    'node',
    ['scripts/cdk-deploy.mjs'],
    { ...env, DEPLOY_TARGET: 'admin', CDK_APP: join('bin', 'admin.ts') },
    INFRA_DIR,
  );
}

function deployClient(stage, clientSlug, adminRegion, dryRun) {
  const { region } = getClient(clientSlug);
  const urls = clientDeployUrls(stage, clientSlug, adminRegion);
  log('Deploy client', `${clientSlug} → ${urls.clientWebUrl}`);
  const env = {
    ...baseDeployEnv(stage, region),
    CLIENT: clientSlug,
    ...urls,
    VITE_API_URL: urls.VITE_API_URL,
    VITE_ADMIN_API_URL: urls.VITE_ADMIN_API_URL,
  };
  if (dryRun) {
    console.log('  ', redactEnv(env));
    return;
  }
  run(
    'node',
    ['scripts/cdk-deploy.mjs'],
    {
      ...env,
      DEPLOY_TARGET: 'client',
      CDK_APP: join('bin', 'clients', `${clientSlug}.ts`),
    },
    INFRA_DIR,
  );
}

function cmdBuild(opts) {
  assertStage(opts.env);
  buildArtifacts(opts.env, opts.client, opts.region, opts.dryRun);
}

function cmdShared(opts) {
  assertStage(opts.env);
  deployShared(opts.env, opts.region, opts.dryRun);
}

function cmdAdmin(opts) {
  assertStage(opts.env);
  if (!opts.skipBuild) {
    buildArtifacts(opts.env, opts.client, opts.region, opts.dryRun);
  }
  deployAdmin(opts.env, opts.region, opts.dryRun);
}

function cmdClient(opts) {
  assertStage(opts.env);
  getClient(opts.client);
  if (!opts.skipBuild) {
    buildArtifacts(opts.env, opts.client, opts.region, opts.dryRun);
  }
  deployClient(opts.env, opts.client, opts.region, opts.dryRun);
}

function cmdOidc(opts) {
  assertStage(opts.env);
  deployOidc(opts.env, opts.region, opts.dryRun);
}

function cmdAcmeDev(opts) {
  assertStage(opts.env);
  if (opts.env !== 'dev' || opts.region !== DEFAULT_REGION) {
    console.warn(
      '  (warn) acme-dev is tuned for dev + ap-southeast-2; custom domains may not apply elsewhere',
    );
  }
  const clientSlug = opts.client ?? 'acme';
  const urls = clientDeployUrls(opts.env, clientSlug, opts.region);
  log(
    `${clientSlug}-${opts.env} pipeline`,
    `${urls.clientWebUrl} + admin-clm-${opts.region.replace(/-/g, '')}`,
  );

  if (!opts.skipBuild) {
    buildArtifacts(opts.env, clientSlug, opts.region, opts.dryRun);
  }
  if (!opts.skipShared) {
    deployShared(opts.env, opts.region, opts.dryRun);
  } else {
    log('Skip shared', 'stack assumed to exist');
  }
  deployAdmin(opts.env, opts.region, opts.dryRun);
  deployClient(opts.env, clientSlug, opts.region, opts.dryRun);

  log('Done', 'Seed admin DB Client + ClientStack rows if first deploy');
  console.log(
    `  Admin:  ${adminDeployUrls(opts.env, opts.region).adminWebUrl}`,
  );
  console.log(`  Acme:   ${urls.clientWebUrl}`);
}

const COMMANDS = {
  'acme-dev': cmdAcmeDev,
  pipeline: cmdAcmeDev,
  build: cmdBuild,
  shared: cmdShared,
  admin: cmdAdmin,
  client: cmdClient,
  oidc: cmdOidc,
};

function main() {
  bootstrapEnv();
  const { command, opts } = parseArgs(process.argv.slice(2));

  if (opts.help || !command) {
    console.log(HELP);
    process.exit(command ? 0 : 1);
  }

  const handler = COMMANDS[command];
  if (!handler) {
    console.error(`Unknown command: ${command}\n\n${HELP}`);
    process.exit(1);
  }

  handler(opts);
}

main();
