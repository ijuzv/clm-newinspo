import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { EntitlementSyncService } from './entitlement-sync.service.js';
import { EntitlementsController } from './entitlements.controller.js';

@Module({
  controllers: [EntitlementsController],
  providers: [PrismaService, EntitlementSyncService],
  exports: [EntitlementSyncService],
})
export class EntitlementsModule {}
