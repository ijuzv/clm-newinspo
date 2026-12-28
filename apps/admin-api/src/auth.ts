import { createAuth, getTrustedOrigins, type Auth } from '@clm/auth';

export const auth: Auth = createAuth({
  databaseUrl:
    process.env.GLOBAL_DATABASE_URL ??
    process.env.DATABASE_URL ??
    'postgresql://clm:clm@localhost:6081/clm_admin',
  baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3001/api/auth',
  secret:
    process.env.BETTER_AUTH_SECRET ?? 'dev-secret-change-me-in-production',
  disableSignUp: true,
  blockInactiveProfiles: true,
  trustedOrigins: getTrustedOrigins([
    'http://localhost:4201',
    'http://localhost:4200',
    'http://localhost:3001',
  ]),
});
