import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { NotificationTenantModule } from '@clm/notification-tenant';
import { ActorPermissionsService } from '../common/actor-permissions.service.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsQueryService } from './notifications-query.service.js';

@Module({
  imports: [NotificationTenantModule],
  controllers: [NotificationsController],
  providers: [NotificationsQueryService, PrismaService, ActorPermissionsService],
  exports: [NotificationTenantModule],
})
export class NotificationsModule {}
