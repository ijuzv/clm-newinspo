import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { USER_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import { buildWelcomeNotificationContext } from './build-welcome-notification-context.js';
import { emitWelcomeNotification } from './emit-welcome-notification.js';

export type NotifyWelcomeUserInput = {
  profileId: string;
  email: string;
  firstName: string;
  lastName: string;
};

@Injectable()
export class WelcomeNotificationService {
  private readonly logger = new Logger(WelcomeNotificationService.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
  ) {}

  /** Post-create welcome email — never throws; skips when DB template missing. */
  async notifyNewUser(input: NotifyWelcomeUserInput): Promise<void> {
    try {
      const context = buildWelcomeNotificationContext(input);
      const result = await emitWelcomeNotification(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        {
          templateCode: USER_NOTIFICATION_TEMPLATE_CODE.WELCOME,
          recipientEmails: [input.email],
          context,
          idempotencyKey: `welcome:${input.profileId}`,
        },
      );
      if (!result.emitted) {
        this.logger.warn(
          `Welcome email skipped profileId=${input.profileId} (no welcome template or invalid email)`,
        );
      }
    } catch (err) {
      this.logger.error(
        `Welcome email failed profileId=${input.profileId}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }
}
