import { Global, Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { ActorPermissionsService } from './actor-permissions.service.js';
import { PermissionsGuard } from './permissions.guard.js';

@Global()
@Module({
  providers: [PrismaService, ActorPermissionsService, PermissionsGuard],
  exports: [ActorPermissionsService, PermissionsGuard],
})
export class PermissionsModule {}
