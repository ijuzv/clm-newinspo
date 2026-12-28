import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { DocumentsModule } from '../documents/documents.module.js';
import { ContractAiSummaryService } from './contract-ai-summary.service.js';
import { FormActionsModule } from '../form-actions/form-actions.module.js';
import { WorkflowNotificationsModule } from '../workflow-notifications/workflow-notifications.module.js';
import { DetailPermissionValidationEngine } from './engines/detail-permission-validation.engine.js';
import { FormDetailController } from './form-detail.controller.js';
import { FormDetailService } from './form-detail.service.js';

@Module({
  imports: [FormActionsModule, WorkflowNotificationsModule, DocumentsModule],
  controllers: [FormDetailController],
  providers: [
    FormDetailService,
    ContractAiSummaryService,
    DetailPermissionValidationEngine,
    PrismaService,
  ],
  exports: [FormDetailService, ContractAiSummaryService],
})
export class FormDetailModule {}
