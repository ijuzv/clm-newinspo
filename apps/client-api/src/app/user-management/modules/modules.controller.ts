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
import { ModulesService } from './modules.service.js';
import type {
  CreateModuleDto,
  ModuleListRequestDto,
  UpdateModuleDto,
} from './dto/module-dto.js';

@Controller('user-management/modules')
@UseGuards(PermissionsGuard)
export class ModulesController {
  constructor(
    private readonly modules: ModulesService,
    private readonly db: PrismaService,
  ) {}

  @Get()
  @RequirePermission(PERMISSIONS.VIEW_MODULES_TAB)
  findAll(@Query() query: ModuleListRequestDto) {
    return this.modules.findAll(query);
  }

  @Post()
  @RequirePermission(PERMISSIONS.VIEW_MODULES_TAB)
  async create(@Body() body: CreateModuleDto, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.modules.create(body, actorId);
  }

  @Patch(':id')
  @RequirePermission(PERMISSIONS.VIEW_MODULES_TAB)
  async update(
    @Param('id') id: string,
    @Body() body: UpdateModuleDto,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.modules.update(id, body, actorId);
  }
}
