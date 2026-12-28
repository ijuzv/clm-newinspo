import { Module } from '@nestjs/common';
import { NotificationAdminModule } from '@clm/notification-admin';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsQueryService } from './notifications-query.service.js';

@Module({
  imports: [NotificationAdminModule],
  controllers: [NotificationsController],
  providers: [NotificationsQueryService],
  exports: [NotificationAdminModule],
})
export class NotificationsModule {}
