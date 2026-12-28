import { Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { ClientsModule } from '../clients/clients.module.js';
import { CostController } from './cost.controller.js';
import { CostExplorerService } from './cost-explorer.service.js';
import { CostService } from './cost.service.js';
import { CostSyncService } from './cost-sync.service.js';

@Module({
  imports: [ClientsModule],
  controllers: [CostController],
  providers: [
    AdminPrismaService,
    CostExplorerService,
    CostService,
    CostSyncService,
  ],
  exports: [CostExplorerService, CostService, CostSyncService],
})
export class CostModule {}
