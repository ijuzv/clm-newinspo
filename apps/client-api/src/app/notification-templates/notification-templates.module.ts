import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { PermissionsModule } from '../common/permissions.module.js';
import {
  NotificationTemplatesController,
  NotificationTemplateTypesController,
} from './notification-templates.controller.js';
import { NotificationTemplatesService } from './notification-templates.service.js';

@Module({
  imports: [PermissionsModule],
  controllers: [
    NotificationTemplatesController,
    NotificationTemplateTypesController,
  ],
  providers: [NotificationTemplatesService, PrismaService],
})
export class NotificationTemplatesModule {}
