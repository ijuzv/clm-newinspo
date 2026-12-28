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
import { PermissionsService } from './permissions.service.js';
import type {
  CreatePermissionDto,
  PermissionListRequestDto,
  UpdatePermissionDto,
} from './dto/permission-dto.js';

@Controller('user-management/permissions')
@UseGuards(PermissionsGuard)
export class PermissionsController {
  constructor(
    private readonly permissions: PermissionsService,
    private readonly db: PrismaService,
  ) {}

  @Get()
  @RequirePermission(PERMISSIONS.VIEW_PERMISSION_TAB)
  findAll(@Query() query: PermissionListRequestDto) {
    return this.permissions.findAll(query);
  }

  @Post()
  @RequirePermission(PERMISSIONS.VIEW_PERMISSION_TAB)
  async create(
    @Body() body: CreatePermissionDto,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.permissions.create(body, actorId);
  }

  @Patch(':id')
  @RequirePermission(PERMISSIONS.VIEW_PERMISSION_TAB)
  async update(
    @Param('id') id: string,
    @Body() body: UpdatePermissionDto,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.permissions.update(id, body, actorId);
  }
}
