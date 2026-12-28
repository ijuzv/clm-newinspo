import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AdminPrismaService } from '@clm/admin-database';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import { ConnectorsService } from './connectors.service.js';

@Controller('connectors')
@UseGuards(PermissionsGuard)
@RequirePermission(PERMISSIONS.MANAGE_CONNECTORS)
export class ConnectorsController {
  constructor(
    private readonly connectors: ConnectorsService,
    private readonly db: AdminPrismaService,
  ) {}

  @Get('types')
  listTypes() {
    return this.connectors.listTypes();
  }

  @Get('tenants/:tenantId')
  listTenant(@Param('tenantId') tenantId: string) {
    return this.connectors.listTenantConnectors(tenantId);
  }

  /** Admin-only Active toggle. Tenant DB is updated only via Sync. */
  @Put('tenants/:tenantId/types/:connectorTypeId/active')
  async setActiveByType(
    @Param('tenantId') tenantId: string,
    @Param('connectorTypeId') connectorTypeId: string,
    @Body() body: { isActive?: boolean; config?: Record<string, unknown> },
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.connectors.setActiveByType(
      tenantId,
      connectorTypeId,
      {
        isActive: !!body.isActive,
        config: body.config,
      },
      actorId,
    );
  }

  /** Push pending admin changes to the tenant DB. */
  @Post('tenants/:tenantId/types/:connectorTypeId/sync')
  async syncByType(
    @Param('tenantId') tenantId: string,
    @Param('connectorTypeId') connectorTypeId: string,
    @Body() body: { config?: Record<string, unknown> },
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.connectors.syncByType(
      tenantId,
      connectorTypeId,
      { config: body?.config },
      actorId,
    );
  }
}
