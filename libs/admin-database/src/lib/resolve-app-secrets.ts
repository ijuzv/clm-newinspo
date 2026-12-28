import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  GetSecretValueCommand,
  SecretsManagerClient,
} from '@aws-sdk/client-secrets-manager';

const secrets = new SecretsManagerClient({});

/** Once per Lambda execution environment (cold start). */
let loaded = false;

/**
 * Fetch APP_SECRETS_ARN JSON and assign every key onto process.env.
 * Add/change keys in Secrets Manager; next cold start picks them up.
 * Fails hard when ARN is set — never boot Nest with missing/dev secrets.
 */
export async function resolveLambdaAppSecrets(): Promise<void> {
  const secretArn = process.env.APP_SECRETS_ARN;
  if (!secretArn || loaded) return;

  const response = await secrets.send(
    new GetSecretValueCommand({ SecretId: secretArn }),
  );
  if (!response.SecretString) {
    throw new Error(`App secret ${secretArn} has no SecretString`);
  }

  const parsed = JSON.parse(response.SecretString) as Record<string, unknown>;
  let count = 0;

  for (const [key, value] of Object.entries(parsed)) {
    // skip CDK generateStringKey leftover (e.g. _cdk)
    if (key.startsWith('_') || value == null) continue;
    process.env[key] =
      typeof value === 'string' ? value : JSON.stringify(value);
    count++;
  }

  // Raw SA JSON in secret → write to /tmp for Google ADC
  const rawGcpJson =
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON ??
    (process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim().startsWith('{')
      ? process.env.GOOGLE_APPLICATION_CREDENTIALS
      : undefined);

  if (rawGcpJson) {
    const tmpPath = join('/tmp', 'gcp-service-account.json');
    writeFileSync(tmpPath, rawGcpJson, 'utf8');
    process.env.GOOGLE_APPLICATION_CREDENTIALS = tmpPath;
  }

  if (!process.env.BETTER_AUTH_SECRET) {
    throw new Error(
      'BETTER_AUTH_SECRET missing after loading app secrets — add it to the secret JSON',
    );
  }

  console.log(
    `[Lambda Init] Resolved ${count} app secret key(s) from Secrets Manager.`,
  );
  loaded = true;
}
