import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { NotificationTenantModule } from '@clm/notification-tenant';
import { PermissionsModule } from '../common/permissions.module.js';
import { WorkflowEngineModule } from '../workflow-engine/workflow-engine.module.js';
import { ProposalEvaluationActionsService } from './proposal-evaluation-actions.service.js';
import { ProposalEvaluationController } from './proposal-evaluation.controller.js';
import { ProposalEvaluationStartService } from './proposal-evaluation-start.service.js';

@Module({
  imports: [PermissionsModule, WorkflowEngineModule, NotificationTenantModule],
  controllers: [ProposalEvaluationController],
  providers: [
    ProposalEvaluationStartService,
    ProposalEvaluationActionsService,
    PrismaService,
  ],
  exports: [ProposalEvaluationStartService, ProposalEvaluationActionsService],
})
export class ProposalEvaluationModule {}

