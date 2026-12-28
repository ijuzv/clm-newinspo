import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { auth0, bearer, genericOAuth } from 'better-auth/plugins';
import { Pool } from 'pg';
import type { Auth0Config } from './auth0-config.js';

/** Strip Auth0 OIDC/JWT noise before persisting OAuth users. */
function mapAuth0Profile(profile: Record<string, unknown>) {
  const email =
    typeof profile.email === 'string' ? profile.email.toLowerCase() : undefined;
  const id = profile.sub ?? profile.id;
  const name =
    (typeof profile.name === 'string' && profile.name) ||
    (typeof profile.nickname === 'string' && profile.nickname) ||
    email?.split('@')[0] ||
    'User';

  return {
    id: id != null ? String(id) : undefined,
    email,
    name,
    emailVerified: Boolean(profile.email_verified ?? profile.emailVerified),
    image:
      (typeof profile.picture === 'string' && profile.picture) ||
      (typeof profile.image === 'string' && profile.image) ||
      undefined,
  };
}

export interface CreateAuthOptions {
  databaseUrl: string;
  baseURL: string;
  secret: string;
  trustedOrigins?: string[];
  auth0?: Auth0Config;
  /** Disables public email/password sign-up while keeping sign-in enabled. */
  disableSignUp?: boolean;
  /** Runs before auth.user insert (e.g. provision tenant userProfiles for OAuth). */
  beforeCreateAuthUser?: (user: {
    email: string;
    name: string;
  }) => Promise<void>;
  /**
   * Refuse new sessions when adminAccess.userProfiles.isActive is false.
   * Admin DB only — the profile table is not on the tenant database.
   */
  blockInactiveProfiles?: boolean;
}

/** ponytail: auth schema via search_path; upgrade path = dedicated auth DB */
export function withAuthSchema(connectionString: string): string {
  const url = new URL(connectionString);
  url.searchParams.set('options', '-c search_path=auth');
  const isLocal =
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1');
  if (!isLocal && !url.searchParams.has('sslmode')) {
    url.searchParams.set('sslmode', 'no-verify');
  }
  return url.toString();
}

async function profileIsInactive(pool: Pool, userId: string): Promise<boolean> {
  const result = await pool.query<{ isActive: boolean }>(
    `SELECT p."isActive" AS "isActive"
     FROM "adminAccess"."userProfiles" p
     INNER JOIN "auth"."user" u ON lower(u.email) = lower(p.email)
     WHERE u.id = $1
     LIMIT 1`,
    [userId],
  );
  const row = result.rows[0];
  return row != null && row.isActive === false;
}

export function createAuth(options: CreateAuthOptions): Auth {
  const isLocal =
    options.databaseUrl.includes('localhost') ||
    options.databaseUrl.includes('127.0.0.1');

  const pool = new Pool({
    connectionString: withAuthSchema(options.databaseUrl),
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  const plugins = [
    bearer(),
    ...(options.auth0
      ? [
          genericOAuth({
            config: [
              {
                ...auth0({
                  clientId: options.auth0.clientId,
                  clientSecret: options.auth0.clientSecret,
                  domain: options.auth0.domain,
                  disableSignUp: options.auth0.disableSignUp,
                  pkce: true,
                }),
                mapProfileToUser: mapAuth0Profile,
              },
            ],
          }),
        ]
      : []),
  ];

  return betterAuth({
    database: pool,
    baseURL: options.baseURL,
    secret: options.secret,
    trustedOrigins: options.trustedOrigins,
    // Signed session snapshot; maxAge is the revoke-delay ceiling (DB refresh after).
    session: {
      cookieCache: {
        enabled: true,
        maxAge: 60,
      },
    },
    emailAndPassword: {
      enabled: true,
      ...(options.disableSignUp ? { disableSignUp: true } : {}),
    },
    account: options.auth0
      ? {
          accountLinking: {
            enabled: true,
            trustedProviders: ['auth0'],
            requireLocalEmailVerified: false,
          },
        }
      : undefined,
    databaseHooks: {
      ...(options.beforeCreateAuthUser
        ? {
            user: {
              create: {
                before: async (user: { email?: string; name?: string }) => {
                  if (user.email && user.name) {
                    await options.beforeCreateAuthUser!({
                      email: user.email,
                      name: user.name,
                    });
                  }
                  return { data: user };
                },
              },
            },
          }
        : {}),
      ...(options.blockInactiveProfiles
        ? {
            session: {
              create: {
                before: async (session: { userId: string }) => {
                  if (await profileIsInactive(pool, session.userId)) {
                    throw new APIError('FORBIDDEN', {
                      message: 'This account is inactive.',
                    });
                  }
                  return { data: session };
                },
              },
            },
          }
        : {}),
    },
    plugins,
  }) as Auth;
}

export type Auth = ReturnType<typeof betterAuth>;
