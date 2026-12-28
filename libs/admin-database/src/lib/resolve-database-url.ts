import {
  GetSecretValueCommand,
  SecretsManagerClient,
} from '@aws-sdk/client-secrets-manager';

const secrets = new SecretsManagerClient({});

/** Once per Lambda execution environment (cold start). No mid-life TTL. */
const urlCache = new Map<string, string>();

export async function resolveDatabaseUrl(
  host: string,
  secretArn: string,
  databaseName: string,
  forceRefresh = false,
): Promise<string> {
  const cacheKey = `${secretArn}:${databaseName}`;
  if (!forceRefresh) {
    const cached = urlCache.get(cacheKey);
    if (cached) return cached;
  }

  const response = await secrets.send(
    new GetSecretValueCommand({ SecretId: secretArn }),
  );
  if (!response.SecretString) {
    throw new Error(`Secret ${secretArn} has no SecretString`);
  }

  const { username, password } = JSON.parse(response.SecretString) as {
    username: string;
    password: string;
  };

  const user = encodeURIComponent(username);
  const pass = encodeURIComponent(password);
  const isLocal = host.includes('localhost') || host.includes('127.0.0.1');
  const sslParam = isLocal ? '' : '?sslmode=no-verify';
  const url = `postgresql://${user}:${pass}@${host}:5432/${databaseName}${sslParam}`;

  urlCache.set(cacheKey, url);
  return url;
}

/** Set DATABASE_URL / GLOBAL_DATABASE_URL from Lambda env (cold start). */
export async function resolveLambdaDatabaseEnv(
  forceRefresh = false,
): Promise<void> {
  const tasks: Promise<void>[] = [];

  if (
    process.env.DATABASE_HOST &&
    process.env.DATABASE_SECRET_ARN &&
    (forceRefresh || !process.env.DATABASE_URL)
  ) {
    tasks.push(
      resolveDatabaseUrl(
        process.env.DATABASE_HOST,
        process.env.DATABASE_SECRET_ARN,
        process.env.DATABASE_NAME ?? 'clm',
        forceRefresh,
      ).then((url) => {
        process.env.DATABASE_URL = url;
      }),
    );
  }

  if (
    process.env.GLOBAL_DATABASE_HOST &&
    process.env.GLOBAL_DATABASE_SECRET_ARN &&
    (forceRefresh || !process.env.GLOBAL_DATABASE_URL)
  ) {
    tasks.push(
      resolveDatabaseUrl(
        process.env.GLOBAL_DATABASE_HOST,
        process.env.GLOBAL_DATABASE_SECRET_ARN,
        process.env.GLOBAL_DATABASE_NAME ?? 'clm_admin',
        forceRefresh,
      ).then((url) => {
        process.env.GLOBAL_DATABASE_URL = url;
      }),
    );
  }

  if (
    (forceRefresh || !process.env.GLOBAL_DATABASE_URL) &&
    process.env.DATABASE_HOST &&
    process.env.DATABASE_SECRET_ARN &&
    !process.env.GLOBAL_DATABASE_HOST
  ) {
    tasks.push(
      resolveDatabaseUrl(
        process.env.DATABASE_HOST,
        process.env.DATABASE_SECRET_ARN,
        process.env.DATABASE_NAME ?? 'clm_admin',
        forceRefresh,
      ).then((url) => {
        process.env.GLOBAL_DATABASE_URL = url;
      }),
    );
  }

  await Promise.all(tasks);
}
