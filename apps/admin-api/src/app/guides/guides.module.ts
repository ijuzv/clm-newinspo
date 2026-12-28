import { Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { ClientsModule } from '../clients/clients.module.js';
import { GuidesController } from './guides.controller.js';
import { GuidesService } from './guides.service.js';

@Module({
  imports: [ClientsModule],
  controllers: [GuidesController],
  providers: [GuidesService, AdminPrismaService],
})
export class GuidesModule {}
