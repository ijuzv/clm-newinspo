# Contract Lifecycle Management (CLM)

Multi-tenant **contract lifecycle management** platform built as an **Nx monorepo**. Each customer (tenant) gets their own database, API, and SPA. A separate **admin control plane** manages clients and global configuration. Everything deploys to **AWS** (Lambda, Aurora, S3, CloudFront) via **CDK**.

This README is written for someone new to the repo: what it is, how pieces connect, how to run it locally, and how to deploy it.

---

## Table of contents

1. [What you are looking at](#what-you-are-looking-at)
2. [Architecture overview](#architecture-overview)
3. [Monorepo layout](#monorepo-layout)
4. [Tech stack](#tech-stack)
5. [Prerequisites](#prerequisites)
6. [Quick start (local)](#quick-start-local)
7. [Local development (detailed)](#local-development-detailed)
8. [Authentication flow](#authentication-flow)
9. [Database & schema workflow](#database--schema-workflow)
10. [Notifications](#notifications)
11. [Build artifacts](#build-artifacts)
12. [AWS infrastructure](#aws-infrastructure)
13. [Deploy to AWS](#deploy-to-aws)
14. [Environment variables](#environment-variables)
15. [Add a region or client](#add-a-region-or-client)
16. [Command reference](#command-reference)
17. [Troubleshooting](#troubleshooting)

---

## What you are looking at

The platform has **two planes**:

| Plane                     | Who uses it                 | Apps                        | Database                            |
| ------------------------- | --------------------------- | --------------------------- | ----------------------------------- |
| **Client (tenant)**       | End users of a customer org | `client-web` + `client-api` | Tenant Aurora (`clm`)               |
| **Admin (control plane)** | Internal operators          | `admin-web` + `admin-api`   | Regional admin Aurora (`clm_admin`) |

Each **client** (e.g. `acme`, `globex`) is pinned to a **home AWS region**. Regions that host clients get a full footprint: shared VPC, admin stack, and one stack per client.

```mermaid
flowchart TB
  subgraph Users
    CU[Client users]
    AU[Admin users]
  end

  subgraph TenantPlane["Client plane (per tenant)"]
    CW[client-web SPA]
    CA[client-api NestJS Lambda]
    TDB[(Tenant Aurora)]
    S3[(Documents S3)]
  end

  subgraph AdminPlane["Admin plane (per region)"]
    AW[admin-web SPA]
    AA[admin-api NestJS Lambda]
    ADB[(Admin Aurora)]
  end

  CU --> CW --> CA
  CA --> TDB
  CA --> S3
  CA -.->|config lookup| ADB

  AU --> AW --> AA
  AA --> ADB
```

**Auth** uses [Better Auth](https://better-auth.com) on both APIs. SPAs talk to their API via `better-auth/react`.

**Schema** is owned by **Flyway** SQL migrations. **Prisma** is ORM-only: run `db pull` after migrations to refresh `schema.prisma`, then `prisma generate`.

---

## Architecture overview

### AWS stacks (per environment)

Three stack **types**, deployed in order within each region:

```mermaid
flowchart LR
  S[1. shared-clm] --> A[2. admin-clm]
  A --> C1[3. acme-clm]
  A --> C2[3. globex-clm]

  S -.- S1[VPC + admin Aurora]
  A -.- A1[admin-api + admin SPA + migrate Lambda]
  C1 -.- C11[tenant DB + client-api + SPA + S3 + migrate]
  C2 -.- C21[tenant DB + client-api + SPA + S3 + migrate]
```

**Stack naming:** `{env}-{regionToken}-{name}-clm`

- `regionToken` = region without hyphens (`ap-southeast-2` → `apsoutheast2`)
- Examples: `dev-apsoutheast2-shared-clm`, `dev-apsoutheast2-admin-clm`, `dev-apsoutheast2-acme-clm`

### Multi-region layout (today)

| Client   | Home region      | Example dev stack           |
| -------- | ---------------- | --------------------------- |
| `acme`   | `ap-southeast-2` | `dev-apsoutheast2-acme-clm` |
| `globex` | `eu-west-1`      | `dev-euwest1-globex-clm`    |

Config is in `[apps/infra/lib/clients.config.ts](apps/infra/lib/clients.config.ts)`.

### Deploy-time database migrations

Before API Lambdas come up, a **Flyway container Lambda** runs via a CloudFormation custom resource:

```mermaid
sequenceDiagram
  participant CDK as CDK deploy
  participant CFN as CloudFormation
  participant Mig as db-migrate-lambda
  participant SM as Secrets Manager
  participant DB as Aurora PostgreSQL

  CDK->>CFN: Create/update stack
  CFN->>Mig: Custom resource (Create/Update)
  Mig->>SM: Get DB credentials
  Mig->>DB: flyway migrate
  DB-->>Mig: flyway_schema_history updated
  Mig-->>CFN: SUCCESS
  CFN->>CFN: Create API Lambda (depends on migrate)
```

- SQL lives in `libs/admin-database/flyway/sql/` and `libs/client-database/flyway/sql/`
- **Docker required** on the machine running CDK (image is built during deploy)
- Image is built for **linux/amd64** (Lambda x86_64) even on Apple Silicon

### Dev domains (reference)

| Env  | Client SPA                  | Client API                      | Admin SPA                                 | Admin API                                     |
| ---- | --------------------------- | ------------------------------- | ----------------------------------------- | --------------------------------------------- |
| dev  | `acme-clm.dev.sstcloud.app` | `acme-clm.dev-api.sstcloud.app` | `admin-clm-apsoutheast2.dev.sstcloud.app` | `admin-clm-apsoutheast2.dev-api.sstcloud.app` |
| prod | `acme.clm.sstcloud.app`     | `acme.clm-api.sstcloud.app`     | `admin.clm.sstcloud.app`                  | `admin.clm-api.sstcloud.app`                  |

---

## Monorepo layout

```mermaid
flowchart TB
  subgraph Apps["apps/"]
    CW[client-web]
    CA[client-api]
    AW[admin-web]
    AA[admin-api]
    INF[infra CDK]
    DM[db-migrate-lambda]
  end

  subgraph Libs["libs/"]
    CD[client-database]
    AD[admin-database]
    AUTH[auth]
    LANG[language]
    NA[notification-admin]
    NT[notification-tenant]
    NUI[notification-ui]
  end

  subgraph Worker["apps/notification-worker"]
    NW[notification-worker]
  end

  CW --> LANG
  AW --> LANG
  CW --> NUI
  AW --> NUI
  CA --> CD
  CA --> AUTH
  CA --> NT
  AA --> AD
  AA --> AUTH
  AA --> NA
  NW --> NA
  NW --> NT
  INF --> DM
  INF --> NW
  DM --> CD
  DM --> AD
```

### Projects

| Nx project            | Path                       | Role                                       |
| --------------------- | -------------------------- | ------------------------------------------ |
| `client-web`          | `apps/client-web`          | Tenant React SPA (Vite, TanStack Router)   |
| `client-api`          | `apps/client-api`          | Tenant NestJS API → AWS Lambda             |
| `admin-web`           | `apps/admin-web`           | Admin React SPA                            |
| `admin-api`           | `apps/admin-api`           | Admin NestJS API → AWS Lambda              |
| `infra`               | `apps/infra`               | AWS CDK stacks                             |
| `db-migrate-lambda`   | `apps/db-migrate-lambda`   | Flyway migrate Lambda (Docker image)       |
| `notification-worker` | `apps/notification-worker` | Outbox poller + delivery Lambda            |
| `client-database`     | `libs/client-database`     | Tenant Flyway SQL + Prisma client          |
| `admin-database`      | `libs/admin-database`      | Admin Flyway SQL + Prisma client           |
| `auth`                | `libs/auth`                | Shared Better Auth factory + SQL generator |
| `language`            | `libs/language`            | Shared i18next (en/es)                     |
| `notification-admin`  | `libs/notification/admin`  | Admin-plane emit + query (outbox)          |
| `notification-tenant` | `libs/notification/tenant` | Tenant-plane emit + query (outbox)         |
| `notification-ui`     | `libs/notification/ui`     | Notification bell + hooks for SPAs         |

### Key directories

```
contract-lifecycle-management/
├── apps/
│   ├── client-web/          # Tenant SPA (port 4200)
│   ├── client-api/          # Tenant API (port 3000)
│   ├── admin-web/           # Admin SPA (port 4201)
│   ├── admin-api/           # Admin API (port 3001)
│   ├── infra/               # CDK (bin/, lib/, scripts/)
│   ├── db-migrate-lambda/   # Flyway Lambda Dockerfile + handler
│   └── notification-worker/ # Outbox poller + delivery processor
├── libs/
│   ├── client-database/
│   │   ├── flyway/sql/      # V1__*.sql … (source of truth)
│   │   └── prisma/          # schema.prisma (from db pull)
│   ├── admin-database/
│   │   ├── flyway/sql/
│   │   └── prisma/
│   ├── notification/        # core, channels, providers, templates, admin, tenant, ui
│   └── auth/
├── docs/
│   └── notification-architecture.md
├── docker-compose.yml       # Local Postgres × 2
├── .env.example             # Copy to .env for local dev
└── nx.json                  # Nx workspace config
```

---

## Tech stack

| Layer       | Technology                                                     |
| ----------- | -------------------------------------------------------------- |
| Monorepo    | Nx 23, npm/pnpm workspaces                                     |
| Frontends   | React 19, Vite, TanStack Router/Query/Form, HeroUI, Tailwind 4 |
| Backends    | NestJS 11, Better Auth, Prisma 7                               |
| Databases   | PostgreSQL 16 (local Docker / Aurora in AWS)                   |
| Migrations  | Flyway 11 (SQL files + `flyway_schema_history`)                |
| ORM         | Prisma (`db pull` + `generate` only — not migrate)             |
| AWS runtime | Lambda Node 22, API Gateway HTTP API, S3, CloudFront           |
| IaC         | AWS CDK (TypeScript)                                           |

---

## Prerequisites

| Tool        | Version / notes                                                  |
| ----------- | ---------------------------------------------------------------- |
| **Node.js** | 24+                                                              |
| **pnpm**    | Lockfile is `pnpm-lock.yaml`; use `pnpm nx …`                    |
| **Docker**  | Local Postgres, Flyway CLI (via Docker), CDK migrate image build |
| **AWS CLI** | For deploy; credentials for target account                       |
| **CDK**     | Installed via workspace (`aws-cdk` in root `package.json`)       |

---

## Quick start (local)

Get from zero to running apps in ~5 minutes:

```sh
# 1. Install dependencies
pnpm install

# 2. Start databases
docker compose up -d

# 3. Environment
cp .env.example .env

# 4. Apply schema + generate Prisma clients
pnpm nx run admin-database:flyway-migrate
pnpm nx run admin-database:db-pull
pnpm nx run client-database:flyway-migrate
pnpm nx run client-database:db-pull
pnpm nx run-many -t prisma-generate -p client-database,admin-database
pnpm nx run client-database:prisma-studio   # browse tenant data in browser

# 5. Seed dev client in admin DB (psql or any SQL client on :6081)
# See SQL in "Seed local admin client" below

# 6. Run all four apps
pnpm nx run-many -t serve --projects="client-web,client-api,admin-web,admin-api" --parallel=4
```

**Open in browser:**

| App        | URL                                                    |
| ---------- | ------------------------------------------------------ |
| Client SPA | [http://localhost:4200](http://localhost:4200)         |
| Client API | [http://localhost:3000/api](http://localhost:3000/api) |
| Admin SPA  | [http://localhost:4201](http://localhost:4201)         |
| Admin API  | [http://localhost:3001/api](http://localhost:3001/api) |

Sign up via the SPA sign-up page (Better Auth creates users in the local DB).

---

## Local development (detailed)

### Docker Compose

Two Postgres instances mirror production's split between tenant and admin data:

```mermaid
flowchart LR
  subgraph Docker
    P1[(postgres :6080\nclm tenant)]
    P2[(postgres-admin :6081\nclm_admin)]
  end

  CA[client-api] --> P1
  AA[admin-api] --> P2
  AA -.->|also reads global config| P2
  CA -.->|CLIENT_SLUG lookup| P2
```

```sh
docker compose up -d      # start
docker compose down       # stop
docker compose down -v    # stop + wipe volumes (fresh DB)
```

| Service          | Host port | Database    | Used by                                  |
| ---------------- | --------- | ----------- | ---------------------------------------- |
| `postgres`       | 6080      | `clm`       | `client-api`, tenant Prisma              |
| `postgres-admin` | 6081      | `clm_admin` | `admin-api`, admin Prisma, client config |

Connection strings are in `.env.example` (`DATABASE_URL`, `GLOBAL_DATABASE_URL`).

### Environment files

Nx loads env automatically for every `nx` task ([docs](https://nx.dev/docs/guides/tips-n-tricks/define-environment-variables)).

1. **Root** `.env` (from `.env.example`) — enough for most local work
2. **Optional per-app overrides** — higher priority than root:

- `apps/client-api/.env` — different `BETTER_AUTH_URL`
- `apps/admin-api/.env`
- `apps/infra/.env` — CDK deploy secrets

### Seed local admin client

After admin Flyway migrate, register a dev tenant so `client-api` can resolve config:

```sql
-- Connect to clm_admin on localhost:6081
INSERT INTO "Client" (id, slug, name, region, status, "createdAt", "updatedAt")
VALUES ('dev_client', 'dev', 'Local Dev', 'ap-southeast-2', 'active', NOW(), NOW())
ON CONFLICT DO NOTHING;
```

`CLIENT_SLUG=dev` in `.env` must match the `slug` column.

### Run individual apps

```sh
pnpm nx serve client-web    # :4200
pnpm nx serve client-api    # :3000
pnpm nx serve admin-web     # :4201
pnpm nx serve admin-api     # :3001
```

### Run subsets

```sh
# Client stack only
pnpm nx run-many -t serve -p client-web,client-api --parallel=2

# Admin stack only
pnpm nx run-many -t serve -p admin-web,admin-api --parallel=2
```

### Boneyard loading skeletons

Home-page tables use [boneyard-js](https://boneyard.vercel.app/install) skeletons (committed under `apps/*/src/bones/`).

Regenerate after layout changes (sign in on `/` first):

```sh
pnpm nx serve client-web --port=4200
cd apps/client-web && npx boneyard-js build --url http://localhost:4200

pnpm nx serve admin-web --port=4201
cd apps/admin-web && npx boneyard-js build --url http://localhost:4201
```

First run may need `npx playwright install chromium`.

---

## Authentication flow

CLM implements a secure, enterprise dual-track authentication model built on top of **Better Auth** (`better-auth` v1.x) and PostgreSQL:

```mermaid
sequenceDiagram
  autonumber
  actor Emp as Employee / Admin
  actor Ven as External Vendor
  participant SPA as client-web
  participant API as client-api
  participant Auth0 as Auth0 IdP (SSO)
  participant DB as PostgreSQL (auth + userAccess)

  alt Employee SSO Login
    Emp->>SPA: Click "Sign in as Employee"
    SPA->>Auth0: Redirect to Auth0 Universal Login (PKCE)
    Auth0-->>API: OAuth2 Callback (/api/auth/oauth2/callback/auth0)
    API->>DB: Link account to auth.user + ensure userProfile
    API-->>SPA: Set-Cookie session_token & Redirect to /
  else Vendor Login (Password Managed by CLM)
    Ven->>SPA: Click "Sign in to Vendor Portal"
    Ven->>SPA: Enter Vendor Email & Password
    SPA->>API: POST /api/auth/sign-in/email
    API->>DB: Verify credentials in auth.account
    API->>DB: Enforce userAccountType === 'external'
    API-->>SPA: Set-Cookie session_token & Redirect to /
  end
```

### User Lifecycles & Login Paths

| User Category                  | UI Action                               | Auth Provider                  | Password Managed By                | Account Type | Provisioning Model                                          |
| :----------------------------- | :-------------------------------------- | :----------------------------- | :--------------------------------- | :----------- | :---------------------------------------------------------- |
| **Employees / Staff / Admins** | `[ Sign in as Employee ]` or email form | **Auth0 SSO** (or local email) | **Auth0 / Corporate IdP**          | `internal`   | Pre-invited in User Management or JIT via Auth0             |
| **External Vendors**           | `[ Sign in to Vendor Portal ]`          | **CLM Local Credentials**      | **Managed by Us** (`auth.account`) | `external`   | Created exclusively via Vendor Management module            |
| **Public Self-Registration**   | _None_                                  | **Disabled**                   | N/A                                | N/A          | **Completely Removed** (`/sign-up` redirects to `/sign-in`) |

### Key Architectural Highlights:

1. **Public Sign-Up Disabled**: Self-service registration is completely removed. Navigating to `/sign-up` automatically redirects to `/sign-in`, and Better Auth on `client-api` rejects any direct API calls to `POST /api/auth/sign-up/email` with `EMAIL_PASSWORD_SIGN_UP_DISABLED`.
2. **Dedicated Vendor Portal**: Vendors access a separate, clean password-managed interface (`/sign-in?mode=vendor`). Strict role-enforcement guards prevent internal users from logging in through the vendor portal, and prevent vendors from bypassing the vendor portal.
3. **Database Hooks & User Profiles**: Better Auth runs in the `auth` schema of PostgreSQL. The `beforeCreateAuthUser` hook ensures a matching profile exists in `"userAccess"."userProfiles"` satisfying foreign-key constraints before creating the user session.
4. **Flyway & Auth Tables**: Auth tables (`auth.user`, `auth.account`, `auth.session`, `auth.verification`) are managed by Flyway migrations (`V*__auth_tables.sql`).

```sh
node libs/auth/scripts/generate-auth-sql.mjs admin   # → admin flyway/sql
node libs/auth/scripts/generate-auth-sql.mjs client  # → client flyway/sql
```

---

## Database & schema workflow

**Flyway owns the schema.** Prisma reflects it for type-safe queries in NestJS.

```mermaid
flowchart LR
  A[Add Vn__*.sql] --> B[flyway-migrate]
  B --> C[db-pull]
  C --> D[prisma-generate]
  D --> E[Apps use @clm/*-database]
```

### Migration files

| Database | SQL directory                      | Current versions           |
| -------- | ---------------------------------- | -------------------------- |
| Admin    | `libs/admin-database/flyway/sql/`  | V1–V6 (V6 = notifications) |
| Client   | `libs/client-database/flyway/sql/` | V1–V5 (V5 = notifications) |

Naming: `V{n}__description.sql` (Flyway convention).

### Standard schema change (local)

```sh
# 1. Add libs/admin-database/flyway/sql/V6__my_change.sql (or client equivalent)

# 2. Apply + sync Prisma
pnpm nx run admin-database:flyway-migrate
pnpm nx run admin-database:db-pull
pnpm nx run admin-database:prisma-generate

pnpm nx run client-database:flyway-migrate
pnpm nx run client-database:db-pull
pnpm nx run client-database:prisma-generate
```

### Inspect migration status

```sh
pnpm nx run admin-database:flyway-info
pnpm nx run client-database:flyway-info
```

### Browse data (Prisma Studio)

```sh
pnpm nx run admin-database:prisma-studio
pnpm nx run client-database:prisma-studio
```

### One-time baseline (existing AWS DBs)

If a database already has schema from old Prisma migrations but no `flyway_schema_history`:

```sh
pnpm nx run admin-database:flyway-baseline    # baseline at V5
pnpm nx run client-database:flyway-baseline   # baseline at V4
```

Run once per environment DB before the first Flyway deploy.

Test seed data (`testAdmin`, `testClient` tables) ships inside migration SQL — no separate seed script.

---

## Notifications

Transactional outbox notifications with admin/tenant plane separation. APIs emit via domain libs; a background worker delivers email, SMS, push, and in-app messages.

```mermaid
flowchart LR
  API[admin-api / client-api] -->|emit| Domain[notification-admin / notification-tenant]
  Domain -->|$transaction| DB[(Notification + Outbox)]
  Worker[notification-worker] -->|poll| DB
  Worker --> Ch[channels] --> Pr[providers]
```

**Full reference:** `[docs/notification-architecture.md](docs/notification-architecture.md)` — layers, event catalogs, module boundaries, local worker, CDK wiring, and how to add new event types.

**Quick commands:**

```sh
pnpm nx run notification-worker:build-lambda   # Lambda artifact for CDK
WORKER_PLANE=tenant pnpm nx run notification-worker:serve   # local poller
```

---

## Build artifacts

Build before CDK deploy (or use `deploy-*` targets — they build via Nx `dependsOn`).

```sh
pnpm nx run-many -t prisma-generate -p client-database,admin-database
pnpm nx build client-web
pnpm nx build admin-web
pnpm nx build-lambda client-api
pnpm nx build-lambda admin-api
pnpm nx run notification-worker:build-lambda
pnpm nx run db-migrate-lambda:build-image
```

| Artifact                   | Output path                                        |
| -------------------------- | -------------------------------------------------- |
| Client API Lambda          | `dist/apps/client-api-lambda`                      |
| Admin API Lambda           | `dist/apps/admin-api-lambda`                       |
| Notification worker Lambda | `dist/apps/notification-worker-lambda`             |
| DB migrate Lambda          | Docker image (`apps/db-migrate-lambda/Dockerfile`) |
| Client SPA                 | `dist/apps/client-web`                             |
| Admin SPA                  | `dist/apps/admin-web`                              |

**SPA build-time URLs** (baked into static assets):

```sh
VITE_API_URL=https://acme-clm.dev-api.sstcloud.app/api \
VITE_ADMIN_API_URL=https://admin-clm-apsoutheast2.dev-api.sstcloud.app/api \
pnpm nx build client-web admin-web
```

---

## AWS infrastructure

### Accounts

| Environment (`ENV`) | AWS account    |
| ------------------- | -------------- |
| `dev`               | `324711057136` |
| `qa`                | `881004720704` |
| `prod`              | `763307544314` |

From `[apps/infra/utils/stages.ts](apps/infra/utils/stages.ts)`.

### CDK entry points

| File                               | Purpose                 |
| ---------------------------------- | ----------------------- |
| `apps/infra/bin/app.ts`            | Synth all stacks (CI)   |
| `apps/infra/bin/shared.ts`         | Deploy shared stack     |
| `apps/infra/bin/admin.ts`          | Deploy admin stack      |
| `apps/infra/bin/clients/{slug}.ts` | Deploy one client stack |

### CDK bootstrap (once per account + region)

Before the **first** deploy in a new region:

```sh
cd apps/infra
cdk bootstrap aws://324711057136/ap-southeast-2   # dev
cdk bootstrap aws://881004720704/ap-southeast-2   # qa
cdk bootstrap aws://763307544314/ap-southeast-2    # prod
```

Repeat for each region (e.g. `eu-west-1`). Bootstrapping one region does **not** cover others.

---

## Deploy to AWS

### Nx deploy targets

| Target                  | Deploys                                                    |
| ----------------------- | ---------------------------------------------------------- |
| `infra:synth`           | Validate all CloudFormation templates (CI)                 |
| `infra:deploy-shared`   | VPC + admin Aurora for one `ENV` + `REGION`                |
| `infra:deploy-admin`    | Admin API + SPA + migrate Lambda                           |
| `infra:deploy-client`   | One client stack (region from client config)               |
| `infra:deploy-all`      | Shared + admin + all clients for one `ENV`                 |
| `infra:deploy-acme-dev` | Build + shared + admin + acme client (dev, ap-southeast-2) |
| `infra:diff`            | CDK diff                                                   |

Configurations: `--configuration=dev|qa|prod` sets `ENV`.

Client shortcuts: `infra:deploy-client:acme`, `infra:deploy-client:globex`.

### Full environment (dev)

```sh
ENV=dev pnpm nx run infra:deploy-all --configuration=dev
```

Builds apps (via `dependsOn`) and deploys every active region + client.

### Step-by-step (recommended for new regions)

**Acme dev (orchestrated — builds SPAs with correct** `VITE_`\* **URLs):**

```sh
# apps/infra/.env must contain BETTER_AUTH_SECRET
pnpm deploy:acme-dev

# Shared stack already deployed:
pnpm nx run infra:deploy-acme-dev --configuration=skip-shared

# Preview steps:
cd apps/infra && node scripts/deploy.mjs acme-dev --dry-run
```

```sh
# 0. Bootstrap (once per account/region)
cd apps/infra && cdk bootstrap aws://324711057136/eu-west-1

# 1. ap-southeast-2 (acme)
ENV=dev REGION=ap-southeast-2 pnpm nx run infra:deploy-shared --configuration=dev
ENV=dev REGION=ap-southeast-2 pnpm nx run infra:deploy-admin --configuration=dev
ENV=dev pnpm nx run infra:deploy-client:acme

# 2. eu-west-1 (globex)
ENV=dev REGION=eu-west-1 pnpm nx run infra:deploy-shared --configuration=dev
ENV=dev REGION=eu-west-1 pnpm nx run infra:deploy-admin --configuration=dev
ENV=dev pnpm nx run infra:deploy-client:globex
```

`REGION` is **required** for `deploy-shared` and `deploy-admin`. For `deploy-client`, region is inferred from `[clients.config.ts](apps/infra/lib/clients.config.ts)`.

### Deploy one client only

After shared + admin exist in that client's region:

```sh
ENV=dev pnpm nx run infra:deploy-client:acme
ENV=prod pnpm nx run infra:deploy-client:globex --configuration=prod
```

### Post-deploy: register client in admin DB

```sql
INSERT INTO "Client" (id, slug, name, region, status, "createdAt", "updatedAt")
VALUES ('acme', 'acme', 'Acme Corp', 'ap-southeast-2', 'active', NOW(), NOW())
ON CONFLICT DO NOTHING;
```

### Deploy prerequisites checklist

- [ ] AWS credentials for target account
- [ ] CDK bootstrapped in target region(s)
- [ ] `BETTER_AUTH_SECRET` set (required for prod; injected into Lambda)
- [ ] `VITE_*` URLs set before SPA build (CI)
- [ ] **Docker running** on deploy machine (migrate Lambda image build)
- [ ] `db-migrate-lambda:build-image` ran (included in `deploy-*` via `dependsOn`)

### If migration fails on deploy

Check CloudWatch logs for the `DatabaseMigrate` Lambda in the stack. Common issues:

- Aurora not reachable from VPC (security groups)
- Wrong credentials in Secrets Manager
- Flyway version conflict (check `flyway_schema_history`)
- Need one-time `flyway-baseline` on legacy databases

### Direct CDK (advanced)

```sh
cd apps/infra
ENV=dev REGION=ap-southeast-2 DEPLOY_TARGET=shared CDK_APP=bin/shared.ts node scripts/cdk-deploy.mjs
cdk deploy dev-apsoutheast2-shared-clm --app "npx tsx bin/shared.ts"
```

---

## Environment variables

### Local (root `.env`)

| Variable               | Used by                   | Purpose                                         |
| ---------------------- | ------------------------- | ----------------------------------------------- |
| `DATABASE_URL`         | client-api, tenant Prisma | `postgresql://clm:clm@localhost:6080/clm`       |
| `GLOBAL_DATABASE_URL`  | admin-api, admin Prisma   | `postgresql://clm:clm@localhost:6081/clm_admin` |
| `CLIENT_SLUG`          | client-api                | Tenant slug for `GET /api/config`               |
| `BETTER_AUTH_SECRET`   | all APIs                  | Shared auth secret                              |
| `BETTER_AUTH_URL`      | per API                   | Override in `apps/*-api/.env` if needed         |
| `AUTH_TRUSTED_ORIGINS` | APIs                      | Extra SPA origins (comma-separated)             |
| `VITE_API_URL`         | client-web build          | Client API base URL                             |
| `VITE_ADMIN_API_URL`   | admin-web build           | Admin API base URL                              |
| `VITE_AUTH0_ENABLED`   | client-web build          | Toggle to show "Sign in as Employee" (Auth0)    |
| `VITE_APP_URL`         | client-web build          | SPA base origin for OAuth redirects             |
| `AUTH0_ENABLED`        | client-api                | Enable Auth0 provider in Better Auth            |
| `AUTH0_DOMAIN`         | client-api                | Auth0 tenant domain (e.g. `*.us.auth0.com`)     |
| `AUTH0_CLIENT_ID`      | client-api                | Auth0 application client ID                     |
| `AUTH0_CLIENT_SECRET`  | client-api                | Auth0 application client secret                 |
| `AUTH0_DISABLE_SIGNUP` | client-api                | Set `false` for JIT provisioning; `true` strict |

### CDK operator (shell / CI)

| Variable             | Required      | Purpose                               |
| -------------------- | ------------- | ------------------------------------- |
| `ENV`                | yes           | `dev` / `qa` / `prod`                 |
| `REGION`             | shared/admin  | AWS region                            |
| `CLIENT`             | client deploy | `acme`, `globex`, …                   |
| `DEPLOY_TARGET`      | synth scripts | `shared` / `admin` / `client` / `all` |
| `BETTER_AUTH_SECRET` | prod          | Injected into Lambda env              |

### Lambda runtime (set by CDK)

| Variable                                             | Stack                               |
| ---------------------------------------------------- | ----------------------------------- |
| `DATABASE_HOST`, `DATABASE_SECRET_ARN`               | all APIs                            |
| `GLOBAL_DATABASE_HOST`, `GLOBAL_DATABASE_SECRET_ARN` | admin + client APIs                 |
| `CLIENT_SLUG`                                        | client-api                          |
| `STORAGE_BUCKET_NAME`                                | client-api                          |
| `MIGRATION_PLANE`                                    | migrate Lambda (`admin` / `client`) |
| `NODE_ENV`                                           | `production`                        |

### Secrets Manager (auto-created)

| Path                        | Used by                    |
| --------------------------- | -------------------------- |
| `admin/{stage}/database`    | Admin Aurora + admin-api   |
| `{client}/{stage}/database` | Tenant Aurora + client-api |

### Known CDK gaps

Prisma and Better Auth also expect these at runtime; Lambda bootstrap should build them from host + secret JSON, or CDK should add them:

| Variable              | Needed by                     |
| --------------------- | ----------------------------- |
| `DATABASE_URL`        | client-api Prisma             |
| `GLOBAL_DATABASE_URL` | admin-api + client-api config |
| `BETTER_AUTH_URL`     | both APIs auth                |

---

## Add a region or client

### New region

1. Add region to `[apps/infra/lib/regions.config.ts](apps/infra/lib/regions.config.ts)` (`supportedRegions` + AZ pins)
2. Pin AZs in `[apps/infra/cdk.context.json](apps/infra/cdk.context.json)` per account
3. `pnpm nx run infra:synth`
4. Bootstrap CDK in new region (all env accounts)
5. Deploy shared → admin for each `ENV`
6. Run admin migrations / register clients

### New client

See `[apps/infra/bin/clients/README.md](apps/infra/bin/clients/README.md)`. Summary:

1. Add `{ slug, region }` to `clients.config.ts` and `scripts/cdk-deploy.mjs`
2. Copy `bin/clients/acme.ts` → `bin/clients/{slug}.ts`
3. Ensure region has shared + admin deployed
4. Insert `Client` row in regional admin DB
5. `ENV=dev pnpm nx run infra:deploy-client:{slug}`

---

## Command reference

### Workspace

```sh
pnpm install                          # install dependencies
pnpm nx show projects                 # list Nx projects
pnpm nx graph                         # interactive dependency graph
pnpm nx run-many -t typecheck         # typecheck all projects
pnpm nx run-many -t lint              # lint (if configured)
pnpm nx affected -t build             # build affected projects
pnpm nx reset                         # clear Nx cache
```

### Local databases

```sh
docker compose up -d
docker compose down
docker compose down -v                # wipe data
docker compose ps
docker compose logs -f postgres
```

### Schema / Prisma (admin)

```sh
pnpm nx run admin-database:flyway-migrate
pnpm nx run admin-database:flyway-info
pnpm nx run admin-database:flyway-baseline
pnpm nx run admin-database:db-pull
pnpm nx run admin-database:prisma-generate
pnpm nx run admin-database:prisma-studio
```

### Schema / Prisma (client)

```sh
pnpm nx run client-database:flyway-migrate
pnpm nx run client-database:flyway-info
pnpm nx run client-database:flyway-baseline
pnpm nx run client-database:db-pull
pnpm nx run client-database:prisma-generate
pnpm nx run client-database:prisma-studio
```

### Both databases

```sh
pnpm nx run-many -t flyway-migrate -p admin-database,client-database
pnpm nx run-many -t db-pull -p admin-database,client-database
pnpm nx run-many -t prisma-generate -p admin-database,client-database
```

### Auth SQL generator

```sh
node libs/auth/scripts/generate-auth-sql.mjs admin
node libs/auth/scripts/generate-auth-sql.mjs client
```

### Serve (development)

```sh
pnpm nx run-many -t serve -p client-web,client-api,admin-web,admin-api --parallel=4
pnpm nx serve client-web              # :4200
pnpm nx serve client-api              # :3000
pnpm nx serve admin-web               # :4201
pnpm nx serve admin-api               # :3001
```

### Build

```sh
pnpm nx build client-web
pnpm nx build admin-web
pnpm nx build-lambda client-api
pnpm nx build-lambda admin-api
pnpm nx run notification-worker:build-lambda
pnpm nx run db-migrate-lambda:build-image
```

### Notifications

```sh
pnpm nx run notification-worker:build-lambda
WORKER_PLANE=tenant pnpm nx run notification-worker:serve
WORKER_PLANE=admin pnpm nx run notification-worker:serve
```

See `[docs/notification-architecture.md](docs/notification-architecture.md)`.

### Infrastructure

```sh
pnpm nx run infra:synth
pnpm nx run infra:diff
pnpm nx run infra:deploy-shared --configuration=dev
pnpm nx run infra:deploy-admin --configuration=dev
pnpm nx run infra:deploy-client:acme
pnpm nx run infra:deploy-client:globex
pnpm nx run infra:deploy-all --configuration=dev
```

With explicit region:

```sh
ENV=dev REGION=ap-southeast-2 pnpm nx run infra:deploy-shared --configuration=dev
ENV=dev REGION=eu-west-1 pnpm nx run infra:deploy-admin --configuration=dev
```

### Repomix (AI context export)

```sh
pnpm repomix                           # → repomix-output.md (pre-commit hook)
```

---

## Troubleshooting

### `Runtime.InvalidEntrypoint` on migrate Lambda

Docker image architecture must match Lambda (**x86_64**). CDK builds `linux/amd64` via `platform: LINUX_AMD64` in `[database-migrate.ts](apps/infra/lib/constructs/database-migrate.ts)`. Redeploy after Dockerfile/CDK changes.

### Flyway migrate fails locally

- Is Docker running? (`flyway-migrate` uses `flyway/flyway:11-alpine` container)
- Can Postgres be reached? (`host.docker.internal` in `flyway.conf` → local ports 6080/6081)
- Check applied versions: `pnpm nx run *-database:flyway-info`

### Client API can't load config

- `CLIENT_SLUG` in `.env` must match a row in admin `Client` table
- Admin DB must be migrated and seeded (see [Seed local admin client](#seed-local-admin-client))

### Nx can't find project or target

```sh
pnpm nx show project <name> --json | jq '.targets | keys'
pnpm nx show projects --withTarget serve
```

### CDK bootstrap version error

Re-run `cdk bootstrap` in the target account/region after a major CDK upgrade.

### Apple Silicon + Lambda containers

Always build migrate images through CDK (or `docker build --platform linux/amd64`). Native `arm64` images fail on Lambda's default x86_64 runtime.

---

## Further reading

- [Nx workspace docs](https://nx.dev)
- [Better Auth](https://better-auth.com)
- [Flyway migrate](https://www.red-gate.com/hub/product-learning/flyway/the-flyway-migrate-command-explained-simply/)
- [Client CDK apps](apps/infra/bin/clients/README.md)
