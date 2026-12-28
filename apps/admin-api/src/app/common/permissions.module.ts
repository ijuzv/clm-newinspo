import { Global, Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { ActorPermissionsService } from './actor-permissions.service.js';
import { PermissionsGuard } from './permissions.guard.js';

@Global()
@Module({
  providers: [AdminPrismaService, ActorPermissionsService, PermissionsGuard],
  exports: [AdminPrismaService, ActorPermissionsService, PermissionsGuard],
})
export class PermissionsModule {}
