import {
  GetSecretValueCommand,
  SecretsManagerClient,
} from '@aws-sdk/client-secrets-manager';
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const secrets = new SecretsManagerClient({});
const FLYWAY_BIN = process.env.FLYWAY_BIN ?? '/opt/flyway/flyway';

export async function runFlywayMigrate(): Promise<void> {
  const plane = process.env.MIGRATION_PLANE;
  const host = process.env.DATABASE_HOST;
  const secretArn = process.env.DATABASE_SECRET_ARN;
  const databaseName = process.env.DATABASE_NAME;

  if (plane !== 'admin' && plane !== 'client') {
    throw new Error('MIGRATION_PLANE must be admin or client');
  }
  if (!host || !secretArn || !databaseName) {
    throw new Error(
      'DATABASE_HOST, DATABASE_SECRET_ARN, and DATABASE_NAME are required',
    );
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

  const confPath = '/tmp/flyway.conf';
  const locations = `/sql/${plane}`;
  const conf = [
    `flyway.url=jdbc:postgresql://${host}:5432/${databaseName}`,
    `flyway.user=${username}`,
    `flyway.password=${password}`,
    `flyway.locations=filesystem:${locations}`,
    'flyway.validateOnMigrate=false',
  ].join('\n');

  writeFileSync(confPath, conf, 'utf8');

  execSync(`${FLYWAY_BIN} -configFiles=${confPath} migrate`, {
    stdio: 'inherit',
    env: process.env,
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runMigrations(): Promise<void> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      await runFlywayMigrate();
      return;
    } catch (error) {
      lastError = error;
      if (attempt < 5) {
        console.warn(`Flyway attempt ${attempt} failed, retrying…`, error);
        await sleep(attempt * 10_000);
      }
    }
  }

  throw lastError;
}
