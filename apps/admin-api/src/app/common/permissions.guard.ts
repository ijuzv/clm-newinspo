import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminPrismaService } from '@clm/admin-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ActorPermissionsService } from './actor-permissions.service.js';
import { actorDebug } from './actor-debug.js';
import { ApiError } from './api-error.js';
import {
  REQUIRE_PERMISSION_KEY,
  type RequirePermissionMeta,
} from './require-permission.decorator.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly actorPermissions: ActorPermissionsService,
    private readonly db: AdminPrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const meta = this.reflector.getAllAndOverride<
      RequirePermissionMeta | undefined
    >(REQUIRE_PERMISSION_KEY, [context.getHandler(), context.getClass()]);
    if (!meta?.codes?.length) return true;

    const session = context.switchToHttp().getRequest<{
      session?: UserSession;
    }>().session;
    if (!session?.user?.email) {
      throw new ApiError('FORBIDDEN', 'Authentication required.');
    }

    const profileId = await resolveActorProfileId(this.db, session);
    const { permissions, isAdmin } =
      await this.actorPermissions.resolveForProfile(profileId);
    if (isAdmin) {
      actorDebug('PermissionsGuard', 'allow', { profileId, isAdmin: true });
      return true;
    }

    const ok =
      meta.mode === 'all'
        ? meta.codes.every((c) => permissions.includes(c))
        : meta.codes.some((c) => permissions.includes(c));
    actorDebug('PermissionsGuard', ok ? 'allow' : 'deny', {
      profileId,
      isAdmin: false,
      codes: meta.codes.join(','),
    });
    if (!ok) {
      throw new ApiError(
        'FORBIDDEN',
        'You do not have permission to perform this action.',
      );
    }
    return true;
  }
}
