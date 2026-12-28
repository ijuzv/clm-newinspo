/**
 * Better Auth CLI config (local dev only; auth tables ship in Flyway V*__auth_tables.sql).
 */
import { createAuth } from './src/lib/create-auth';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required for auth migrate');
}

export const auth = createAuth({
  databaseUrl,
  baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000/api/auth',
  secret:
    process.env.BETTER_AUTH_SECRET ?? 'dev-secret-change-me-in-production',
});
