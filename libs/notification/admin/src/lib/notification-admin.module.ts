import { Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { NotificationTemplatesModule } from '@clm/notification-templates';
import { AdminNotificationRepository } from './admin-notification.repository.js';
import { AdminNotificationService } from './admin-notification.service.js';
import { SuperAdminTemplateSyncService } from './services/superadmin-template-sync.service.js';

@Module({
  imports: [NotificationTemplatesModule.forRoot('admin')],
  providers: [
    AdminPrismaService,
    AdminNotificationRepository,
    AdminNotificationService,
    SuperAdminTemplateSyncService,
  ],
  exports: [
    AdminNotificationService,
    AdminNotificationRepository,
    SuperAdminTemplateSyncService,
  ],
})
export class NotificationAdminModule {}
