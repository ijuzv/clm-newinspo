import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { TenantNotificationService } from '@clm/notification-tenant';
import { ROLE_CODES } from '../common/constants.js';
import { emitWelcomeNotification } from '../welcome-notifications/emit-welcome-notification.js';
import { VENDOR_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import {
  buildNdaNotificationContext,
  buildNdaRejectedNotificationContext,
} from './build-nda-notification-context.js';
import { organisationNdaNotifyCode } from './nda-notification-decision.js';

type MailPerson = { email: string; name: string };

@Injectable()
export class NdaNotificationService {
  private readonly logger = new Logger(NdaNotificationService.name);

  constructor(
    private readonly db: PrismaService,
    private readonly tenantNotifications: TenantNotificationService,
  ) {}

  /** After a tenant admin NDA save. Skips when there are no active vendors. */
  async notifyOrganisationNdaUploaded(input: {
    hadPriorNda: boolean;
    ndaId: string;
    fileName: string | null;
    uploadedAt: Date;
  }): Promise<void> {
    try {
      const vendors = await this.loadActiveVendors();
      const templateCode = organisationNdaNotifyCode({
        hadPriorNda: input.hadPriorNda,
        activeVendorCount: vendors.length,
      });
      if (!templateCode) return;

      for (const vendor of vendors) {
        await emitWelcomeNotification(
          { db: this.db, tenantNotifications: this.tenantNotifications },
          {
            templateCode,
            recipientEmails: [vendor.email],
            context: buildNdaNotificationContext({
              recipientName: vendor.name,
              fileName: input.fileName,
              uploadedAt: input.uploadedAt,
              actionPath: `/vendor-management/${vendor.organisationId}`,
            }),
            idempotencyKey: `organisation-nda:${input.ndaId}:${vendor.email}`,
          },
        );
      }
    } catch (err) {
      this.logger.error(
        `Organisation NDA email failed ndaId=${input.ndaId}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  /** After a vendor's first signed NDA. Notifies each tenant admin. */
  async notifyVendorNdaUploaded(input: {
    organisationId: string;
    vendorName: string;
    fileAttachmentId: string;
    fileName: string | null;
    uploadedAt: Date;
  }): Promise<void> {
    try {
      const admins = await this.loadTenantAdmins();
      for (const admin of admins) {
        await emitWelcomeNotification(
          { db: this.db, tenantNotifications: this.tenantNotifications },
          {
            templateCode: VENDOR_NOTIFICATION_TEMPLATE_CODE.VENDOR_NDA_UPLOADED,
            recipientEmails: [admin.email],
            context: buildNdaNotificationContext({
              recipientName: admin.name,
              vendorName: input.vendorName,
              fileName: input.fileName,
              uploadedAt: input.uploadedAt,
              actionPath: `/vendor-management/${input.organisationId}`,
            }),
            idempotencyKey: `vendor-nda:${input.fileAttachmentId}:${admin.email}`,
          },
        );
      }
    } catch (err) {
      this.logger.error(
        `Vendor NDA email failed organisationId=${input.organisationId}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  /** After an admin rejects a vendor's signed NDA. One mail to that vendor. */
  async notifyVendorNdaRejected(input: {
    organisationId: string;
    reason: string;
  }): Promise<void> {
    try {
      const vendor = await this.loadVendorRecipient(input.organisationId);
      if (!vendor) return;
      const reason = input.reason.trim();
      if (!reason) return;

      await emitWelcomeNotification(
        { db: this.db, tenantNotifications: this.tenantNotifications },
        {
          templateCode: VENDOR_NOTIFICATION_TEMPLATE_CODE.VENDOR_NDA_REJECTED,
          recipientEmails: [vendor.email],
          context: buildNdaRejectedNotificationContext({
            recipientName: vendor.organisationName,
            reason,
            actionPath: `/vendor-management/${vendor.organisationId}`,
          }),
          idempotencyKey: `vendor-nda-rejected:${vendor.organisationId}:${vendor.updatedAt.toISOString()}`,
        },
      );
    } catch (err) {
      this.logger.error(
        `Vendor NDA rejection email failed organisationId=${input.organisationId}`,
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  private async loadVendorRecipient(organisationId: string): Promise<
    | (MailPerson & {
        organisationId: string;
        organisationName: string;
        updatedAt: Date;
      })
    | null
  > {
    const row = await this.db.organisations.findFirst({
      where: { id: organisationId, isActive: true },
      select: {
        id: true,
        organisationName: true,
        email: true,
        updatedAt: true,
        userProfiles_organisations_linkedUserProfileIdTouserProfiles: {
          select: { email: true, isActive: true },
        },
      },
    });
    if (!row) return null;
    const profile =
      row.userProfiles_organisations_linkedUserProfileIdTouserProfiles;
    const email = mailAddress(
      profile?.isActive ? profile.email : null,
      row.email,
    );
    if (!email) return null;
    return {
      organisationId: row.id,
      organisationName: row.organisationName,
      updatedAt: row.updatedAt,
      email,
      name: row.organisationName,
    };
  }

  private async loadActiveVendors(): Promise<
    Array<MailPerson & { organisationId: string }>
  > {
    const rows = await this.db.organisations.findMany({
      where: { isActive: true },
      select: {
        id: true,
        email: true,
        contactPersonName: true,
        userProfiles_organisations_linkedUserProfileIdTouserProfiles: {
          select: {
            email: true,
            firstName: true,
            lastName: true,
            isActive: true,
          },
        },
      },
    });

    const seen = new Set<string>();
    const vendors: Array<MailPerson & { organisationId: string }> = [];
    for (const row of rows) {
      const profile =
        row.userProfiles_organisations_linkedUserProfileIdTouserProfiles;
      const email = mailAddress(
        profile?.isActive ? profile.email : null,
        row.email,
      );
      if (!email || seen.has(email)) continue;
      seen.add(email);
      vendors.push({
        organisationId: row.id,
        email,
        name: personName(
          profile?.isActive ? profile : null,
          row.contactPersonName,
          'Vendor',
        ),
      });
    }
    return vendors;
  }

  private async loadTenantAdmins(): Promise<MailPerson[]> {
    const roles = await this.db.role.findMany({
      where: { code: ROLE_CODES.ADMIN, isActive: true },
      select: { id: true },
    });
    if (roles.length === 0) return [];

    const mappings = await this.db.userMapping.findMany({
      where: { roleId: { in: roles.map((role) => role.id) }, isActive: true },
      select: { userId: true },
      distinct: ['userId'],
    });
    const ids = mappings.map((mapping) => mapping.userId);
    if (ids.length === 0) return [];

    const profiles = await this.db.userProfile.findMany({
      where: { id: { in: ids }, isActive: true },
      select: { email: true, firstName: true, lastName: true },
    });

    const seen = new Set<string>();
    const admins: MailPerson[] = [];
    for (const profile of profiles) {
      const email = mailAddress(profile.email, null);
      if (!email || seen.has(email)) continue;
      seen.add(email);
      admins.push({
        email,
        name: personName(profile, null, 'Admin'),
      });
    }
    return admins;
  }
}

function mailAddress(
  primary: string | null | undefined,
  fallback: string | null | undefined,
): string | null {
  const email = (primary ?? fallback)?.trim().toLowerCase() ?? '';
  return email.includes('@') ? email : null;
}

function personName(
  profile: { firstName: string | null; lastName: string | null } | null,
  contactPersonName: string | null,
  fallback: string,
): string {
  const fromProfile = [profile?.firstName, profile?.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ');
  return fromProfile || contactPersonName?.trim() || fallback;
}
