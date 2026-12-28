import { Injectable } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { ROLE_CODES } from './constants.js';
import { actorDebug } from './actor-debug.js';
import { getRequestActorStore } from './request-actor-store.js';

/**
 * Resolve permission component codes for a signed-in actor profile.
 * Memoized once per HTTP request via request actor store.
 * Admins short-circuit without loading all component codes (full list is GET /profile).
 */
@Injectable()
export class ActorPermissionsService {
  constructor(private readonly db: AdminPrismaService) {}

  async resolveForProfile(profileId: string): Promise<{
    permissions: string[];
    isAdmin: boolean;
    isGuest: boolean;
  }> {
    const store = getRequestActorStore();
    if (store?.permissions) {
      actorDebug('resolveForProfile', 'cache_hit', { profileId });
      return store.permissions;
    }

    actorDebug('resolveForProfile', 'db_mappings', { profileId });
    const mappings = await this.db.userMapping.findMany({
      where: { userId: profileId, isActive: true },
      include: {
        role: { select: { id: true, code: true } },
      },
    });

    const isAdmin = mappings.some(
      (m) => m.role.code === ROLE_CODES.SUPER_ADMIN,
    );
    const isGuest = mappings.some((m) => m.role.code === ROLE_CODES.GUEST);

    if (isAdmin) {
      actorDebug('resolveForProfile', 'admin_short_circuit', { profileId });
      const result = {
        permissions: [] as string[],
        isAdmin: true as const,
        isGuest,
      };
      if (store) store.permissions = result;
      return result;
    }

    const roleIds = [...new Set(mappings.map((m) => m.roleId))];
    if (roleIds.length === 0) {
      const result = {
        permissions: [] as string[],
        isAdmin: false as const,
        isGuest,
      };
      if (store) store.permissions = result;
      return result;
    }

    actorDebug('resolveForProfile', 'role_permissions', { profileId });
    const rolePermissions = await this.db.rolePermission.findMany({
      where: { roleId: { in: roleIds }, isActive: true },
      include: {
        component: { select: { code: true, isActive: true } },
      },
    });

    const permissions = [
      ...new Set(
        rolePermissions
          .filter((row) => row.component.isActive)
          .map((row) => row.component.code),
      ),
    ].sort();

    const result = { permissions, isAdmin: false as const, isGuest };
    if (store) store.permissions = result;
    return result;
  }
}
