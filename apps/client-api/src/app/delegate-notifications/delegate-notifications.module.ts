import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { DelegateNotificationService } from './delegate-notification.service.js';

@Module({
  imports: [NotificationsModule],
  providers: [DelegateNotificationService, PrismaService],
  exports: [DelegateNotificationService],
})
export class DelegateNotificationsModule {}
