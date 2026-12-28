import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { NotificationTenantModule } from '@clm/notification-tenant';
import { AppEsignModule } from '../esign/esign-app.module.js';
import { ConnectorsController } from './connectors.controller.js';
import { ConnectorsService } from './connectors.service.js';
import { EsignProviderMigrateService } from './esign-provider-migrate.service.js';

@Module({
  imports: [NotificationTenantModule, AppEsignModule],
  controllers: [ConnectorsController],
  providers: [ConnectorsService, EsignProviderMigrateService, PrismaService],
})
export class ConnectorsModule {}
