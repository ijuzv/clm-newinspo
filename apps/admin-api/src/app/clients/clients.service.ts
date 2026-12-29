import { Injectable, NotFoundException, Inject, forwardRef, Logger } from '@nestjs/common';
import {
  AdminNotificationService,
  AdminNotificationType,
} from '@clm/notification-admin';
import { RecipientType } from '@clm/notification-core';
import { AdminPrismaService } from '@clm/admin-database';
import { hashPassword } from 'better-auth/crypto';
import { ApiError, newId } from '../common/api-error.js';
import {
  GUEST_USER_PASSWORD,
  ROLE_CODES,
} from '../common/constants.js';
import { ActorPermissionsService } from '../common/actor-permissions.service.js';
import { adminWebUrl, tenantInviteFormUrl } from '../common/admin-web-url.js';
import { emailsForRole } from '../common/emails-for-role.js';
import { ProvisioningService } from '../provisioning/provisioning.service.js';
import { slugifyTenantName, type EntitlementWrite } from './tenant-entitlements.js';
import {
  clearTenantEntitlements,
  replaceTenantEntitlements,
} from './replace-tenant-entitlements.js';
import {
  buildProductDomain,
  getDomainSuffix,
  getEnvironmentStage,
  getDomainPatternDescription,
} from './domain-policy.js';
import { ClientDatabaseSyncService } from './client-database-sync.service.js';
import {
  buildEntitlementSyncDiff,
  type EntitlementCodeSets,
} from './entitlement-sync-diff.js';

const RESERVED_OPS_SLUGS = new Set(['tenants']);

const SYNCABLE_STATUSES = new Set(['provisioned', 'active']);

const EDITABLE_STATUSES = new Set([
  'draft',
  'invited',
  'clarification',
  'active',
]);
const GUEST_EDITABLE_STATUSES = new Set(['invited']);
const SUBMIT_FROM = new Set(['invited']);
const REVIEW_EXCLUDED = new Set(['draft', 'invited']);

function ok(message: string, extra?: Record<string, unknown>) {
  return { success: true as const, message, ...extra };
}

type EntitlementCodes = {
  featureCodes: string[];
  moduleCodes: string[];
  addonCodes: string[];
};

export type TenantTab = 'tenants' | 'registration-review';

export type TenantWrite = {
  name: string;
  email: string;
  domain?: string | null;
  regionId: string;
  userSeats: number;
  blobStorageGb: number;
  description?: string | null;
  businessUseCase?: string | null;
  expectedUserCount?: number | null;
  termsAcceptedAt?: string | null;
  /** Present on update only when guest must keep slug; create generates slug. */
  slug?: string;
};

export type TenantActionType =
  | 'invite'
  | 'submit'
  | 'approve'
  | 'reject'
  | 'activate';

export type TenantActionOpts = {
  reason?: string;
  isGuest: boolean;
  isAdmin: boolean;
  entitlements?: EntitlementWrite;
};

@Injectable()
export class ClientsService {
  private readonly logger = new Logger(ClientsService.name);

  constructor(
    private readonly db: AdminPrismaService,
    private readonly notifications: AdminNotificationService,
    private readonly actorPermissions: ActorPermissionsService,
    private readonly clientDbSync: ClientDatabaseSyncService,
    @Inject(forwardRef(() => ProvisioningService))
    private readonly provisioning: ProvisioningService,
  ) {}

  findAll() {
    return this.db.client.findMany({ orderBy: { slug: 'asc' } });
  }

  async findBySlug(slug: string) {
    const client = await this.db.client.findUnique({ where: { slug } });
    if (client) return client;

    // Check if tenant exists in clients.tenants
    const tenant = await this.db.tenant.findUnique({
      where: { slug },
      include: { region: true },
    });
    if (tenant) {
      return this.db.client.upsert({
        where: { slug: tenant.slug },
        create: {
          slug: tenant.slug,
          name: tenant.name,
          status: tenant.status,
          region: tenant.region?.code ?? 'ap-southeast-2',
        },
        update: {
          name: tenant.name,
          status: tenant.status,
          region: tenant.region?.code ?? 'ap-southeast-2',
        },
      });
    }

    return null;
  }

  async findBySlugOrThrow(slug: string) {
    const client = await this.findBySlug(slug);
    if (!client) throw new NotFoundException(`Client ${slug} not found`);
    return client;
  }

  async create(data: {
    slug: string;
    name: string;
    region?: string;
    status?: string;
  }) {
    if (RESERVED_OPS_SLUGS.has(data.slug)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        `Slug "${data.slug}" is reserved.`,
      );
    }
    const client = await this.db.client.create({ data });

    await this.notifications.emit({
      type: AdminNotificationType.CLIENT_ONBOARDED,
      recipients: [{ type: RecipientType.ROLE, ref: 'admin' }],
      context: {
        clientName: client.name,
        clientSlug: client.slug,
      },
      idempotencyKey: `client.onboarded:${client.id}`,
    });

    return client;
  }

  async update(
    slug: string,
    data: { name?: string; region?: string; status?: string },
  ) {
    await this.findBySlugOrThrow(slug);
    return this.db.client.update({ where: { slug }, data });
  }

  async remove(slug: string) {
    await this.findBySlugOrThrow(slug);
    return this.db.client.delete({ where: { slug } });
  }

  // --- Tenants (clients.tenants) ---

  async listTenants(
    tab: TenantTab = 'tenants',
    opts?: { guestEmail?: string },
  ) {
    const where =
      tab === 'registration-review'
        ? {
            isActive: true,
            status: { notIn: [...REVIEW_EXCLUDED] },
          }
        : { isActive: true };

    const rows = await this.db.tenant.findMany({
      where: {
        ...where,
        ...(opts?.guestEmail
          ? { email: { equals: opts.guestEmail, mode: 'insensitive' as const } }
          : {}),
      },
      include: {
        region: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.toTenantSummary(row));
  }

  async getTenant(id: string) {
    const row = await this.findTenantOrThrow(id);
    const entitlements = await this.resolveEntitlements(row.id);
    return { ...this.toTenantSummary(row), ...entitlements };
  }

  async getTenantRegistrationReview(id: string) {
    const row = await this.findTenantOrThrow(id);
    if (REVIEW_EXCLUDED.has(row.status)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Tenant admin is not in registration review.',
      );
    }
    const entitlements = await this.resolveEntitlements(id);
    const statusHistory = await this.db.tenantStatusHistory.findMany({
      where: { tenantId: id },
      orderBy: { actedAt: 'desc' },
      take: 50,
    });
    return {
      ...this.toTenantSummary(row),
      ...entitlements,
      description: row.description,
      businessUseCase: row.businessUseCase,
      expectedUserCount: row.expectedUserCount,
      rejectionReason: row.rejectionReason,
      termsAcceptedAt: row.termsAcceptedAt,
      invitedBy: row.invitedBy,
      invitedAt: row.invitedAt,
      actionBy: row.actionBy,
      actionAt: row.actionAt,
      statusHistory,
    };
  }

  async createTenant(data: TenantWrite, actorId: string) {
    this.assertWriteRequired(data);
    const region = await this.db.region.findUnique({
      where: { id: data.regionId },
    });
    if (!region || !region.isActive) {
      throw new ApiError('VALIDATION_ERROR', 'Invalid region.');
    }

    await this.assertTenantEmailAvailable(data.email);
    let domain: string | null = null;
    if (data.domain?.trim()) {
      domain = await this.assertTenantDomainAvailable(data.domain);
    }
    const slug = await this.allocateUniqueSlug(slugifyTenantName(data.name));

    await this.db.$transaction(async (tx) => {
      const [{ n }] = await tx.$queryRaw<[{ n: bigint }]>`
        SELECT nextval('clients."tenantDisplayIdSeq"') AS n
      `;
      const displayId = `TRUFYRE-${String(n).padStart(5, '0')}`;
      const publishedGuides = await tx.guideCollection.count({
        where: { isActive: true, status: 'published' },
      });

      const row = await tx.tenant.create({
        data: {
          displayId,
          name: data.name.trim(),
          email: data.email.trim().toLowerCase(),
          slug,
          domain,
          description: data.description?.trim() || null,
          businessUseCase: data.businessUseCase?.trim() || null,
          expectedUserCount: data.expectedUserCount ?? null,
          regionId: data.regionId,
          userSeats: data.userSeats,
          blobStorageGb: data.blobStorageGb,
          status: 'draft',
          guideSyncPending: publishedGuides > 0,
          termsAcceptedAt: data.termsAcceptedAt
            ? new Date(data.termsAcceptedAt)
            : null,
          createdBy: actorId,
          updatedBy: actorId,
        },
        include: { region: true },
      });

      await tx.tenantStatusHistory.create({
        data: {
          tenantId: row.id,
          fromStatus: null,
          toStatus: 'draft',
          actedBy: actorId,
        },
      });

      await tx.client.upsert({
        where: { slug: row.slug },
        create: {
          slug: row.slug,
          name: row.name,
          status: 'draft',
          region: region.code,
        },
        update: {
          name: row.name,
          status: 'draft',
          region: region.code,
        },
      });

      return row;
    });

    return ok('Tenant admin created successfully.');
  }

  async updateTenant(
    id: string,
    data: TenantWrite,
    actorId: string,
    opts?: { isGuest: boolean; isAdmin: boolean },
  ) {
    this.assertWriteRequired(data, { requireSlug: false });
    const existing = await this.findTenantOrThrow(id);
    const editable =
      opts?.isGuest && !opts.isAdmin
        ? GUEST_EDITABLE_STATUSES
        : EDITABLE_STATUSES;
    if (!editable.has(existing.status)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        opts?.isGuest && !opts.isAdmin
          ? 'Guest can only edit while status is invited.'
          : 'Tenant admin can only be edited in draft, invited, clarification, or active status.',
      );
    }

    let write = data;
    if (opts?.isGuest && !opts.isAdmin) {
      const profile = await this.db.userProfile.findUnique({
        where: { id: actorId },
      });
      if (
        !profile ||
        profile.email.trim().toLowerCase() !==
          existing.email.trim().toLowerCase()
      ) {
        throw new ApiError(
          'FORBIDDEN',
          'Guests may only edit their own invitation.',
        );
      }
      write = { ...data, email: existing.email, slug: existing.slug };
    }

    if (
      write.email.trim().toLowerCase() !== existing.email.trim().toLowerCase()
    ) {
      await this.assertTenantEmailAvailable(write.email, existing.id);
    }

    let validatedDomain = existing.domain;
    if (
      write.domain?.trim() &&
      write.domain.trim().toLowerCase() !==
        (existing.domain?.trim().toLowerCase() ?? '')
    ) {
      validatedDomain = await this.assertTenantDomainAvailable(
        write.domain,
        existing.id,
      );
    } else if (!write.domain?.trim()) {
      validatedDomain = null;
    }

    await this.db.$transaction(async (tx) => {
      await tx.tenant.update({
        where: { id },
        data: {
          name: write.name.trim(),
          email: write.email.trim().toLowerCase(),
          domain: validatedDomain,
          description: write.description?.trim() || null,
          businessUseCase: write.businessUseCase?.trim() || null,
          expectedUserCount: write.expectedUserCount ?? null,
          regionId: write.regionId,
          userSeats: write.userSeats,
          blobStorageGb: write.blobStorageGb,
          // Keep the first acceptance. A later save must not clear it.
          termsAcceptedAt:
            existing.termsAcceptedAt ??
            (write.termsAcceptedAt ? new Date() : null),
          updatedBy: actorId,
        },
      });

      await tx.client.upsert({
        where: { slug: existing.slug },
        create: {
          slug: existing.slug,
          name: write.name.trim(),
          status: existing.status,
          region: existing.region?.code ?? 'ap-southeast-2',
        },
        update: {
          name: write.name.trim(),
        },
      });
    });

    const sync = await this.pushToClient(id, { mode: 'tenant' });
    if (sync === 'failed') {
      return ok(
        'Tenant admin updated, but client master.tenants sync failed.',
        { sync },
      );
    }
    return ok('Tenant admin updated successfully.', { sync });
  }

  async syncTenantFeaturesToClientDb(tenantId: string) {
    const tenant = await this.findTenantOrThrow(tenantId);
    if (!SYNCABLE_STATUSES.has(tenant.status)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        `Feature sync is only allowed when status is provisioned or active (got ${tenant.status}).`,
      );
    }

    const codes = await this.loadEntitlementCodes(tenantId);
    const mode = tenant.status === 'active' ? 'entitlements' : 'full';

    this.logger.log(
      `[syncTenantFeaturesToClientDb] tenant=${tenant.slug} mode=${mode} features=${codes.featureCodes.length} modules=${codes.moduleCodes.length} addons=${codes.addonCodes.length}`,
    );

    // Find infrastructure record for the tenant to retrieve databaseSecretArn
    const clientRecord = await this.db.client.findUnique({
      where: { slug: tenant.slug },
      include: {
        infrastructures: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    const infra = clientRecord?.infrastructures?.[0];

    const result = await this.clientDbSync.syncFeaturesDirectly({
      tenantSlug: tenant.slug,
      secretArn: infra?.databaseSecretArn,
      awsRegion: infra?.awsRegion || tenant.region.code,
      dbClusterIdentifier: infra?.dbClusterIdentifier,
      mode,
      tenant: {
        displayId: tenant.displayId,
        name: tenant.name,
        email: tenant.email,
        slug: tenant.slug,
        domain: tenant.domain,
        logoId: tenant.logoId,
        regionCode: tenant.region.code,
        userSeats: tenant.userSeats,
        blobStorageGb: tenant.blobStorageGb,
        status: tenant.status,
        isActive: tenant.isActive,
        description: tenant.description ?? null,
        businessUseCase: tenant.businessUseCase ?? null,
        expectedUserCount: tenant.expectedUserCount ?? null,
        termsAcceptedAt: tenant.termsAcceptedAt,
        rejectionReason: tenant.rejectionReason,
      },
      featureCodes: codes.featureCodes,
      moduleCodes: codes.moduleCodes,
      addonCodes: codes.addonCodes,
    });

    await this.db.tenant.update({
      where: { id: tenantId },
      data: {
        entitlementsPendingSync: false,
        lastSyncedEntitlements: codes,
      },
    });

    this.logger.log(
      `[syncTenantFeaturesToClientDb] done for ${tenant.slug}: ${result.message}`,
    );

    return ok(result.message, {
      sync: 'ok',
      result,
      entitlementsPendingSync: false,
      diff: buildEntitlementSyncDiff(
        codes,
        this.parseLastSynced(tenant.lastSyncedEntitlements),
      ),
    });
  }

  /**
   * Admin-only entitlements write. Accepts catalog codes (preferred) or ids.
   * Does not push to the client DB — sets entitlementsPendingSync instead.
   */
  async saveTenantEntitlements(
    id: string,
    input:
      | EntitlementWrite
      | { featureCodes: string[]; moduleCodes: string[] },
    actorId: string,
  ) {
    await this.findTenantOrThrow(id);
    const entitlements =
      'featureCodes' in input
        ? await this.resolveEntitlementsFromCodes(
            input.featureCodes,
            input.moduleCodes,
          )
        : input;

    await this.db.$transaction(async (tx) => {
      await replaceTenantEntitlements(tx, id, entitlements, actorId);
      await tx.tenant.update({
        where: { id },
        data: {
          entitlementsPendingSync: true,
          updatedBy: actorId,
        },
      });
    });

    const codes = await this.loadEntitlementCodes(id);
    return ok('Tenant entitlements saved. Sync to client portal when ready.', {
      entitlementsPendingSync: true,
      codes,
    });
  }

  /** Best-effort push to client-api when CLIENT_API_INTERNAL_URL is set. */
  private async pushToClient(
    tenantId: string,
    opts:
      | { mode: 'tenant' }
      | { mode: 'full' }
      | {
          mode: 'delta';
          before: EntitlementCodes;
          after: EntitlementCodes;
        },
  ): Promise<'ok' | 'skipped' | 'failed' | 'noop'> {
    const base = process.env.CLIENT_API_INTERNAL_URL?.replace(/\/$/, '');
    const row = await this.findTenantOrThrow(tenantId);
    const tenantInput = {
      displayId: row.displayId,
      name: row.name,
      email: row.email,
      slug: row.slug,
      domain: row.domain,
      logoId: row.logoId,
      regionCode: row.region.code,
      userSeats: row.userSeats,
      blobStorageGb: row.blobStorageGb,
      status: row.status,
      isActive: row.isActive,
      description: row.description ?? null,
      businessUseCase: row.businessUseCase ?? null,
      expectedUserCount: row.expectedUserCount ?? null,
      termsAcceptedAt: row.termsAcceptedAt,
      rejectionReason: row.rejectionReason,
    };

    const {
      buildFullEntitlementSyncPayload,
      buildDeltaEntitlementSyncPayload,
      buildTenantOnlySyncPayload,
      diffCodeToggles,
    } = await import('./build-client-entitlement-sync.js');

    let payload;
    if (opts.mode === 'tenant') {
      payload = buildTenantOnlySyncPayload({ tenant: tenantInput });
    } else if (opts.mode === 'full') {
      const codes = await this.loadEntitlementCodes(tenantId);
      payload = buildFullEntitlementSyncPayload({
        tenant: tenantInput,
        features: codes.featureCodes.map((code) => ({ code })),
        modules: [
          ...codes.moduleCodes.map((code) => ({ code, isAddon: false })),
          ...codes.addonCodes.map((code) => ({ code, isAddon: true })),
        ],
      });
    } else {
      payload = buildDeltaEntitlementSyncPayload({
        tenant: tenantInput,
        features: diffCodeToggles(
          opts.before.featureCodes,
          opts.after.featureCodes,
        ),
        modules: diffCodeToggles(
          opts.before.moduleCodes,
          opts.after.moduleCodes,
        ),
        addons: diffCodeToggles(opts.before.addonCodes, opts.after.addonCodes),
      });
      if (!payload) return 'noop';
    }

    console.log('[entitlements-sync] payload', JSON.stringify(payload, null, 2));
    if (!base) return 'skipped';

    try {
      const res = await fetch(`${base}/internal/entitlements/sync`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        console.error(
          `[entitlements-sync] ${res.status} ${await res.text()}`,
        );
        return 'failed';
      }
      return 'ok';
    } catch (err) {
      console.error('[entitlements-sync] push failed', err);
      return 'failed';
    }
  }

  private async loadEntitlementCodes(
    tenantId: string,
  ): Promise<EntitlementCodes> {
    const [feats, mods] = await Promise.all([
      this.db.tenantFeatures.findMany({
        where: { tenantId, isEnabled: true },
        include: { feature: true },
      }),
      this.db.tenantModules.findMany({
        where: { tenantId, isEnabled: true },
        include: { module: true },
      }),
    ]);
    // Client still syncs remaining add_on_* catalog rows as components
    // (e.g. add_on_ai_summary). Ask AI is module ask_ai (not an addon).
    const isClientAddon = (code: string, isAddon: boolean) =>
      isAddon || code.startsWith('add_on_');
    return {
      featureCodes: feats.map((f) => f.feature.featureCode),
      moduleCodes: mods
        .filter((m) => !isClientAddon(m.module.code, m.module.isAddon))
        .map((m) => m.module.code),
      addonCodes: mods
        .filter((m) => isClientAddon(m.module.code, m.module.isAddon))
        .map((m) => m.module.code),
    };
  }

  async runTenantAction(
    id: string,
    type: TenantActionType,
    actorId: string,
    opts: TenantActionOpts,
  ) {
    const row = await this.findTenantOrThrow(id);
    const fromStatus = row.status;

    if (type === 'submit') {
      if (opts.isAdmin || !opts.isGuest) {
        throw new ApiError(
          'FORBIDDEN',
          'Submit is only available to guest users.',
        );
      }
      if (!SUBMIT_FROM.has(row.status)) {
        throw new ApiError(
          'VALIDATION_ERROR',
          `Cannot submit from status ${row.status}.`,
        );
      }
      if (!row.termsAcceptedAt) {
        throw new ApiError(
          'VALIDATION_ERROR',
          'Accept the terms and conditions before submitting for review.',
        );
      }
      const profile = await this.db.userProfile.findUnique({
        where: { id: actorId },
      });
      if (
        !profile ||
        profile.email.trim().toLowerCase() !== row.email.trim().toLowerCase()
      ) {
        throw new ApiError(
          'FORBIDDEN',
          'Guests may only submit their own invitation.',
        );
      }
      await this.transitionStatus(id, fromStatus, 'pending_review', actorId);
      const detail = await this.findTenantMailContext(id);
      const admins = await emailsForRole(this.db, ROLE_CODES.SUPER_ADMIN);
      await this.emitTenantMail(
        AdminNotificationType.TENANT_PENDING_REVIEW,
        admins,
        {
          ...detail,
          actionUrl: adminWebUrl(`/organizations/registrations/${id}`),
          actionLabel: 'Review Registration',
        },
        `tenant.pending_review:${id}:${Date.now()}`,
        ROLE_CODES.SUPER_ADMIN,
      );
      return ok('Tenant admin submitted successfully.');
    }

    if (type === 'invite') {
      if (opts.isGuest && !opts.isAdmin) {
        throw new ApiError(
          'FORBIDDEN',
          'Invite is only available to admin users.',
        );
      }
      if (row.status !== 'draft' && row.status !== 'invited') {
        throw new ApiError(
          'VALIDATION_ERROR',
          `Cannot invite from status ${row.status}.`,
        );
      }

      // Guest auth is created on first invite only; re-invite resends mail.
      if (row.status === 'draft') {
        await this.ensureGuestUserForInvite(row.email, row.name, actorId);
      }

      await this.db.$transaction(async (tx) => {
        await tx.tenant.update({
          where: { id },
          data: {
            status: 'invited',
            invitedBy: actorId,
            invitedAt: new Date(),
            updatedBy: actorId,
          },
        });
        await tx.tenantStatusHistory.create({
          data: {
            tenantId: id,
            fromStatus,
            toStatus: 'invited',
            actedBy: actorId,
          },
        });
      });
      const detail = await this.findTenantMailContext(id);
      await this.emitTenantMail(
        AdminNotificationType.TENANT_INVITE,
        [row.email],
        {
          ...detail,
          password: GUEST_USER_PASSWORD,
          actionUrl: tenantInviteFormUrl(row.slug),
          action_link: tenantInviteFormUrl(row.slug),
          actionLabel: 'Complete Registration',
        },
        `tenant.invite:${id}:${Date.now()}`,
      );
      return ok('Tenant admin invited successfully.');
    }

    if (type === 'activate') {
      if (row.status !== 'provisioned') {
        throw new ApiError(
          'VALIDATION_ERROR',
          'Activate only allowed when status is provisioned.',
        );
      }
      if (row.entitlementsPendingSync) {
        throw new ApiError(
          'VALIDATION_ERROR',
          'Sync entitlements to the client database before activating this tenant.',
        );
      }

      // Push approved entitlements to client DB as part of activation.
      await this.syncTenantFeaturesToClientDb(id);

      await this.db.$transaction(async (tx) => {
        await tx.tenant.update({
          where: { id },
          data: {
            status: 'active',
            entitlementsPendingSync: false,
            actionBy: actorId,
            actionAt: new Date(),
            updatedBy: actorId,
          },
        });
        await tx.tenantStatusHistory.create({
          data: {
            tenantId: id,
            fromStatus,
            toStatus: 'active',
            actedBy: actorId,
          },
        });

        await tx.client.upsert({
          where: { slug: row.slug },
          create: {
            slug: row.slug,
            name: row.name,
            status: 'active',
            region: row.region?.code ?? 'ap-southeast-2',
          },
          update: {
            status: 'active',
          },
        });
      });
      const detail = await this.findTenantMailContext(id);
      await this.emitTenantMail(
        AdminNotificationType.TENANT_ACTIVE,
        [row.email],
        {
          ...detail,
          actionUrl: adminWebUrl('/sign-in'),
          actionLabel: 'Sign in',
        },
        `tenant.active:${id}`,
      );
      await this.pushToClient(id, { mode: 'full' });
      return ok('Tenant admin activated successfully.');
    }

    if (type === 'approve' || type === 'reject') {
      if (row.status !== 'pending_review') {
        throw new ApiError(
          'VALIDATION_ERROR',
          'Approve/reject only allowed when status is pending_review.',
        );
      }
      if (type === 'reject') {
        const reason = opts.reason?.trim();
        if (!reason) {
          throw new ApiError(
            'VALIDATION_ERROR',
            'Rejection reason is required.',
          );
        }
        await this.db.$transaction(async (tx) => {
          await clearTenantEntitlements(tx, id);
          await tx.tenant.update({
            where: { id },
            data: {
              status: 'rejected',
              rejectionReason: reason,
              actionBy: actorId,
              actionAt: new Date(),
              updatedBy: actorId,
            },
          });
          await tx.tenantStatusHistory.create({
            data: {
              tenantId: id,
              fromStatus,
              toStatus: 'rejected',
              actedBy: actorId,
              reason,
            },
          });
          await this.deactivateTenantUser(tx, row.email, actorId);
        });
        const detail = await this.findTenantMailContext(id);
        await this.emitTenantMail(
          AdminNotificationType.TENANT_REJECTED,
          [row.email],
          { ...detail, reason },
          `tenant.rejected:${id}`,
        );
        return ok('Tenant admin rejected successfully.');
      }

      if (!opts.entitlements) {
        throw new ApiError(
          'VALIDATION_ERROR',
          'Feature and module selection is required to approve.',
        );
      }

      await this.db.$transaction(async (tx) => {
        await replaceTenantEntitlements(tx, id, opts.entitlements!, actorId);
        await tx.tenant.update({
          where: { id },
          data: {
            status: 'approved',
            rejectionReason: null,
            entitlementsPendingSync: true,
            actionBy: actorId,
            actionAt: new Date(),
            updatedBy: actorId,
          },
        });
        await tx.tenantStatusHistory.create({
          data: {
            tenantId: id,
            fromStatus,
            toStatus: 'approved',
            actedBy: actorId,
          },
        });
        await this.provisioning.createForTenant(tx, id, actorId);
      });
      const detail = await this.findTenantMailContext(id);
      const devops = await emailsForRole(this.db, ROLE_CODES.DEVOPS);
      await this.emitTenantMail(
        AdminNotificationType.TENANT_APPROVED,
        devops,
        {
          ...detail,
          actionUrl: adminWebUrl('/organizations/provisioning'),
          actionLabel: 'Open Provisioning',
        },
        `tenant.approved:${id}`,
        ROLE_CODES.DEVOPS,
      );
      return ok('Tenant admin approved successfully.');
    }

    throw new ApiError('VALIDATION_ERROR', `Unknown action type: ${type}`);
  }

  private async assertTenantEmailAvailable(
    emailRaw: string,
    excludeTenantId?: string,
  ) {
    const email = emailRaw.trim().toLowerCase();
    const existingTenant = await this.db.tenant.findFirst({
      where: {
        email: { equals: email, mode: 'insensitive' },
        ...(excludeTenantId ? { id: { not: excludeTenantId } } : {}),
      },
      select: { id: true },
    });
    if (existingTenant) {
      throw new ApiError(
        'EMAIL_ALREADY_EXISTS',
        'A tenant with this email already exists.',
      );
    }

    // Fail at create/update so Invite does not fail later on auth conflict.
    const existingAuth = await this.db.authUser.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existingAuth) {
      throw new ApiError(
        'EMAIL_ALREADY_EXISTS',
        'A user with this email already exists.',
      );
    }
  }

  getDomainConfig() {
    const stage = getEnvironmentStage();
    const suffix = getDomainSuffix(stage);
    return {
      stage,
      suffix,
      pattern: getDomainPatternDescription(stage),
      placeholder: 'company-name',
      example: `acme${suffix}`,
    };
  }

  async checkDomainAvailable(
    prefixOrDomain?: string | null,
    excludeTenantId?: string,
  ): Promise<{
    available: boolean;
    reason?: string;
    prefix?: string;
    domain?: string;
    suffix?: string;
  }> {
    const stage = getEnvironmentStage();
    const suffix = getDomainSuffix(stage);
    const parsed = buildProductDomain(prefixOrDomain, stage);

    if (!parsed.valid) {
      return {
        available: false,
        reason: parsed.error,
        prefix: parsed.prefix,
        suffix,
      };
    }

    const conflict = await this.db.tenant.findFirst({
      where: {
        domain: { equals: parsed.domain, mode: 'insensitive' },
        ...(excludeTenantId ? { id: { not: excludeTenantId } } : {}),
      },
      select: { id: true, name: true },
    });

    if (conflict) {
      return {
        available: false,
        reason: 'This domain is already registered by another organization.',
        prefix: parsed.prefix,
        domain: parsed.domain,
        suffix,
      };
    }

    return {
      available: true,
      prefix: parsed.prefix,
      domain: parsed.domain,
      suffix,
    };
  }

  private async assertTenantDomainAvailable(
    domainRaw?: string | null,
    excludeTenantId?: string,
  ): Promise<string> {
    const res = await this.checkDomainAvailable(domainRaw, excludeTenantId);
    if (!res.available || !res.domain) {
      throw new ApiError(
        'DOMAIN_ALREADY_EXISTS',
        res.reason ?? 'Domain is unavailable.',
      );
    }
    return res.domain;
  }

  /** Guest invited for this tenant can no longer sign in. */
  private async deactivateTenantUser(
    tx: {
      userProfile: AdminPrismaService['userProfile'];
      userMapping: AdminPrismaService['userMapping'];
      authUser: AdminPrismaService['authUser'];
      authSession: AdminPrismaService['authSession'];
    },
    emailRaw: string,
    actorId: string,
  ) {
    const email = emailRaw.trim().toLowerCase();
    const profile = await tx.userProfile.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    });
    if (profile) {
      await tx.userProfile.update({
        where: { id: profile.id },
        data: { isActive: false, updatedBy: actorId },
      });
      await tx.userMapping.updateMany({
        where: { userId: profile.id },
        data: { isActive: false, updatedBy: actorId },
      });
    }

    const authUser = await tx.authUser.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    });
    if (authUser) {
      await tx.authSession.deleteMany({ where: { userId: authUser.id } });
    }
  }

  private async ensureGuestUserForInvite(
    emailRaw: string,
    name: string,
    actorId: string,
  ) {
    const email = emailRaw.trim().toLowerCase();
    const existingAuth = await this.db.authUser.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    if (existingAuth) {
      throw new ApiError(
        'EMAIL_ALREADY_EXISTS',
        'A user with this email already exists.',
      );
    }

    const guestRole = await this.db.role.findFirst({
      where: { code: ROLE_CODES.GUEST, isActive: true },
    });
    if (!guestRole) {
      throw new ApiError('VALIDATION_ERROR', 'Guest role is not configured.');
    }

    const parts = name.trim().split(/\s+/);
    const firstName = parts[0] || 'Guest';
    const lastName = parts.slice(1).join(' ') || 'User';
    const passwordHash = await hashPassword(GUEST_USER_PASSWORD);
    const authId = newId('usr');

    await this.db.$transaction(async (tx) => {
      const profile = await tx.userProfile.create({
        data: {
          firstName,
          lastName,
          email,
          createdBy: actorId,
          updatedBy: actorId,
        },
      });

      await tx.authUser.create({
        data: {
          id: authId,
          name: `${firstName} ${lastName}`.trim(),
          email,
          emailVerified: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });

      await tx.authAccount.create({
        data: {
          id: newId('acct'),
          accountId: email,
          providerId: 'credential',
          userId: authId,
          password: passwordHash,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });

      await tx.userMapping.create({
        data: {
          userId: profile.id,
          roleId: guestRole.id,
          createdBy: actorId,
          updatedBy: actorId,
        },
      });
    });
  }

  private async emitTenantMail(
    type: AdminNotificationType,
    emails: string[],
    context: Record<string, unknown>,
    idempotencyKey: string,
    roleCode?: string,
  ) {
    const recipients = [...new Set(emails.map((e) => e.trim().toLowerCase()))]
      .filter(Boolean)
      .map((email) => ({ type: RecipientType.EMAIL, ref: email }));
    if (recipients.length === 0) {
      this.logger.error(
        roleCode
          ? `No active ${roleCode} users for ${type}; mail not queued`
          : `No recipients for ${type}; mail not queued`,
      );
      return;
    }

    await this.notifications.emit({
      type,
      recipients,
      context,
      idempotencyKey,
    });
  }

  private async findTenantMailContext(id: string) {
    const row = await this.db.tenant.findUnique({
      where: { id },
      include: {
        region: { select: { name: true } },
      },
    });
    if (!row) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Tenant admin not found.');
    }
    return {
      name: row.name,
      displayId: row.displayId,
      slug: row.slug,
      email: row.email,
      region: row.region.name,
    };
  }

  async actorRoleFlags(profileId: string): Promise<{
    isGuest: boolean;
    isAdmin: boolean;
  }> {
    const { isAdmin, isGuest } =
      await this.actorPermissions.resolveForProfile(profileId);
    return { isAdmin, isGuest };
  }

  async getActorPermissionCodes(profileId: string): Promise<string[]> {
    const { permissions } =
      await this.actorPermissions.resolveForProfile(profileId);
    return permissions;
  }

  private async transitionStatus(
    id: string,
    fromStatus: string,
    toStatus: string,
    actorId: string,
    reason?: string,
  ) {
    await this.db.$transaction(async (tx) => {
      await tx.tenant.update({
        where: { id },
        data: {
          status: toStatus,
          updatedBy: actorId,
        },
      });
      await tx.tenantStatusHistory.create({
        data: {
          tenantId: id,
          fromStatus,
          toStatus,
          actedBy: actorId,
          reason: reason ?? null,
        },
      });
    });
  }

  private assertWriteRequired(
    data: TenantWrite,
    opts?: { requireSlug?: boolean },
  ) {
    if (!data.name?.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'name is required.');
    }
    if (!data.email?.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'email is required.');
    }
    if (opts?.requireSlug && !data.slug?.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'slug is required.');
    }
    if (!data.regionId) {
      throw new ApiError('VALIDATION_ERROR', 'regionId is required.');
    }
    if (data.userSeats == null || data.blobStorageGb == null) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'userSeats and blobStorageGb are required.',
      );
    }
  }

  private async allocateUniqueSlug(base: string): Promise<string> {
    let candidate = base;
    let n = 2;
    for (;;) {
      const clash = await this.db.tenant.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      if (!clash && !RESERVED_OPS_SLUGS.has(candidate)) return candidate;
      candidate = `${base}-${n}`;
      n += 1;
    }
  }

  private async findTenantOrThrow(id: string) {
    const row = await this.db.tenant.findUnique({
      where: { id },
      include: { region: true },
    });
    if (!row) {
      throw new ApiError('ENTITY_NOT_FOUND', `Tenant admin ${id} not found.`);
    }
    return row;
  }

  private parseLastSynced(value: unknown): EntitlementCodeSets | null {
    if (!value || typeof value !== 'object') return null;
    const v = value as Record<string, unknown>;
    const featureCodes = Array.isArray(v.featureCodes)
      ? v.featureCodes.filter((c): c is string => typeof c === 'string')
      : [];
    const moduleCodes = Array.isArray(v.moduleCodes)
      ? v.moduleCodes.filter((c): c is string => typeof c === 'string')
      : [];
    const addonCodes = Array.isArray(v.addonCodes)
      ? v.addonCodes.filter((c): c is string => typeof c === 'string')
      : [];
    return { featureCodes, moduleCodes, addonCodes };
  }

  /** Resolve catalog codes → entitlement ids for replaceTenantEntitlements. */
  private async resolveEntitlementsFromCodes(
    featureCodes: string[],
    moduleCodes: string[],
  ): Promise<EntitlementWrite> {
    const uniqueFeatures = [...new Set(featureCodes.map((c) => c.trim()).filter(Boolean))];
    const uniqueModules = [...new Set(moduleCodes.map((c) => c.trim()).filter(Boolean))];

    const features = await this.db.catalogFeature.findMany({
      where: { featureCode: { in: uniqueFeatures }, isActive: true },
      select: { id: true, featureCode: true },
    });
    if (features.length !== uniqueFeatures.length) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'One or more featureCodes are invalid.',
      );
    }

    const modules = await this.db.catalogModule.findMany({
      where: { code: { in: uniqueModules }, isActive: true },
      select: { id: true, code: true },
    });
    if (modules.length !== uniqueModules.length) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'One or more moduleCodes are invalid.',
      );
    }

    return {
      featureIds: features.map((f) => f.id),
      moduleIds: modules.map((m) => m.id),
    };
  }

  private async resolveEntitlements(tenantId: string) {
    const [features, modules] = await Promise.all([
      this.db.tenantFeatures.findMany({
        where: { tenantId, isEnabled: true },
        include: { feature: true },
      }),
      this.db.tenantModules.findMany({
        where: { tenantId, isEnabled: true },
        include: { module: true },
      }),
    ]);
    return {
      features: features.map((c) => ({
        id: c.feature.id,
        code: c.feature.featureCode,
        name: c.feature.featureName,
        description: c.feature.description,
      })),
      modules: modules.map((c) => ({
        id: c.module.id,
        code: c.module.code,
        name: c.module.name,
        description: c.module.description,
        isAddon: c.module.isAddon,
        featureId: c.module.featureId,
        parentModuleId: c.module.parentModuleId,
      })),
    };
  }

  private toTenantSummary(
    row: Awaited<ReturnType<ClientsService['findTenantOrThrow']>>,
  ) {
    return {
      id: row.id,
      displayId: row.displayId,
      name: row.name,
      email: row.email,
      slug: row.slug,
      domain: row.domain,
      logoId: row.logoId,
      description: row.description,
      businessUseCase: row.businessUseCase,
      expectedUserCount: row.expectedUserCount,
      regionId: row.regionId,
      regionCode: row.region.code,
      regionName: row.region.name,
      userSeats: row.userSeats,
      blobStorageGb: row.blobStorageGb,
      status: row.status,
      isActive: row.isActive,
      entitlementsPendingSync: row.entitlementsPendingSync ?? false,
      lastSyncedEntitlements: this.parseLastSynced(row.lastSyncedEntitlements),
      termsAcceptedAt: row.termsAcceptedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
