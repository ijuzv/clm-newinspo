import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';

const pools = new Map<string, Pool>();

function getPool(databaseUrl: string): Pool {
  let pool = pools.get(databaseUrl);
  if (!pool) {
    pool = new Pool({ connectionString: databaseUrl, max: 5 });
    pools.set(databaseUrl, pool);
  }
  return pool;
}

/** Satisfies fk_auth_user_user_profile_email before Better Auth inserts auth.user. */
export async function ensureUserProfile(
  databaseUrl: string,
  email: string,
  name: string,
): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return;

  const pool = getPool(databaseUrl);
  const existing = await pool.query<{ id: string }>(
    `SELECT id FROM "userAccess"."userProfiles" WHERE lower(email) = $1 LIMIT 1`,
    [normalizedEmail],
  );
  if (existing.rowCount) return;

  const nameParts = name.trim().split(/\s+/);
  const firstName = nameParts[0] || 'User';
  const lastName = nameParts.slice(1).join(' ') || 'User';
  const employeeId = `EMP-${randomUUID().replace(/-/g, '').slice(0, 12)}`;

  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO "userAccess"."userProfiles"
      ("firstName", "lastName", "employeeId", email, phone, "isActive", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, true, NOW())
     RETURNING id`,
    [firstName, lastName, employeeId, normalizedEmail, '0000000000'],
  );

  const profileId = inserted.rows[0]?.id;
  if (profileId) {
    await pool.query(
      `UPDATE "userAccess"."userProfiles"
       SET "createdBy" = $1, "updatedBy" = $1, "updatedAt" = NOW()
       WHERE id = $1`,
      [profileId],
    );
  }
}
