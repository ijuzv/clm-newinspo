import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ApiError } from '../user-management/common/api-error.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import { actorDebug } from './actor-debug.js';
import { ActorPermissionsService } from './actor-permissions.service.js';
import {
  REQUIRE_PERMISSION_KEY,
  type RequirePermissionMeta,
} from './require-permission.decorator.js';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly actorPermissions: ActorPermissionsService,
    private readonly db: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const meta = this.reflector.getAllAndOverride<
      RequirePermissionMeta | undefined
    >(REQUIRE_PERMISSION_KEY, [context.getHandler(), context.getClass()]);
    if (!meta?.codes?.length) return true;

    const request = context.switchToHttp().getRequest<{
      session?: UserSession;
    }>();

    // Better Auth global guard attaches session before this runs.
    const session = request.session;
    if (!session?.user?.email) {
      throw new ApiError('FORBIDDEN', 'Authentication required.');
    }

    const profileId = await resolveActorProfileId(this.db, session);
    const { permissions, isAdmin } =
      await this.actorPermissions.resolveForProfile(profileId);

    const ok =
      meta.mode === 'all'
        ? meta.codes.every((c) => permissions.includes(c))
        : meta.codes.some((c) => permissions.includes(c));

    actorDebug('PermissionsGuard', ok ? 'allow' : 'deny', {
      profileId,
      isAdmin,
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
