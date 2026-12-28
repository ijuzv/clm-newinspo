import { Module } from '@nestjs/common';
import {
  ESIGN_NOTIFICATION_PORT,
  ESIGN_PDF_SOURCE_PORT,
  ESIGN_SIGNED_PDF_ARCHIVE_PORT,
  EsignModule,
} from '@clm/esign';
import { PrismaService } from '@clm/client-database';
import { NotificationTenantModule } from '@clm/notification-tenant';
import { WorkflowNotificationsModule } from '../workflow-notifications/workflow-notifications.module.js';
import { EsignTriggerController } from './esign.trigger.controller.js';
import { EsignCallbackWorkflowService } from './esign-callback-workflow.service.js';
import { EsignNotificationAdapter } from './esign-notification.adapter.js';
import { EsignSignedPdfArchiveAdapter } from './esign-signed-pdf-archive.adapter.js';
import { EsignWorkflowCallbackRegistrar } from './esign-workflow-callback.registrar.js';
import { EsignPdfSourceAdapter } from './esign-pdf-source.adapter.js';

const esignModule = EsignModule.register({
  notificationPort: {
    provide: ESIGN_NOTIFICATION_PORT,
    useClass: EsignNotificationAdapter,
  },
  signedPdfArchivePort: {
    provide: ESIGN_SIGNED_PDF_ARCHIVE_PORT,
    useClass: EsignSignedPdfArchiveAdapter,
  },
  pdfSourcePort: {
    provide: ESIGN_PDF_SOURCE_PORT,
    useClass: EsignPdfSourceAdapter,
  },
});

@Module({
  imports: [
    NotificationTenantModule,
    WorkflowNotificationsModule,
    esignModule,
  ],
  controllers: [EsignTriggerController],
  providers: [
    EsignCallbackWorkflowService,
    EsignWorkflowCallbackRegistrar,
    PrismaService,
  ],
  exports: [esignModule, EsignCallbackWorkflowService],
})
export class AppEsignModule {}
