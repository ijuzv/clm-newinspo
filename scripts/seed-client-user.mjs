#!/usr/bin/env node
/**
 * Seed a local client-DB login user (userAccess.userProfiles + auth.*).
 * Idempotent on email. Profile is inserted first (FK on auth.user.email).
 *
 * Usage: pnpm nx run client-database:seed-user
 * Env: DATABASE_URL, CLIENT_SEED_* (optional overrides)
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { hashPassword } from 'better-auth/crypto';

function newId(prefix) {
  return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

const email = process.env.CLIENT_SEED_EMAIL ?? 'admin@clm.com';
const password = process.env.CLIENT_SEED_PASSWORD ?? 'admin123';
const firstName = process.env.CLIENT_SEED_FIRST_NAME ?? 'Dev';
const lastName = process.env.CLIENT_SEED_LAST_NAME ?? 'User';
const employeeId = process.env.CLIENT_SEED_EMPLOYEE_ID ?? 'EMP-SEED-001';
const phone = process.env.CLIENT_SEED_PHONE ?? '1234567890';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const client = new pg.Client({ connectionString: databaseUrl });

try {
  await client.connect();

  const existing = await client.query(
    `SELECT 1 FROM auth."user" WHERE email = $1
     UNION ALL
     SELECT 1 FROM "userAccess"."userProfiles" WHERE email = $1
     LIMIT 1`,
    [email],
  );
  if (existing.rowCount > 0) {
    console.log(`Seed user already exists: ${email}`);
    process.exit(0);
  }

  const passwordHash = await hashPassword(password);
  const authId = newId('usr');
  const accountId = newId('acct');
  const displayName = `${firstName} ${lastName}`.trim();

  await client.query('BEGIN');
  try {
    await client.query(
      `INSERT INTO "userAccess"."userProfiles"
        ("firstName", "lastName", "employeeId", email, phone, "isActive", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, TRUE, NOW())`,
      [firstName, lastName, employeeId, email, phone],
    );

    await client.query(
      `INSERT INTO auth."user"
        (id, name, email, "emailVerified", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, TRUE, NOW(), NOW())`,
      [authId, displayName, email],
    );

    await client.query(
      `INSERT INTO auth.account
        (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
       VALUES ($1, $2, 'credential', $3, $4, NOW(), NOW())`,
      [accountId, email, authId, passwordHash],
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }

  // ponytail: one assert that seed landed; upgrade = full e2e sign-in check
  const check = await client.query(
    `SELECT u.id AS auth_id, p."employeeId"
     FROM auth."user" u
     JOIN "userAccess"."userProfiles" p ON p.email = u.email
     JOIN auth.account a ON a."userId" = u.id AND a."providerId" = 'credential'
     WHERE u.email = $1`,
    [email],
  );
  if (check.rowCount !== 1) {
    throw new Error(`Seed verification failed for ${email}`);
  }

  console.log('Seeded client user:');
  console.log(`  email:    ${email}`);
  console.log(`  password: ${password}`);
  console.log(`  auth id:  ${check.rows[0].auth_id}`);
  console.log(`  employee: ${check.rows[0].employeeId}`);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
} finally {
  await client.end().catch(() => undefined);
}
