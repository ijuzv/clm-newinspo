import { Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { ClientsModule } from '../clients/clients.module.js';
import { StacksController } from './stacks.controller.js';
import { StacksService } from './stacks.service.js';

@Module({
  imports: [ClientsModule],
  controllers: [StacksController],
  providers: [StacksService, AdminPrismaService],
})
export class StacksModule {}
