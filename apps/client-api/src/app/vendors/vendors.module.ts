import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { NotificationTenantModule } from '@clm/notification-tenant';
import { WelcomeNotificationsModule } from '../welcome-notifications/welcome-notifications.module.js';
import { NdaNotificationService } from './nda-notification.service.js';
import { VendorsController } from './vendors.controller.js';
import { VendorsService } from './vendors.service.js';

@Module({
  imports: [WelcomeNotificationsModule, NotificationTenantModule],
  controllers: [VendorsController],
  providers: [VendorsService, NdaNotificationService, PrismaService],
  exports: [VendorsService],
})
export class VendorsModule {}
