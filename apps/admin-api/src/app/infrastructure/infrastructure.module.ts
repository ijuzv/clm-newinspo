import { Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { ClientsModule } from '../clients/clients.module.js';
import { InfrastructureRegistryService } from './infrastructure-registry.service.js';
import { InfrastructureController } from './infrastructure.controller.js';

@Module({
  imports: [ClientsModule],
  controllers: [InfrastructureController],
  providers: [AdminPrismaService, InfrastructureRegistryService],
  exports: [InfrastructureRegistryService],
})
export class InfrastructureModule {}
