# Secrets Management & Runtime Retrieval Architecture

This document describes the design, configuration, and execution flow for environment variables, database credentials, and application secrets across the Contract Lifecycle Management (CLM) platform.

---

## 🏗️ 1. Architecture Overview & Philosophy

The platform adheres to AWS DevOps best practices by separating runtime configuration into three distinct tiers:

```
                                    ┌──────────────────────────────────────────────────────────┐
                                    │                   APPLICATION RUNTIME                    │
                                    └────────────────────────────┬─────────────────────────────┘
                                                                 │
         ┌───────────────────────────────────────────────────────┼───────────────────────────────────────────────────────┐
         │                                                       │                                                       │
         ▼                                                       ▼                                                       ▼
┌──────────────────────────────┐                ┌──────────────────────────────┐                ┌──────────────────────────────┐
│  Tier 1: Non-Sensitive Config│                │ Tier 2: Database Credentials │                │ Tier 3: Third-Party & App    │
│    (Lambda Env Variables)    │                │   (Secrets Manager - Auto)   │                │   (Secrets Manager - Manual) │
├──────────────────────────────┤                ├──────────────────────────────┤                ├──────────────────────────────┤
│ • NODE_ENV=production        │                │ • DATABASE_SECRET_ARN        │                │ • APP_SECRETS_ARN            │
│ • STAGE=dev                  │                │ • GLOBAL_DATABASE_SECRET_ARN │                │   └─ BETTER_AUTH_SECRET      │
│ • GEMINI_MODEL=2.5-flash-lite│                │                              │                │   └─ Google Service Acc JSON │
│ • GOOGLE_CLOUD_PROJECT       │                │   (Auto-managed by CDK/RDS)   │                │   └─ Third-Party API Keys    │
└──────────────────────────────┘                └──────────────────────────────┘                └──────────────────────────────┘
```

### Key Security Principles:
1. **Zero Hardcoded Secrets**: Passwords, OAuth secrets, and GCP private keys are **never** committed to Git or hardcoded into Lambda environment variable plaintexts.
2. **IAM-Authorized Access**: Access to Secrets Manager entries is governed strictly by AWS IAM execution role policies (`grantRead`).
3. **Zero Latency on Warm Calls**: Secrets are fetched during **Cold Start** and cached in Lambda container RAM. Subsequent API calls incur **0 ms** latency overhead.

---

## 🛠️ 2. AWS CDK Infrastructure Setup

Infrastructure configuration is managed in `apps/infra/lib/constructs/api.ts`:

### A. Secret Provisioning
CDK provisions a dedicated `AppSecret` per stack environment:
- **Secret Name**: `${props.client}/${props.stageName}/app-secrets` (e.g. `acme/dev/app-secrets`).
- **Seeding**: On stack creation, `seedAppSecrets()` copies initial values from the deployment shell into the secret payload. `generateSecretString` is **create-only**, so CDK will never overwrite secrets edited manually in the AWS Console.

### B. Environment Injection & IAM Permissions
CDK injects only the Secret ARNs into the Lambda environment variables and attaches read permissions:

```typescript
const env: Record<string, string> = {
  DATABASE_HOST: props.databaseEndpoint,
  DATABASE_SECRET_ARN: props.databaseSecret.secretArn,
  DATABASE_NAME: props.isAdmin ? 'clm_admin' : 'clm',
  NODE_ENV: 'production',
  APP_SECRETS_ARN: appSecrets.secretArn,
};

// Grant IAM read access to the Lambda Execution Role
props.databaseSecret.grantRead(apiFunction);
props.globalDatabaseSecret?.grantRead(apiFunction);
appSecrets.grantRead(apiFunction);
```

---

## ⚡ 3. Lambda Cold Start & Runtime Retrieval Flow

### A. Concurrent Initialization in Lambda Entry Point (`apps/client-api/src/lambda.ts`)

During Lambda cold-start, `bootstrap()` runs both secret resolvers concurrently via `Promise.all`:

```typescript
let bootstrapPromise: Promise<Handler> | undefined;

async function bootstrap(): Promise<Handler> {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      // 1. Fetch DB & App Secrets concurrently from AWS Secrets Manager
      await Promise.all([
        resolveLambdaDatabaseEnv(),
        resolveLambdaAppSecrets(),
      ]);

      // 2. Dynamically import AppModule AFTER process.env is populated
      const { AppModule } = await import('./app/app.module.js');
      const expressApp = express();
      const nestApp = await NestFactory.create(
        AppModule,
        new ExpressAdapter(expressApp),
        { bodyParser: false },
      );
      nestApp.enableCors({ origin: true, credentials: true });
      nestApp.setGlobalPrefix('api');
      await nestApp.init();

      return serverlessExpress({ app: expressApp });
    })().catch((err) => {
      bootstrapPromise = undefined;
      throw err;
    });
  }
  return bootstrapPromise;
}
```

### B. Application Secrets Resolver (`libs/admin-database/src/lib/resolve-app-secrets.ts`)

`resolveLambdaAppSecrets()` reads `process.env.APP_SECRETS_ARN`, fetches the secret JSON, and assigns every key onto `process.env`:

1. Executed **once per container instance** (`if (!secretArn || loaded) return`).
2. Iterates over all keys in the secret JSON object:
   ```typescript
   for (const [key, value] of Object.entries(parsed)) {
     if (key.startsWith('_') || value == null) continue;
     process.env[key] = typeof value === 'string' ? value : JSON.stringify(value);
   }
   ```
3. **GCP Credentials Handler**: If `GOOGLE_APPLICATION_CREDENTIALS` or `GOOGLE_SERVICE_ACCOUNT_JSON` contains a raw JSON string (starting with `{`), it writes the JSON to `/tmp/gcp-service-account.json` and updates `process.env.GOOGLE_APPLICATION_CREDENTIALS = '/tmp/gcp-service-account.json'`.

### C. Database Credentials Resolver (`libs/admin-database/src/lib/resolve-database-url.ts`)

`resolveLambdaDatabaseEnv()` reads `DATABASE_SECRET_ARN`, queries AWS Secrets Manager, and builds the PostgreSQL connection URL:
- **Connection Format**: `postgresql://${user}:${pass}@${host}:5432/${dbName}?sslmode=no-verify`
- **TTL Cache**: Implements a 5-minute TTL cache (`CACHE_TTL_MS = 5 * 60 * 1000`). If a database password is rotated in AWS Secrets Manager, warm containers automatically re-fetch the updated credentials within 5 minutes without needing code redeployments.

---

## 📁 4. Webpack Asset Packaging for Lambda

In `apps/client-api/webpack.lambda.config.js`, Webpack is configured to package required static fallback files into the Lambda distribution bundle:

```javascript
assets: [
  './src/assets',
  {
    input: './src/app/vendor-sentiment/fixtures',
    output: 'app/vendor-sentiment/fixtures',
    glob: '**/*',
  },
  {
    input: '../../config/google',
    output: 'config/google',
    glob: '**/*',
  },
],
```

This guarantees that local fallback files (such as `config/google/clm2-502707-7dc1e10d9573.json` and fixture JSON files) exist inside the Lambda root directory when executing on AWS.

---

## 🎛️ 5. Managing Secrets Post-Deployment

### Adding or Updating Secrets in AWS Secrets Manager:
You can update existing secrets or add brand-new secrets (e.g. `STRIPE_SECRET_KEY`, `SENDGRID_API_KEY`, custom feature flags) at any time:

1. **AWS Console**:
   - Go to **AWS Secrets Manager** ➔ **`acme/dev/app-secrets`**.
   - Click **Retrieve Secret Value** ➔ **Edit**.
   - Add/edit key-value pairs and click **Save**.

2. **AWS CLI**:
   ```bash
   aws secretsmanager put-secret-value \
     --secret-id acme/dev/app-secrets \
     --secret-string '{"BETTER_AUTH_SECRET":"...","GEMINI_MODEL":"gemini-2.5-flash","NEW_API_KEY":"..."}'
   ```

Because `resolveLambdaAppSecrets()` loops dynamically over all keys in the secret payload, **any new key added to AWS Secrets Manager becomes immediately available in `process.env` on the next container cold-start without requiring a code commit or redeployment**.

---

## 💻 6. Local Development Parity

In local development (`pnpm dev` / `nx serve client-api`), environment variables are loaded directly from the workspace root `.env` or `apps/infra/.env` file. The SDK automatically detects that `APP_SECRETS_ARN` is not set and falls back to reading process environment variables smoothly.
