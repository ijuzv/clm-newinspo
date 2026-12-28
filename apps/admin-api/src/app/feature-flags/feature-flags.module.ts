import { Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { ClientsModule } from '../clients/clients.module.js';
import { FeatureFlagsController } from './feature-flags.controller.js';
import { FeatureFlagsService } from './feature-flags.service.js';

@Module({
  imports: [ClientsModule],
  controllers: [FeatureFlagsController],
  providers: [FeatureFlagsService, AdminPrismaService],
  exports: [FeatureFlagsService],
})
export class FeatureFlagsModule {}
