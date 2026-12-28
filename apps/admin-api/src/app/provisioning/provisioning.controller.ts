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
import { AdminPrismaService } from '@clm/admin-database';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { ApiError } from '../common/api-error.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import { ClientsService } from '../clients/clients.service.js';
import {
  ProvisioningService,
  type ProvisioningActionType,
  type ProvisioningTab,
} from './provisioning.service.js';

@Controller('provisionings')
export class ProvisioningController {
  constructor(
    private readonly provisioning: ProvisioningService,
    private readonly clients: ClientsService,
    private readonly db: AdminPrismaService,
  ) {}

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_PROVISIONING)
  async list(
    @Query('tab') tab: string | undefined,
    @Query('search') search: string | undefined,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    const flags = await this.clients.actorRoleFlags(actorId);
    const resolved: ProvisioningTab =
      tab === 'queue' ||
      tab === 'mine' ||
      tab === 'completed' ||
      tab === 'all'
        ? tab
        : flags.isAdmin
          ? 'all'
          : 'queue';
    return this.provisioning.list(resolved, actorId, {
      search,
      isAdmin: flags.isAdmin,
    });
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_PROVISIONING)
  async getById(@Param('id') id: string, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.provisioning.getById(id, actorId);
  }

  @Post(':id/actions')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [PERMISSIONS.RUN_PROVISIONING, PERMISSIONS.EDIT_PROVISIONING],
    'any',
  )
  async action(
    @Param('id') id: string,
    @Body()
    body: {
      type?: ProvisioningActionType;
      userId?: string;
      stepId?: string;
      status?: string;
      reason?: string;
      message?: string;
      stage?: string;
      infra?: any;
    },
    @Session() session: UserSession,
  ) {
    const type = body?.type;
    if (!type) {
      throw new ApiError('VALIDATION_ERROR', 'Action type is required.');
    }
    const actorId = await resolveActorProfileId(this.db, session);
    const flags = await this.clients.actorRoleFlags(actorId);
    return this.provisioning.runAction(id, type, actorId, {
      isAdmin: flags.isAdmin,
      userId: body.userId,
      stepId: body.stepId,
      status: body.status,
      reason: body.reason,
      message: body.message,
      stage: body.stage,
      infra: body.infra,
    });
  }
}
