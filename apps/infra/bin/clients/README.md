# Client CDK apps

Each tenant has `bin/clients/{slug}.ts` with **slug** and **home region** as constants. One file defines dev, qa, and prod stacks in that region.

Stack naming: `{env}-{regionToken}-{slug}-clm` (e.g. `dev-apsoutheast2-acme-clm`, `dev-euwest1-globex-clm`).

**Prerequisite:** CDK bootstrap + shared + admin deployed in the client's region.

| Client | Region           |
| ------ | ---------------- |
| acme   | `ap-southeast-2` |
| globex | `eu-west-1`      |

## Bootstrap a new region (first)

Required **once per AWS account + region** before any CDK deploy there.

```sh
cd apps/infra
cdk bootstrap aws://324711057136/NEW_REGION   # dev
cdk bootstrap aws://881004720704/NEW_REGION   # qa
cdk bootstrap aws://763307544314/NEW_REGION   # prod
```

Then update the repo:

1. [`lib/regions.config.ts`](../../lib/regions.config.ts) — `supportedRegions` + `regionAvailabilityZones`
2. [`cdk.context.json`](../../cdk.context.json) — AZ entries per account for the new region
3. `npx nx run infra:synth` — confirm templates synthesize

Deploy regional shared + admin before any client in that region:

```sh
ENV=dev REGION=NEW_REGION npx nx run infra:deploy-shared --configuration=dev
ENV=dev REGION=NEW_REGION npx nx run infra:deploy-admin --configuration=dev
```

See the main [README deploy section](../../../README.md#add-a-new-region) for the full checklist.

## Deploy a client

```sh
# Recommended: full acme dev pipeline (build + shared + admin + acme)
pnpm deploy:acme-dev

# If shared stack already exists:
pnpm nx run infra:deploy-acme-dev --configuration=skip-shared

# Individual steps (see scripts/deploy.mjs --help)
node scripts/deploy.mjs build
node scripts/deploy.mjs shared --env dev --region ap-southeast-2
node scripts/deploy.mjs admin --env dev --region ap-southeast-2
node scripts/deploy.mjs client --env dev --client acme

# Low-level CDK wrapper (used by deploy.mjs)
ENV=dev REGION=ap-southeast-2 npx nx run infra:deploy-shared --configuration=dev
ENV=dev REGION=ap-southeast-2 npx nx run infra:deploy-admin --configuration=dev
ENV=dev npx nx run infra:deploy-client:acme
```

## Add a new client

1. Copy `acme.ts` → `bin/clients/{slug}.ts`; set `CLIENT` and `REGION`.
2. Register in [`lib/clients.config.ts`](../../lib/clients.config.ts).
3. Register in [`scripts/cdk-deploy.mjs`](../../scripts/cdk-deploy.mjs) `CLIENTS` array.
4. Optional: `deploy-client:{slug}` in `package.json`.
5. If `REGION` is new, complete [Bootstrap a new region](#bootstrap-a-new-region-first) first.
6. Seed regional admin DB: `Client` row with matching `slug` and `region`.
7. `ENV=dev npx nx run infra:deploy-client:{slug}`

## Layout

```
bin/
  shared.ts         # REGION env → shared stacks (all stages)
  admin.ts          # REGION env → admin stacks (imports shared)
  app.ts            # CI synth-all (all regions from clients.config)
  clients/
    acme.ts         # REGION = ap-southeast-2
    globex.ts       # REGION = eu-west-1
lib/
  clients.config.ts   # slug + region registry
  regions.config.ts   # supported regions + AZ pins
utils/
  stages.ts         # ENV → AWS account mapping
```

Domains
Dev
acme-clm.dev.sstcloud.app
acme-clm.dev-api.sstcloud.app

admin-clm-apsoutheast2.dev.sstcloud.app
admin-clm-apsoutheast2.dev-api.sstcloud.app

Prod
clm.sstcloud.app
clm-api.sstcloud.app

admin.clm.sstcloud.app
admin.clm-api.sstcloud.app
acme.clm.sstcloud.app
acme.clm-api.sstcloud.app
