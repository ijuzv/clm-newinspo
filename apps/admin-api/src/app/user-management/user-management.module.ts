import { Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { UsersController } from './users/users.controller.js';
import { UsersService } from './users/users.service.js';
import { RolesController } from './roles/roles.controller.js';
import { RolesService } from './roles/roles.service.js';
import { FeaturesController } from './features/features.controller.js';
import { ModulesController } from './modules/modules.controller.js';
import { PermissionsController } from './permissions/permissions.controller.js';

@Module({
  controllers: [
    UsersController,
    RolesController,
    FeaturesController,
    ModulesController,
    PermissionsController,
  ],
  providers: [AdminPrismaService, UsersService, RolesService],
})
export class UserManagementModule {}
