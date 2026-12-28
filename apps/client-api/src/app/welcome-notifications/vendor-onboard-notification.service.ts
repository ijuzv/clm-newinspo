import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { VENDOR_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import { buildVendorOnboardNotificationContext } from './build-vendor-onboard-notification-context.js';
import { emitWelcomeNotification } from './emit-welcome-notification.js';

export type NotifyVendorOnboardInput = {
  organisationId: string;
  profileId: string;
  contactPersonName: string;
  email: string;
  organisationName: string;
  password: string;
};

@Injectable()
export class VendorOnboardNotificationService {
  private readonly logger = new Logger(VendorOnboardNotificationService.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
  ) {}

  /** Post-create vendor onboard email — never throws. */
  async notifyVendorOnboard(input: NotifyVendorOnboardInput): Promise<void> {
    try {
      const context = buildVendorOnboardNotificationContext(input);
      const result = await emitWelcomeNotification(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        {
          templateCode: VENDOR_NOTIFICATION_TEMPLATE_CODE.ONBOARD,
          recipientEmails: [input.email],
          context,
          idempotencyKey: `vendor-onboard:${input.organisationId}:${input.profileId}`,
        },
      );
      if (!result.emitted) {
        this.logger.warn(
          `Vendor onboard email skipped organisationId=${input.organisationId} (no template or invalid email)`,
        );
      }
    } catch (err) {
      this.logger.error(
        `Vendor onboard email failed organisationId=${input.organisationId}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }
}
