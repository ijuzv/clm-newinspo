import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { NotificationTemplatesModule } from '@clm/notification-templates';
import { ConnectorRepository } from './connector.repository.js';
import { TenantNotificationRepository } from './tenant-notification.repository.js';
import { TenantNotificationService } from './tenant-notification.service.js';

@Module({
  imports: [NotificationTemplatesModule.forRoot('tenant')],
  providers: [
    PrismaService,
    ConnectorRepository,
    TenantNotificationRepository,
    TenantNotificationService,
  ],
  exports: [
    TenantNotificationService,
    TenantNotificationRepository,
    ConnectorRepository,
  ],
})
export class NotificationTenantModule {}
