import { Module, forwardRef } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { NotificationAdminModule } from '@clm/notification-admin';
import { ClientsModule } from '../clients/clients.module.js';
import { SupportTicketsController } from './support-tickets.controller.js';
import { SupportTicketsService } from './support-tickets.service.js';

@Module({
  imports: [NotificationAdminModule, forwardRef(() => ClientsModule)],
  controllers: [SupportTicketsController],
  providers: [SupportTicketsService, AdminPrismaService],
  exports: [SupportTicketsService],
})
export class SupportTicketsModule {}
