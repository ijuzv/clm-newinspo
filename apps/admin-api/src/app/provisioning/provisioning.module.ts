import { Module, forwardRef } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { NotificationAdminModule } from '@clm/notification-admin';
import { ClientsModule } from '../clients/clients.module.js';
import { ProvisioningController } from './provisioning.controller.js';
import { ProvisioningService } from './provisioning.service.js';

@Module({
  imports: [
    NotificationAdminModule,
    forwardRef(() => ClientsModule),
  ],
  controllers: [ProvisioningController],
  providers: [ProvisioningService, AdminPrismaService],
  exports: [ProvisioningService],
})
export class ProvisioningModule {}
