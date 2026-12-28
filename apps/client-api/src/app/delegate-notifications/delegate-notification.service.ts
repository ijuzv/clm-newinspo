import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { buildDelegateNotificationContext } from './build-delegate-notification-context.js';
import { DELEGATE_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import { emitDelegateNotification } from './emit-delegate-notification.js';

export type NotifyDelegateEnabledInput = {
  ownerId: string;
  delegateUserId: string;
  delegateFrom?: string | null;
  delegateTo?: string | null;
};

export type NotifyDelegateDisabledInput = {
  ownerId: string;
  delegateUserId: string;
  /** Distinguishes cron expiry vs profile removal for idempotency. */
  reason: 'expired' | 'removed';
  mappingId?: string;
  idempotencySuffix?: string;
};

type ProfileNotifyRow = {
  name: string;
  email: string | null;
};

/**
 * Profile + cron delegate assignment emails. DB template required — no in-code fallback.
 */
@Injectable()
export class DelegateNotificationService {
  private readonly logger = new Logger(DelegateNotificationService.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
  ) {}

  async notifyEnabled(input: NotifyDelegateEnabledInput): Promise<void> {
    try {
      await this.notifyEnabledInner(input);
    } catch (err) {
      this.logger.error(
        `notifyEnabled failed ownerId=${input.ownerId} delegateUserId=${input.delegateUserId}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  async notifyDisabled(input: NotifyDelegateDisabledInput): Promise<void> {
    try {
      await this.notifyDisabledInner(input);
    } catch (err) {
      this.logger.error(
        `notifyDisabled failed ownerId=${input.ownerId} delegateUserId=${input.delegateUserId}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  /** Batch after cron expiry — one email per expired mapping. */
  async notifyExpiredBatch(
    rows: Array<{ id: string; userId: string; delegateUserId: string }>,
    todayIso: string,
  ): Promise<void> {
    for (const row of rows) {
      await this.notifyDisabled({
        ownerId: row.userId,
        delegateUserId: row.delegateUserId,
        reason: 'expired',
        mappingId: row.id,
        idempotencySuffix: todayIso,
      });
    }
  }

  private async notifyDisabledInner(
    input: NotifyDelegateDisabledInput,
  ): Promise<void> {
    const profiles = await this.loadProfiles([
      input.ownerId,
      input.delegateUserId,
    ]);
    const email = profiles.get(input.delegateUserId)?.email;
    if (!email) return;

    const context = buildDelegateNotificationContext({
      ownerName: profiles.get(input.ownerId)?.name ?? null,
      delegateName: profiles.get(input.delegateUserId)?.name ?? null,
      disabledDate: new Date().toISOString().slice(0, 10),
    });

    // Include deactivatedAt so re-disabling the same person after a re-enable
    // is not collapsed by outbox idempotency from a prior remove.
    const deactivatedAt =
      input.idempotencySuffix ?? new Date().toISOString();
    const idempotencyKey =
      input.reason === 'expired' && input.mappingId
        ? `delegate-expire:${input.mappingId}:${deactivatedAt}`
        : `delegate-disable:${input.ownerId}:${input.delegateUserId}:${input.reason}:${deactivatedAt}`;

    await emitDelegateNotification(
      { db: this.db, tenantNotifications: this.tenantNotifications },
      {
        templateCode: DELEGATE_NOTIFICATION_TEMPLATE_CODE.DISABLED,
        recipientEmails: [email],
        context,
        idempotencyKey,
      },
    );
  }

  private async notifyEnabledInner(
    input: NotifyDelegateEnabledInput,
  ): Promise<void> {
    const profiles = await this.loadProfiles([
      input.ownerId,
      input.delegateUserId,
    ]);
    const email = profiles.get(input.delegateUserId)?.email;
    if (!email) return;

    const hasEndDate = Boolean(input.delegateTo?.trim());
    const context = buildDelegateNotificationContext({
      ownerName: profiles.get(input.ownerId)?.name ?? null,
      delegateName: profiles.get(input.delegateUserId)?.name ?? null,
      delegateFrom: input.delegateFrom,
      delegateTo: input.delegateTo,
    });

    const from = input.delegateFrom?.trim() ?? '';
    const to = input.delegateTo?.trim() ?? '';
    // Include activatedAt so re-enabling the same person (same window) is not
    // collapsed by outbox idempotency from a prior enable.
    const activatedAt = new Date().toISOString();
    await emitDelegateNotification(
      { db: this.db, tenantNotifications: this.tenantNotifications },
      {
        templateCode: hasEndDate
          ? DELEGATE_NOTIFICATION_TEMPLATE_CODE.ENABLED_UNTIL
          : DELEGATE_NOTIFICATION_TEMPLATE_CODE.ENABLED_ALWAYS,
        recipientEmails: [email],
        context,
        idempotencyKey: `delegate-enable:${input.ownerId}:${input.delegateUserId}:${hasEndDate ? 'until' : 'always'}:${from}:${to}:${activatedAt}`,
      },
    );
  }

  /** Email + display names in one query; skip quietly when delegate has no email. */
  private async loadProfiles(
    profileIds: string[],
  ): Promise<Map<string, ProfileNotifyRow>> {
    const unique = [...new Set(profileIds.filter(Boolean))];
    if (!unique.length) return new Map();

    const rows = await this.db.userProfile.findMany({
      where: { id: { in: unique }, isActive: true },
      select: { id: true, firstName: true, lastName: true, email: true },
    });

    const map = new Map<string, ProfileNotifyRow>();
    for (const row of rows) {
      const email = row.email?.trim() || null;
      map.set(row.id, {
        name: `${row.firstName} ${row.lastName}`.trim(),
        email: email && email.includes('@') ? email : null,
      });
    }
    return map;
  }
}
