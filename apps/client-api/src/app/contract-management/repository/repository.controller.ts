import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '@clm/client-database';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import { RequirePermission } from '../../common/require-permission.decorator.js';
import { ActorPermissionsService } from '../../common/actor-permissions.service.js';
import { resolveActorProfileId } from '../../user-management/common/actor.js';
import { ApiError } from '../../user-management/common/api-error.js';
import {
  RepositoryService,
  type RepositoryListQuery,
} from './repository.service.js';
import type { RepositoryActionBodyDto } from './dto/repository.dto.js';

@Controller('contract-management/repository')
@UseGuards(PermissionsGuard)
export class RepositoryController {
  constructor(
    private readonly repository: RepositoryService,
    private readonly db: PrismaService,
    private readonly actorPermissions: ActorPermissionsService,
  ) {}

  @Get()
  @RequirePermission(PERMISSIONS.VIEW_CONTRACT_REPOSITORY_PAGE)
  async findAll(
    @Query() query: RepositoryListQuery,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    const { permissions, isAdmin } =
      await this.actorPermissions.resolveForProfile(actorId);

    const invited = query.invited?.trim().toLowerCase();
    const invitedOnly =
      invited === 'true' || invited === '1' || invited === 'yes';

    let tabType = query.tabType?.trim().toLowerCase() || undefined;
    const validTab =
      tabType === PERMISSIONS.VIEW_CONTRACT_REPOSITORY_MY_TAB ||
      tabType === PERMISSIONS.VIEW_CONTRACT_REPOSITORY_TEAM_TAB;

    if (query.tabType?.trim() && !validTab && !invitedOnly) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'tabType must be a valid contract repository tab permission code',
      );
    }
    if (!validTab) tabType = undefined;

    // Non-admin internal lists need a tab; default My, else Team.
    if (!tabType && !invitedOnly && !isAdmin) {
      if (permissions.includes(PERMISSIONS.VIEW_CONTRACT_REPOSITORY_MY_TAB)) {
        tabType = PERMISSIONS.VIEW_CONTRACT_REPOSITORY_MY_TAB;
      } else if (
        permissions.includes(PERMISSIONS.VIEW_CONTRACT_REPOSITORY_TEAM_TAB)
      ) {
        tabType = PERMISSIONS.VIEW_CONTRACT_REPOSITORY_TEAM_TAB;
      }
    }

    if (
      tabType === PERMISSIONS.VIEW_CONTRACT_REPOSITORY_MY_TAB &&
      !isAdmin &&
      !permissions.includes(PERMISSIONS.VIEW_CONTRACT_REPOSITORY_MY_TAB)
    ) {
      throw new ApiError('FORBIDDEN', 'Missing permission for My Contracts.');
    }
    if (
      tabType === PERMISSIONS.VIEW_CONTRACT_REPOSITORY_TEAM_TAB &&
      !isAdmin &&
      !permissions.includes(PERMISSIONS.VIEW_CONTRACT_REPOSITORY_TEAM_TAB)
    ) {
      throw new ApiError('FORBIDDEN', 'Missing permission for Team Contracts.');
    }

    return this.repository.findAll(
      { ...query, tabType },
      actorId,
      { isAdmin },
    );
  }

  @Get(':id')
  @RequirePermission(PERMISSIONS.DETAIL_CONTRACT_REPOSITORY_PAGE)
  async findOne(
    @Param('id') id: string,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.repository.findOne(id, actorId);
  }

  @Post(':id/actions')
  @RequirePermission(PERMISSIONS.DETAIL_CONTRACT_REPOSITORY_PAGE)
  async runAction(
    @Param('id') id: string,
    @Body() body: RepositoryActionBodyDto,
    @Session() session: UserSession,
  ) {
    const action = body?.action;
    const profileId = await resolveActorProfileId(this.db, session);
    const { permissions, isAdmin } =
      await this.actorPermissions.resolveForProfile(profileId);

    if (action !== 'amend' && action !== 'renew' && action !== 'suspend') {
      throw new ApiError('VALIDATION_ERROR', 'Invalid action');
    }
    if (
      !isAdmin &&
      !permissions.includes(PERMISSIONS.DETAIL_CONTRACT_REPOSITORY_PAGE)
    ) {
      throw new ApiError('FORBIDDEN', 'Missing permission for this action.');
    }

    // Suspend / Amend only from Team Contracts (not My Contracts).
    if (
      (action === 'suspend' || action === 'amend') &&
      !isAdmin &&
      !permissions.includes(PERMISSIONS.VIEW_CONTRACT_REPOSITORY_TEAM_TAB)
    ) {
      throw new ApiError(
        'FORBIDDEN',
        action === 'amend'
          ? 'Amend is only available from Team Contracts.'
          : 'Suspend is only available from Team Contracts.',
      );
    }

    return this.repository.runAction(id, body, profileId);
  }
}
