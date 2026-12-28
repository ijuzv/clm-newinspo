import type { PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { getRequestActorStore } from '../../common/request-actor-store.js';
import { actorDebug } from '../../common/actor-debug.js';
import { ApiError } from './api-error.js';

/**
 * Resolve the acting user profile id from the Better Auth session email.
 * Does not create profiles — provisioning is only via ensureUserProfile / signup.
 * Memoized once per HTTP request via request actor store.
 */
export async function resolveActorProfileId(
  db: PrismaService,
  session: UserSession,
): Promise<string> {
  const store = getRequestActorStore();
  if (store?.profileId) {
    actorDebug('resolveActorProfileId', 'cache_hit', { profileId: store.profileId });
    return store.profileId;
  }

  const email = session.user.email?.trim().toLowerCase();
  if (!email) {
    throw new ApiError('VALIDATION_ERROR', 'Session user email is required.');
  }

  actorDebug('resolveActorProfileId', 'db_lookup', { emailLen: email.length });
  const existing = await db.userProfile.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    if (store) store.profileId = existing.id;
    return existing.id;
  }

  actorDebug('resolveActorProfileId', 'miss_throw', { emailLen: email.length });
  throw new ApiError(
    'ENTITY_NOT_FOUND',
    'User profile not found for this account.',
  );
}
