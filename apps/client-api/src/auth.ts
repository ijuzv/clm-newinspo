import {
  createAuth,
  getAuth0ConfigFromEnv,
  getTrustedOrigins,
  type Auth,
} from '@clm/auth';
import { ensureUserProfile } from './lib/ensure-user-profile.js';

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://clm:clm@localhost:6080/clm';

export const auth: Auth = createAuth({
  databaseUrl,
  baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000/api/auth',
  secret:
    process.env.BETTER_AUTH_SECRET ?? 'dev-secret-change-me-in-production',
  trustedOrigins: getTrustedOrigins([
    'http://localhost:4200',
    'http://127.0.0.1:4200',
    'http://localhost:3000',
  ]),
  auth0: getAuth0ConfigFromEnv(),
  disableSignUp: true,
  beforeCreateAuthUser: ({ email, name }) =>
    ensureUserProfile(databaseUrl, email, name),
});
