import { Body, Controller, Post } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import {
  EntitlementSyncService,
  type EntitlementSyncPayload,
} from './entitlement-sync.service.js';

/** Internal sync from admin provision/entitlement updates. */
@Controller('internal/entitlements')
export class EntitlementsController {
  constructor(private readonly sync: EntitlementSyncService) {}

  @Post('sync')
  @AllowAnonymous()
  apply(@Body() body: EntitlementSyncPayload) {
    return this.sync.apply(body);
  }
}
