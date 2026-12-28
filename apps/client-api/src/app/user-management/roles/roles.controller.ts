import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '@clm/client-database';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import { RequirePermission } from '../../common/require-permission.decorator.js';
import { resolveActorProfileId } from '../common/actor.js';
import type { ListQuery } from '../common/list-query.js';
import { RolesService } from './roles.service.js';
import type { CreateRoleDto, UpdateRoleDto } from './dto/role-dto.js';

@Controller('user-management/roles')
@UseGuards(PermissionsGuard)
export class RolesController {
  constructor(
    private readonly roles: RolesService,
    private readonly db: PrismaService,
  ) {}

  @Get()
  @RequirePermission(PERMISSIONS.VIEW_ROLES_TAB)
  findAll(@Query() query: ListQuery) {
    return this.roles.findAll(query);
  }

  @Get(':id')
  @RequirePermission(PERMISSIONS.DETAILED_ROLES_PAGE)
  findOne(@Param('id') id: string) {
    return this.roles.findOne(id);
  }

  @Post()
  @RequirePermission(PERMISSIONS.ADD_ROLES_PAGE)
  async create(@Body() body: CreateRoleDto, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.roles.create(body, actorId);
  }

  @Patch(':id')
  @RequirePermission(PERMISSIONS.DETAILED_ROLES_PAGE)
  async update(
    @Param('id') id: string,
    @Body() body: UpdateRoleDto,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.roles.update(id, body, actorId);
  }
}
