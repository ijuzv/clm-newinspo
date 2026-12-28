import { Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { ClientsModule } from '../clients/clients.module.js';
import { ConnectorsController } from './connectors.controller.js';
import { ConnectorsService } from './connectors.service.js';

@Module({
  imports: [ClientsModule],
  controllers: [ConnectorsController],
  providers: [ConnectorsService, AdminPrismaService],
})
export class ConnectorsModule {}
