import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { NotificationTenantModule } from '@clm/notification-tenant';
import { PermissionsModule } from '../common/permissions.module.js';
import { WorkflowEngineModule } from '../workflow-engine/workflow-engine.module.js';
import { CronModule } from '../cron/cron.module.js';
import { RfpActionEngine } from './actions/rfp-action.engine.js';
import { RfpActionsController } from './actions/rfp-actions.controller.js';
import { RfpActionsService } from './actions/rfp-actions.service.js';
import { RfpDetailController } from './detail/rfp-detail.controller.js';
import { RfpDetailService } from './detail/rfp-detail.service.js';
import { RfpProposalDetailService } from './detail/rfp-proposal-detail.service.js';
import { RfpCancelService } from './cancel/rfp-cancel.service.js';
import { RfpController } from './rfp.controller.js';
import { RfpService } from './rfp.service.js';

@Module({
  imports: [
    PermissionsModule,
    WorkflowEngineModule,
    NotificationTenantModule,
    CronModule,
  ],
  controllers: [RfpActionsController, RfpDetailController, RfpController],
  providers: [
    RfpService,
    RfpDetailService,
    RfpProposalDetailService,
    RfpActionsService,
    RfpActionEngine,
    RfpCancelService,
    PrismaService,
  ],
  exports: [RfpService],
})
export class RfpModule {}
