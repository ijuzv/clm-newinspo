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
import { DepartmentsService } from './departments.service.js';
import type {
  CreateDepartmentDto,
  UpdateDepartmentDto,
} from './dto/department-request.dto.js';

@Controller('user-management/departments')
@UseGuards(PermissionsGuard)
export class DepartmentsController {
  constructor(
    private readonly departments: DepartmentsService,
    private readonly db: PrismaService,
  ) {}

  @Get()
  @RequirePermission(PERMISSIONS.VIEW_DEPARTMENT_TAB)
  findAll(@Query() query: ListQuery) {
    return this.departments.findAll(query);
  }

  @Post()
  @RequirePermission(PERMISSIONS.ADD_DEPARTMENT_PAGE)
  async create(
    @Body() body: CreateDepartmentDto,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.departments.create(body, actorId);
  }

  @Patch(':id')
  @RequirePermission(PERMISSIONS.DETAILED_DEPARTMENT_PAGE)
  async update(
    @Param('id') id: string,
    @Body() body: UpdateDepartmentDto,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.departments.update(id, body, actorId);
  }
}
