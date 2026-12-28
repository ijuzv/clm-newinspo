import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { WelcomeNotificationService } from './welcome-notification.service.js';
import { VendorOnboardNotificationService } from './vendor-onboard-notification.service.js';

@Module({
  imports: [NotificationsModule],
  providers: [
    WelcomeNotificationService,
    VendorOnboardNotificationService,
    PrismaService,
  ],
  exports: [WelcomeNotificationService, VendorOnboardNotificationService],
})
export class WelcomeNotificationsModule {}
