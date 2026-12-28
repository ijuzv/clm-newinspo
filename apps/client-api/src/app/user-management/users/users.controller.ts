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
import { UsersService } from './users.service.js';
import type { CreateUserDto, UpdateUserDto } from './dto/user-request.dto.js';

@Controller('user-management/users')
@UseGuards(PermissionsGuard)
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly db: PrismaService,
  ) {}

  @Get()
  @RequirePermission(PERMISSIONS.VIEW_USER_PAGE)
  findAll(@Query() query: ListQuery) {
    return this.users.findAll(query);
  }

  @Get('options')
  @RequirePermission(PERMISSIONS.VIEW_USER_PAGE)
  options(@Query() query: ListQuery) {
    return this.users.options(query);
  }

  @Get(':id')
  @RequirePermission(PERMISSIONS.DETAILED_USER_PAGE)
  findOne(@Param('id') id: string) {
    return this.users.findOne(id);
  }

  @Post()
  @RequirePermission(PERMISSIONS.ADD_USER_PAGE)
  async create(@Body() body: CreateUserDto, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.users.create(body, actorId);
  }

  @Patch(':id')
  @RequirePermission(PERMISSIONS.DETAILED_USER_PAGE)
  async update(
    @Param('id') id: string,
    @Body() body: UpdateUserDto,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.users.update(id, body, actorId);
  }
}
