import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { ActorPermissionsService } from '../../common/actor-permissions.service.js';
import { RepositoryController } from './repository.controller.js';
import { RepositoryService } from './repository.service.js';

@Module({
  controllers: [RepositoryController],
  providers: [RepositoryService, PrismaService, ActorPermissionsService],
  exports: [RepositoryService],
})
export class RepositoryModule {}
