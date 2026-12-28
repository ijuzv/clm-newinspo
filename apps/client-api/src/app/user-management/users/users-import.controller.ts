import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '@clm/client-database';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import { RequirePermission } from '../../common/require-permission.decorator.js';
import { resolveActorProfileId } from '../common/actor.js';
import { UsersImportService } from './users-import.service.js';
import type { ImportUsersDto } from './dto/user-import.dto.js';

@Controller('user-management/users/import')
@UseGuards(PermissionsGuard)
export class UsersImportController {
  constructor(
    private readonly usersImport: UsersImportService,
    private readonly db: PrismaService,
  ) {}

  @Post('validate')
  @RequirePermission(PERMISSIONS.ADD_USER_PAGE)
  validate(@Body() body: ImportUsersDto) {
    return this.usersImport.validate(body);
  }

  @Post()
  @RequirePermission(PERMISSIONS.ADD_USER_PAGE)
  async import(
    @Body() body: ImportUsersDto,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.usersImport.import(body, actorId);
  }
}
