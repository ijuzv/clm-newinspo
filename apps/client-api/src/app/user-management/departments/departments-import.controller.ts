import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '@clm/client-database';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import { RequirePermission } from '../../common/require-permission.decorator.js';
import { resolveActorProfileId } from '../common/actor.js';
import { DepartmentsImportService } from './departments-import.service.js';
import type { ImportDepartmentsDto } from './dto/department-import.dto.js';

@Controller('user-management/departments/import')
@UseGuards(PermissionsGuard)
export class DepartmentsImportController {
  constructor(
    private readonly departmentsImport: DepartmentsImportService,
    private readonly db: PrismaService,
  ) {}

  @Post('validate')
  @RequirePermission(PERMISSIONS.ADD_DEPARTMENT_PAGE)
  validate(@Body() body: ImportDepartmentsDto) {
    return this.departmentsImport.validate(body);
  }

  @Post()
  @RequirePermission(PERMISSIONS.ADD_DEPARTMENT_PAGE)
  async import(
    @Body() body: ImportDepartmentsDto,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.departmentsImport.import(body, actorId);
  }
}
