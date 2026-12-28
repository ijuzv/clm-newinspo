import type { AdminPrismaService } from '@clm/admin-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { getRequestActorStore } from '../../common/request-actor-store.js';
import { actorDebug } from '../../common/actor-debug.js';
import { ApiError } from '../../common/api-error.js';

/**
 * Resolve the acting admin profile id from the Better Auth session email.
 * Memoized once per HTTP request via request actor store.
 */
export async function resolveActorProfileId(
  db: AdminPrismaService,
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
  const profile = await db.userProfile.findUnique({
    where: { email },
    select: { id: true },
  });
  if (!profile) {
    actorDebug('resolveActorProfileId', 'miss_throw', { emailLen: email.length });
    throw new ApiError(
      'ENTITY_NOT_FOUND',
      'Admin user profile not found for this account.',
    );
  }
  if (store) store.profileId = profile.id;
  return profile.id;
}
