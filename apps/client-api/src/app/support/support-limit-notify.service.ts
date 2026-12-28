import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { RecipientType } from '@clm/notification-core';
import {
  TenantNotificationService,
  TenantNotificationType,
} from '@clm/notification-tenant';
import { ROLE_CODES } from '../common/constants.js';
import { ApiError } from '../user-management/common/api-error.js';
import {
  limitNotifyTemplateForType,
  renderLimitNotifyMail,
} from '../../mail/render-limit-notify-mail.js';
import type { LimitNotifyRequestDto } from './dto/limit-notify-request.dto.js';
import { parseLimitNotify } from './parse-limit-notify.js';
import {
  ADMIN_PORTAL_URL_ENV,
  LIMIT_NOTIFY_FE_MESSAGE,
} from './support.constants.js';

export type LimitNotifyResult = {
  ok: true;
  message: string;
  notifiedCount: number;
};

type TenantAdmin = {
  email: string;
  firstName: string;
  lastName: string;
};

@Injectable()
export class SupportLimitNotifyService {
  private readonly logger = new Logger(SupportLimitNotifyService.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
  ) {}

  async notify(
    profileId: string,
    dto: LimitNotifyRequestDto,
  ): Promise<LimitNotifyResult> {
    const parsed = parseLimitNotify(dto);
    if ('error' in parsed) {
      throw new ApiError('VALIDATION_ERROR', parsed.error);
    }

    const ticketUrl = this.resolveAdminPortalUrl();
    const admins = await this.loadTenantAdmins();
    if (admins.length === 0) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'No tenant admins are available to notify.',
      );
    }

    const [raiser, tenant] = await Promise.all([
      this.db.userProfile.findUnique({
        where: { id: profileId },
        select: { firstName: true, lastName: true, email: true },
      }),
      this.db.tenant.findFirst({
        where: { isActive: true },
        select: { name: true, slug: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const raiserName = raiser
      ? `${raiser.firstName} ${raiser.lastName}`.trim()
      : 'A user';
    const raiserEmail = raiser?.email ?? '';
    const tenantName = tenant?.name ?? 'Your tenant';
    const tenantSlug = tenant?.slug ?? '';
    const template = limitNotifyTemplateForType(parsed.type);
    const requestId = crypto.randomUUID();

    let notifiedCount = 0;
    for (const admin of admins) {
      const adminName =
        `${admin.firstName} ${admin.lastName}`.trim() || 'Admin';
      const { subject, html } = renderLimitNotifyMail(template, {
        adminName,
        tenantName,
        tenantSlug,
        raiserName,
        raiserEmail,
        message: parsed.body,
        ticketUrl,
      });

      try {
        await this.tenantNotifications.emit({
          type: TenantNotificationType.EMAIL_TEST,
          recipients: [
            { type: RecipientType.EMAIL, ref: admin.email },
          ],
          title: subject,
          body: html,
          context: {
            subject,
            body: html,
            type: parsed.type,
            tenant_name: tenantName,
            tenant_slug: tenantSlug,
          },
          idempotencyKey: `support.limit-notify:${requestId}:${admin.email}`,
        });
        notifiedCount += 1;
      } catch (err) {
        this.logger.error(
          `Failed to notify tenant admin ${admin.email}`,
          err instanceof Error ? err.stack : String(err),
        );
      }
    }

    if (notifiedCount === 0) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Failed to notify tenant admins. Please try again later.',
      );
    }

    return {
      ok: true,
      message: LIMIT_NOTIFY_FE_MESSAGE,
      notifiedCount,
    };
  }

  private resolveAdminPortalUrl(): string | null {
    const raw = process.env[ADMIN_PORTAL_URL_ENV]?.trim();
    if (!raw) {
      this.logger.warn(
        `${ADMIN_PORTAL_URL_ENV} is not set in app secrets; ticket link omitted from email.`,
      );
      return null;
    }
    return raw.replace(/\/$/, '');
  }

  private async loadTenantAdmins(): Promise<TenantAdmin[]> {
    const roles = await this.db.role.findMany({
      where: { code: ROLE_CODES.ADMIN, isActive: true },
      select: { id: true },
    });
    if (roles.length === 0) return [];

    const mappings = await this.db.userMapping.findMany({
      where: {
        roleId: { in: roles.map((r) => r.id) },
        isActive: true,
      },
      select: { userId: true },
      distinct: ['userId'],
    });
    const ids = mappings.map((m) => m.userId);
    if (ids.length === 0) return [];

    const profiles = await this.db.userProfile.findMany({
      where: { id: { in: ids }, isActive: true },
      select: { email: true, firstName: true, lastName: true },
    });

    const seen = new Set<string>();
    const admins: TenantAdmin[] = [];
    for (const p of profiles) {
      const email = p.email?.trim().toLowerCase() ?? '';
      if (!email.includes('@') || seen.has(email)) continue;
      seen.add(email);
      admins.push({
        email,
        firstName: p.firstName,
        lastName: p.lastName,
      });
    }
    return admins;
  }
}
