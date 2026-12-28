import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { WorkflowNotificationService } from './workflow-notification.service.js';

@Module({
  imports: [NotificationsModule],
  providers: [WorkflowNotificationService, PrismaService],
  exports: [WorkflowNotificationService],
})
export class WorkflowNotificationsModule {}
