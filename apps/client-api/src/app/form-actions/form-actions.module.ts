import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { AppEsignModule } from '../esign/esign-app.module.js';
import { PermissionsModule } from '../common/permissions.module.js';
import { WorkflowNotificationsModule } from '../workflow-notifications/workflow-notifications.module.js';
import { FormActionEngine } from './form-action-engine/form-action.engine.js';
import { FormActionsController } from './form-actions.controller.js';
import { FormActionsService } from './form-actions.service.js';
import { EsignRecoveryService } from './esign-recovery/esign-recovery.service.js';

@Module({
  imports: [PermissionsModule, WorkflowNotificationsModule, AppEsignModule],
  controllers: [FormActionsController],
  providers: [FormActionsService, FormActionEngine, EsignRecoveryService, PrismaService],
  exports: [EsignRecoveryService],
})
export class FormActionsModule {}
