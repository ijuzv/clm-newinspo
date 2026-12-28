import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { ROLE_CODES } from './constants.js';
import { actorDebug } from './actor-debug.js';
import { getRequestActorStore } from './request-actor-store.js';

/**
 * Resolve permission component codes for a signed-in actor profile.
 * Memoized once per HTTP request via request actor store.
 * Admin is flagged for workflow actions. Page access uses the same role permissions as every other role.
 */
@Injectable()
export class ActorPermissionsService {
  constructor(private readonly db: PrismaService) {}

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

    let isAdmin: boolean;
    let roleIds: string[];

    if (
      store?.mappingSnapshot &&
      store.profileId === profileId
    ) {
      actorDebug('resolveForProfile', 'mapping_snapshot_hit', { profileId });
      isAdmin = store.mappingSnapshot.isAdmin;
      roleIds = store.mappingSnapshot.roleIds;
    } else {
      actorDebug('resolveForProfile', 'db_mappings', { profileId });
      const mappings = await this.db.userMapping.findMany({
        where: { userId: profileId, isActive: true },
        include: {
          role: { select: { id: true, code: true } },
        },
      });

      isAdmin = mappings.some((m) => m.role.code === ROLE_CODES.ADMIN);
      roleIds = [...new Set(mappings.map((m) => m.roleId))];
      if (store) {
        store.profileId = profileId;
        store.mappingSnapshot = { roleIds, isAdmin };
      }
    }

    if (roleIds.length === 0) {
      const result = {
        permissions: [] as string[],
        isAdmin: false as const,
        isGuest: false as const,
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

    const result = {
      permissions,
      isAdmin,
      isGuest: false as const,
    };
    if (store) store.permissions = result;
    return result;
  }
}
