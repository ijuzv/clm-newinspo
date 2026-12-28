import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { PrismaService } from '@clm/client-database';
import { auth } from '../auth.js';
import { bearerToSessionCookie } from '../lib/bearer-to-session-cookie.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthMetaModule } from './auth-meta/auth-meta.module.js';
import { ConfigModule } from './config/config.module.js';
import { TestClientModule } from './test-client/test-client.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { UserManagementModule } from './user-management/user-management.module.js';
import { EntitlementsModule } from './entitlements/entitlements.module.js';
import { FormTemplatesModule } from './form-templates/form-templates.module.js';
import { FormSubmissionsModule } from './form-submissions/form-submissions.module.js';
import { FormDetailModule } from './form-detail/form-detail.module.js';
import { FormActionsModule } from './form-actions/form-actions.module.js';
import { CronModule } from './cron/cron.module.js';
import { ScheduledJobsModule } from './scheduled-jobs/scheduled-jobs.module.js';
import { AdminModule } from './admin/admin.module.js';
import { ConfigurationsModule } from './configurations/configurations.module.js';
import { DropDownModule } from './drop-down/drop-down.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { NotificationTemplatesModule } from './notification-templates/notification-templates.module.js';
import { WorkflowSetupsModule } from './workflow-setups/workflow-setups.module.js';
import { PermissionsModule } from './common/permissions.module.js';
import { requestActorStoreMiddleware } from './common/request-actor-store.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { VendorsModule } from './vendors/vendors.module.js';
import { VendorSentimentModule } from './vendor-sentiment/vendor-sentiment.module.js';
import { AppEsignModule } from './esign/esign-app.module.js';
import { ContractManagementModule } from './contract-management/contract-management.module.js';
import { ConnectorsModule } from './connectors/connectors.module.js';
import { ProposalsModule } from './proposals/proposals.module.js';
import { ProposalEvaluationModule } from './proposal-evaluation/proposal-evaluation.module.js';
import { RfpModule } from './rfp/rfp.module.js';
import { AskAiModule } from './ask-ai/ask-ai.module.js';
import { DocumentCategoriesModule } from './document-categories/document-categories.module.js';
import { SupportModule } from './support/support.module.js';
import { MyActivityModule } from './my-activity/my-activity.module.js';
import { GuidesModule } from './guides/guides.module.js';

@Module({
  imports: [
    AuthModule.forRoot({ auth }),
    AuthMetaModule,
    ConfigModule,
    PermissionsModule,
    TestClientModule,
    NotificationsModule,
    UserManagementModule,
    EntitlementsModule,
    WorkflowSetupsModule,
    FormTemplatesModule,
    FormSubmissionsModule,
    FormDetailModule,
    FormActionsModule,
    CronModule,
    ScheduledJobsModule,
    AdminModule,
    ConfigurationsModule,
    DropDownModule,
    ProfileModule,
    NotificationTemplatesModule,
    DashboardModule,
    VendorsModule,
    VendorSentimentModule,
    AppEsignModule,
    ContractManagementModule,
    ConnectorsModule,
    ProposalsModule,
    ProposalEvaluationModule,
    RfpModule,
    AskAiModule,
    DocumentCategoriesModule,
    SupportModule,
    MyActivityModule,
    GuidesModule,
  ],
  controllers: [AppController],
  providers: [AppService, PrismaService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(requestActorStoreMiddleware, bearerToSessionCookie)
      .forRoutes('*');
  }
}
