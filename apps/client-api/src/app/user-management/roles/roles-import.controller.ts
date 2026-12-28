import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '@clm/client-database';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import { RequirePermission } from '../../common/require-permission.decorator.js';
import { resolveActorProfileId } from '../common/actor.js';
import { RolesImportService } from './roles-import.service.js';
import type { ImportRolesDto } from './dto/role-import.dto.js';

@Controller('user-management/roles/import')
@UseGuards(PermissionsGuard)
export class RolesImportController {
  constructor(
    private readonly rolesImport: RolesImportService,
    private readonly db: PrismaService,
  ) {}

  @Post('validate')
  @RequirePermission(PERMISSIONS.ADD_ROLES_PAGE)
  validate(@Body() body: ImportRolesDto) {
    return this.rolesImport.validate(body);
  }

  @Post()
  @RequirePermission(PERMISSIONS.ADD_ROLES_PAGE)
  async import(
    @Body() body: ImportRolesDto,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.rolesImport.import(body, actorId);
  }
}
