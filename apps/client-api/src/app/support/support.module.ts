import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { NotificationTenantModule } from '@clm/notification-tenant';
import { SupportLimitNotifyController } from './support-limit-notify.controller.js';
import { SupportLimitNotifyService } from './support-limit-notify.service.js';

@Module({
  imports: [NotificationTenantModule],
  controllers: [SupportLimitNotifyController],
  providers: [SupportLimitNotifyService, PrismaService],
  exports: [SupportLimitNotifyService],
})
export class SupportModule {}
