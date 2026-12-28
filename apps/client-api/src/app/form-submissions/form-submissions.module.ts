import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { PermissionsModule } from '../common/permissions.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { WorkflowEngineModule } from '../workflow-engine/workflow-engine.module.js';
import { WorkflowNotificationsModule } from '../workflow-notifications/workflow-notifications.module.js';
import { AppEsignModule } from '../esign/esign-app.module.js';
import { FormSubmissionsController } from './form-submissions.controller.js';
import { FormSubmissionsImportService } from './form-submissions-import.service.js';
import { FormSubmissionsService } from './form-submissions.service.js';

@Module({
  imports: [
    WorkflowEngineModule,
    WorkflowNotificationsModule,
    PermissionsModule,
    DocumentsModule,
    AppEsignModule,
  ],
  controllers: [FormSubmissionsController],
  providers: [
    FormSubmissionsService,
    FormSubmissionsImportService,
    PrismaService,
  ],
  exports: [FormSubmissionsService],
})
export class FormSubmissionsModule {}