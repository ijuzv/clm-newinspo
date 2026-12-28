import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { AdminPrismaService } from '@clm/admin-database';
import { auth } from '../auth.js';
import { AuthMetaModule } from './auth-meta/auth-meta.module.js';
import { ClientsModule } from './clients/clients.module.js';
import { AdminModule } from './admin/admin.module.js';
import { StacksModule } from './stacks/stacks.module.js';
import { FeatureFlagsModule } from './feature-flags/feature-flags.module.js';
import { MetadataModule } from './metadata/metadata.module.js';
import { TestAdminModule } from './test-admin/test-admin.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { InfrastructureModule } from './infrastructure/infrastructure.module.js';
import { MonitoringModule } from './monitoring/monitoring.module.js';
import { CostModule } from './cost/cost.module.js';
import { PermissionsModule } from './common/permissions.module.js';
import { requestActorStoreMiddleware } from './common/request-actor-store.js';
import { ProfileModule } from './profile/profile.module.js';
import { UserManagementModule } from './user-management/user-management.module.js';
import { ProvisioningModule } from './provisioning/provisioning.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { SupportTicketsModule } from './support-tickets/support-tickets.module.js';
import { GuidesModule } from './guides/guides.module.js';
import { ConnectorsModule } from './connectors/connectors.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

@Module({
  imports: [
    AuthModule.forRoot({
      auth,
      // Nest bodyParser is off. This middleware parses the request JSON; default is 100kb.
      // 6mb matches the Lambda sync payload cap.
      bodyParser: {
        json: { limit: '6mb' },
        urlencoded: { limit: '6mb' },
      },
    }),
    PermissionsModule,
    ProfileModule,
    UserManagementModule,
    AuthMetaModule,
    ClientsModule,
    AdminModule,
    StacksModule,
    FeatureFlagsModule,
    MetadataModule,
    TestAdminModule,
    NotificationsModule,
    InfrastructureModule,
    MonitoringModule,
    CostModule,
    ProvisioningModule,
    DashboardModule,
    SupportTicketsModule,
    GuidesModule,
    ConnectorsModule,
  ],
  controllers: [AppController],
  providers: [AppService, AdminPrismaService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(requestActorStoreMiddleware).forRoutes('*');
  }
}
