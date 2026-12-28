import { Module, forwardRef } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { NotificationAdminModule } from '@clm/notification-admin';
import { ClientsController } from './clients.controller.js';
import { ClientsService } from './clients.service.js';
import { ClientDatabaseSyncService } from './client-database-sync.service.js';
import { ProvisioningModule } from '../provisioning/provisioning.module.js';

@Module({
  imports: [NotificationAdminModule, forwardRef(() => ProvisioningModule)],
  controllers: [ClientsController],
  providers: [ClientsService, ClientDatabaseSyncService, AdminPrismaService],
  exports: [ClientsService, ClientDatabaseSyncService],
})
export class ClientsModule {}
