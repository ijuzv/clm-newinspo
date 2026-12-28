import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AllowAnonymous, Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AdminPrismaService } from '@clm/admin-database';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { ApiError } from '../common/api-error.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import {
  ClientsService,
  type TenantActionType,
  type TenantTab,
  type TenantWrite,
} from './clients.service.js';

@Controller('clients')
export class ClientsController {
  constructor(
    private readonly clients: ClientsService,
    private readonly db: AdminPrismaService,
  ) {}

  // --- Tenants (static paths before :slug) ---

  /**
   * List tenants for Tenants tab or Registration review tab.
   * Query: `tab=tenants` (default) | `tab=registration-review`.
   * Response: TenantSummary[] (id, displayId, name, email, slug, plan/region,
   * seats, storage, status, timestamps — no features).
   */
  @Get('tenants')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [
      PERMISSIONS.VIEW_TENANTS,
      PERMISSIONS.VIEW_REGISTRATIONS,
      PERMISSIONS.VIEW_ONBOARDING,
      PERMISSIONS.VIEW_SUPPORT,
    ],
    'any',
  )
  async listTenants(
    @Query('tab') tab: string | undefined,
    @Session() session: UserSession,
  ) {
    const resolved: TenantTab =
      tab === 'registration-review' ? 'registration-review' : 'tenants';
    const actorId = await resolveActorProfileId(this.db, session);
    const flags = await this.clients.actorRoleFlags(actorId);
    if (!flags.isAdmin) {
      const perms = await this.clients.getActorPermissionCodes(actorId);
      if (resolved === 'registration-review') {
        if (!perms.includes(PERMISSIONS.VIEW_REGISTRATIONS)) {
          throw new ApiError(
            'FORBIDDEN',
            'You do not have permission to view registrations.',
          );
        }
      } else if (
        !perms.includes(PERMISSIONS.VIEW_TENANTS) &&
        !perms.includes(PERMISSIONS.VIEW_ONBOARDING) &&
        !perms.includes(PERMISSIONS.VIEW_SUPPORT)
      ) {
        throw new ApiError(
          'FORBIDDEN',
          'You do not have permission to view tenants.',
        );
      }
    }
    return this.clients.listTenants(resolved, {
      guestEmail:
        flags.isGuest && !flags.isAdmin
          ? (
              await this.db.userProfile.findUnique({
                where: { id: actorId },
                select: { email: true },
              })
            )?.email
          : undefined,
    });
  }

  /**
   * Get domain policy config for the current environment.
   * Publicly accessible so onboarding clients and admin UI know the strict domain suffix.
   */
  @AllowAnonymous()
  @Get('tenants/domain-config')
  getDomainConfig() {
    return this.clients.getDomainConfig();
  }

  /**
   * Check domain prefix / full domain availability for onboarding / tenant creation.
   * Query: prefix, domain, optional excludeTenantId.
   * Publicly accessible so onboarding clients can verify domain uniqueness.
   * Response: `{ available: boolean, reason?: string, prefix?: string, domain?: string, suffix?: string }`.
   */
  @AllowAnonymous()
  @Get('tenants/check-domain')
  checkDomain(
    @Query('prefix') prefix: string | undefined,
    @Query('domain') domain: string | undefined,
    @Query('excludeTenantId') excludeTenantId: string | undefined,
  ) {
    return this.clients.checkDomainAvailable(prefix || domain, excludeTenantId);
  }

  /**
   * Create a tenant as draft (onboarding record).
   * Body: name, email, regionId, userSeats, blobStorageGb,
   * optional domain/description/businessUseCase/expectedUserCount.
   * Slug is generated server-side. Response: `{ success: true, message }`.
   */
  @Post('tenants')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.CREATE_TENANT)
  async createTenant(
    @Body() body: TenantWrite,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.clients.createTenant(body, actorId);
  }

  /**
   * Registration-review detail for approve/reject UI.
   * Response: summary + features/modules + statusHistory[].
   */
  @Get('tenants/:id/registration-review')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.VIEW_REGISTRATIONS)
  getTenantRegistrationReview(@Param('id') id: string) {
    return this.clients.getTenantRegistrationReview(id);
  }

  /**
   * Tenant detail (edit / overview identity + entitlements).
   */
  @Get('tenants/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [
      PERMISSIONS.VIEW_TENANTS,
      PERMISSIONS.VIEW_ONBOARDING,
      PERMISSIONS.VIEW_SUPPORT,
    ],
    'any',
  )
  getTenant(@Param('id') id: string) {
    return this.clients.getTenant(id);
  }

  /**
   * Save feature/module entitlements (Super Admin / post-approve edits).
   * Body: `{ featureCodes, moduleCodes }` (preferred) or `{ featureIds, moduleIds }`.
   * Admin DB only — sets entitlementsPendingSync; does not push to client.
   */
  @Put('tenants/:id/entitlements')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.APPROVE_REGISTRATION)
  async saveEntitlements(
    @Param('id') id: string,
    @Body()
    body: {
      featureCodes?: string[];
      moduleCodes?: string[];
      featureIds?: string[];
      moduleIds?: string[];
    },
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    const flags = await this.clients.actorRoleFlags(actorId);
    if (!flags.isAdmin) {
      throw new ApiError(
        'FORBIDDEN',
        'Only super admin can change entitlements.',
      );
    }
    const hasCodes =
      Array.isArray(body.featureCodes) || Array.isArray(body.moduleCodes);
    if (hasCodes) {
      return this.clients.saveTenantEntitlements(
        id,
        {
          featureCodes: body.featureCodes ?? [],
          moduleCodes: body.moduleCodes ?? [],
        },
        actorId,
      );
    }
    return this.clients.saveTenantEntitlements(
      id,
      {
        featureIds: body.featureIds ?? [],
        moduleIds: body.moduleIds ?? [],
      },
      actorId,
    );
  }

  /**
   * Sync active feature/module entitlements directly to client database on demand.
   */
  @Post('tenants/:id/sync-features')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.APPROVE_REGISTRATION)
  async syncFeatures(
    @Param('id') id: string,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    const flags = await this.clients.actorRoleFlags(actorId);
    if (!flags.isAdmin) {
      throw new ApiError(
        'FORBIDDEN',
        'Only super admin can trigger feature sync to client database.',
      );
    }
    return this.clients.syncTenantFeaturesToClientDb(id);
  }

  /**
   * Update tenant while status is draft | invited | clarification.
   * Body: same write shape as create (no plan/slug/logo).
   */
  @Put('tenants/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [PERMISSIONS.EDIT_TENANT, PERMISSIONS.EDIT_ONBOARDING],
    'any',
  )
  async updateTenant(
    @Param('id') id: string,
    @Body() body: TenantWrite,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    const flags = await this.clients.actorRoleFlags(actorId);
    return this.clients.updateTenant(id, body, actorId, flags);
  }

  /**
   * Status / workflow action on a tenant.
   * Body: `{ type, reason?, featureIds?, moduleIds? }`.
   * Approve requires featureIds + moduleIds.
   */
  @Post('tenants/:id/actions')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [
      PERMISSIONS.EDIT_TENANT,
      PERMISSIONS.EDIT_ONBOARDING,
      PERMISSIONS.APPROVE_REGISTRATION,
      PERMISSIONS.ACTIVATE_TENANT,
    ],
    'any',
  )
  async tenantAction(
    @Param('id') id: string,
    @Body()
    body: {
      type: TenantActionType;
      reason?: string;
      featureIds?: string[];
      moduleIds?: string[];
    },
    @Session() session: UserSession,
  ) {
    const type = body?.type;
    if (!type) {
      throw new ApiError('VALIDATION_ERROR', 'Action type is required.');
    }

    const actorId = await resolveActorProfileId(this.db, session);
    const flags = await this.clients.actorRoleFlags(actorId);

    if (type === 'approve' || type === 'reject') {
      if (!flags.isAdmin) {
        const perms = await this.clients.getActorPermissionCodes(actorId);
        if (!perms.includes(PERMISSIONS.APPROVE_REGISTRATION)) {
          throw new ApiError(
            'FORBIDDEN',
            'You do not have permission to approve or reject.',
          );
        }
      }
    } else if (type === 'activate') {
      if (!flags.isAdmin) {
        const perms = await this.clients.getActorPermissionCodes(actorId);
        if (!perms.includes(PERMISSIONS.ACTIVATE_TENANT)) {
          throw new ApiError(
            'FORBIDDEN',
            'You do not have permission to activate tenants.',
          );
        }
      }
    } else if (type === 'invite' || type === 'submit') {
      if (!flags.isAdmin) {
        const perms = await this.clients.getActorPermissionCodes(actorId);
        const canEdit =
          perms.includes(PERMISSIONS.EDIT_TENANT) ||
          (type === 'submit' && perms.includes(PERMISSIONS.EDIT_ONBOARDING));
        if (!canEdit) {
          throw new ApiError(
            'FORBIDDEN',
            'You do not have permission to perform this action.',
          );
        }
      }
    }

    return this.clients.runTenantAction(id, type, actorId, {
      reason: body.reason,
      isGuest: flags.isGuest,
      isAdmin: flags.isAdmin,
      entitlements:
        type === 'approve'
          ? {
              featureIds: body.featureIds ?? [],
              moduleIds: body.moduleIds ?? [],
            }
          : undefined,
    });
  }

  // --- Ops Client CRUD ---

  /** List ops `public.Client` records. Response: Client[]. */
  @Get()
  findAll() {
    return this.clients.findAll();
  }

  /** Get one ops client by slug. Response: Client. */
  @Get(':slug')
  findOne(@Param('slug') slug: string) {
    return this.clients.findBySlugOrThrow(slug);
  }

  /**
   * Create ops client. Body: slug, name, optional region/status.
   * Response: created Client.
   */
  @Post()
  create(
    @Body()
    body: {
      slug: string;
      name: string;
      region?: string;
      status?: string;
    },
  ) {
    return this.clients.create(body);
  }

  /**
   * Patch ops client by slug. Body: optional name/region/status.
   * Response: updated Client.
   */
  @Patch(':slug')
  update(
    @Param('slug') slug: string,
    @Body() body: { name?: string; region?: string; status?: string },
  ) {
    return this.clients.update(slug, body);
  }

  /** Delete ops client by slug. Response: deleted Client. */
  @Delete(':slug')
  remove(@Param('slug') slug: string) {
    return this.clients.remove(slug);
  }
}
