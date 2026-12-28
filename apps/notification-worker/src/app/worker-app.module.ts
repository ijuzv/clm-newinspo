import { Module } from '@nestjs/common';
import { AdminPrismaService } from '@clm/admin-database';
import { PrismaService } from '@clm/client-database';
import { NotificationAdminModule } from '@clm/notification-admin';
import { NotificationTenantModule } from '@clm/notification-tenant';
import { NotificationChannelsModule } from '@clm/notification-channels';
import {
  NotificationProvidersModule,
  SesEmailProvider,
  SlackWebhookProvider,
} from '@clm/notification-providers';
import { NotificationTemplatesModule } from '@clm/notification-templates';
import { OutboxPollerService } from './outbox-poller.service.js';
import { DeliveryProcessorService } from './delivery-processor.service.js';
import { RecipientResolverService } from './recipient-resolver.service.js';

const plane = process.env.WORKER_PLANE ?? 'tenant';
const templateCatalog = plane === 'admin' ? 'admin' : 'tenant';

@Module({
  imports: [
    NotificationProvidersModule.forRoot({
      email: { useClass: SesEmailProvider },
      slack: { useClass: SlackWebhookProvider },
    }),
    NotificationChannelsModule,
    NotificationTemplatesModule.forRoot(templateCatalog),
    NotificationAdminModule,
    NotificationTenantModule,
  ],
  providers: [
    AdminPrismaService,
    PrismaService,
    OutboxPollerService,
    DeliveryProcessorService,
    RecipientResolverService,
  ],
})
export class WorkerAppModule {}
