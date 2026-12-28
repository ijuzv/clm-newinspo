#!/usr/bin/env node
/**
 * Regenerate libs/{admin,client}-database/flyway/sql/V*__auth_tables.sql from local Docker Postgres.
 * Usage: node libs/auth/scripts/generate-auth-sql.mjs [admin|client]
 */
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const plane = process.argv[2] ?? 'client';
if (plane !== 'admin' && plane !== 'client') {
  console.error('Usage: node generate-auth-sql.mjs [admin|client]');
  process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(
  root,
  plane === 'admin' ? 'admin-database' : 'client-database',
  'flyway/sql',
  plane === 'admin' ? 'V5__auth_tables.sql' : 'V4__auth_tables.sql',
);

const container =
  plane === 'admin'
    ? (process.env.AUTH_SQL_CONTAINER_ADMIN ??
      'contract-lifecycle-management-postgres-admin-1')
    : (process.env.AUTH_SQL_CONTAINER ??
      'contract-lifecycle-management-postgres-1');

const database = plane === 'admin' ? 'clm_admin' : 'clm';

const dump = execSync(
  `docker exec ${container} pg_dump -U clm -d ${database} --schema=auth --schema-only --no-owner --no-privileges`,
  { encoding: 'utf8' },
);

const body = dump
  .split('\n')
  .filter(
    (line) =>
      !line.startsWith('--') &&
      !line.startsWith('SET ') &&
      !line.startsWith('SELECT pg_catalog') &&
      !line.startsWith('\\') &&
      line.trim() !== '' &&
      !line.includes('CREATE SCHEMA auth'),
  )
  .join('\n')
  .trim();

const header = `-- Better Auth tables (schema "auth"). Regenerate: node libs/auth/scripts/generate-auth-sql.mjs ${plane}
-- CREATE SCHEMA is in V*__auth_schema.sql

`;

writeFileSync(out, header + body + '\n');
console.log(`Wrote ${out}`);
