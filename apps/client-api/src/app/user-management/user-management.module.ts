import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { PrismaService } from '@clm/client-database';
import { WelcomeNotificationsModule } from '../welcome-notifications/welcome-notifications.module.js';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { DepartmentsController } from './departments/departments.controller.js';
import { DepartmentsImportController } from './departments/departments-import.controller.js';
import { DepartmentsImportService } from './departments/departments-import.service.js';
import { DepartmentsService } from './departments/departments.service.js';
import { FeaturesController } from './features/features.controller.js';
import { FeaturesService } from './features/features.service.js';
import { ModulesController } from './modules/modules.controller.js';
import { ModulesService } from './modules/modules.service.js';
import { PermissionsController } from './permissions/permissions.controller.js';
import { PermissionsService } from './permissions/permissions.service.js';
import { RolesController } from './roles/roles.controller.js';
import { RolesImportController } from './roles/roles-import.controller.js';
import { RolesImportService } from './roles/roles-import.service.js';
import { RolesService } from './roles/roles.service.js';
import { UsersController } from './users/users.controller.js';
import { UsersImportController } from './users/users-import.controller.js';
import { UsersImportService } from './users/users-import.service.js';
import { UsersService } from './users/users.service.js';

@Module({
  imports: [WelcomeNotificationsModule],
  controllers: [
    UsersController,
    UsersImportController,
    DepartmentsController,
    DepartmentsImportController,
    RolesController,
    RolesImportController,
    FeaturesController,
    ModulesController,
    PermissionsController,
  ],
  providers: [
    PrismaService,
    UsersService,
    UsersImportService,
    DepartmentsService,
    DepartmentsImportService,
    RolesService,
    RolesImportService,
    FeaturesService,
    ModulesService,
    PermissionsService,
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class UserManagementModule {}
