import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AdminPrismaService } from '@clm/admin-database';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { RequirePermission } from '../../common/require-permission.decorator.js';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import { resolveActorProfileId } from '../common/actor.js';
import { RolesService } from './roles.service.js';

@Controller('user-management/roles')
@UseGuards(PermissionsGuard)
export class RolesController {
  constructor(
    private readonly roles: RolesService,
    private readonly db: AdminPrismaService,
  ) {}

  @Get()
  @RequirePermission(PERMISSIONS.VIEW_ROLES_TAB)
  findAll() {
    return this.roles.findAll();
  }

  @Get(':id')
  @RequirePermission(PERMISSIONS.DETAILED_ROLES_PAGE)
  findOne(@Param('id') id: string) {
    return this.roles.findOne(id);
  }

  @Post()
  @RequirePermission(PERMISSIONS.ADD_ROLES_PAGE)
  async create(
    @Body() body: { name: string; code: string; description?: string },
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.roles.create(body, actorId);
  }

  @Patch(':id')
  @RequirePermission(PERMISSIONS.EDIT_ROLES_PAGE)
  async update(
    @Param('id') id: string,
    @Body()
    body: { name?: string; description?: string | null; isActive?: boolean },
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.roles.update(id, body, actorId);
  }

  @Delete(':id')
  @RequirePermission(PERMISSIONS.DELETE_ROLES_PAGE)
  remove(@Param('id') id: string) {
    return this.roles.remove(id);
  }
}
