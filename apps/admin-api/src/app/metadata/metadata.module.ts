import { Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { ClientsModule } from '../clients/clients.module.js';
import { MetadataController } from './metadata.controller.js';
import { MetadataService } from './metadata.service.js';

@Module({
  imports: [ClientsModule],
  controllers: [MetadataController],
  providers: [MetadataService, AdminPrismaService],
})
export class MetadataModule {}
