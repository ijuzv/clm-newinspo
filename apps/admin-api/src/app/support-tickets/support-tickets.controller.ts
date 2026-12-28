import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AdminPrismaService } from '@clm/admin-database';
import { PermissionsGuard } from '../common/permissions.guard.js';
import { RequirePermission } from '../common/require-permission.decorator.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { ApiError } from '../common/api-error.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import { ClientsService } from '../clients/clients.service.js';
import { SupportTicketsService } from './support-tickets.service.js';

@Controller()
export class SupportTicketsController {
  constructor(
    private readonly tickets: SupportTicketsService,
    private readonly clients: ClientsService,
    private readonly db: AdminPrismaService,
  ) {}

  @Get('support-tickets')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [PERMISSIONS.VIEW_SUPPORT, PERMISSIONS.RESOLVE_TICKET],
    'any',
  )
  async listQueue(
    @Query('escalatedOnly') escalatedOnly: string | undefined,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    const flags = await this.clients.actorRoleFlags(actorId);
    const onlyEscalated = escalatedOnly === 'true' || flags.isAdmin;
    return this.tickets.listQueue({
      escalatedOnly: onlyEscalated,
      excludeResolved: !onlyEscalated,
    });
  }

  @Get('clients/tenants/:tenantId/tickets')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [PERMISSIONS.VIEW_SUPPORT, PERMISSIONS.VIEW_TENANTS],
    'any',
  )
  async listForTenant(
    @Param('tenantId') tenantId: string,
    @Query('escalatedOnly') escalatedOnly: string | undefined,
    @Query('claimedByMe') claimedByMe: string | undefined,
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    await this.assertGuestTenantAccess(actorId, tenantId);
    return this.tickets.listForTenant(tenantId, {
      escalatedOnly: escalatedOnly === 'true',
      claimedByMe: claimedByMe === 'true',
      actorId,
    });
  }

  @Get('support-tickets/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [PERMISSIONS.VIEW_SUPPORT, PERMISSIONS.VIEW_TENANTS, PERMISSIONS.RESOLVE_TICKET],
    'any',
  )
  async getTicket(@Param('id') id: string, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    const ticket = await this.tickets.getById(id);
    await this.assertGuestTenantAccess(actorId, ticket.tenantId);
    return ticket;
  }

  @Post('clients/tenants/:tenantId/tickets')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.RAISE_TICKET)
  async raise(
    @Param('tenantId') tenantId: string,
    @Body() body: { subject: string; description: string },
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    await this.assertGuestTenantAccess(actorId, tenantId);
    return this.tickets.raise(tenantId, actorId, body);
  }

  @Post('support-tickets/:id/claim')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.CLAIM_TICKET)
  async claim(@Param('id') id: string, @Session() session: UserSession) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.tickets.claim(id, actorId);
  }

  @Post('support-tickets/:id/escalate')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.ESCALATE_TICKET)
  async escalate(
    @Param('id') id: string,
    @Body() body: { reason: string },
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    if (!body?.reason) {
      throw new ApiError('VALIDATION_ERROR', 'reason is required.');
    }
    return this.tickets.escalate(id, actorId, body.reason);
  }

  @Post('support-tickets/:id/resolve')
  @UseGuards(PermissionsGuard)
  @RequirePermission(PERMISSIONS.RESOLVE_TICKET)
  async resolve(
    @Param('id') id: string,
    @Body() body: { comment: string },
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    const flags = await this.clients.actorRoleFlags(actorId);
    if (!flags.isAdmin) {
      throw new ApiError('FORBIDDEN', 'Only super admin can resolve tickets.');
    }
    if (!body?.comment) {
      throw new ApiError('VALIDATION_ERROR', 'comment is required.');
    }
    return this.tickets.resolve(id, actorId, body.comment);
  }

  @Post('support-tickets/:id/comments')
  @UseGuards(PermissionsGuard)
  @RequirePermission(
    [PERMISSIONS.VIEW_SUPPORT, PERMISSIONS.RESOLVE_TICKET],
    'any',
  )
  async comment(
    @Param('id') id: string,
    @Body() body: { body: string },
    @Session() session: UserSession,
  ) {
    const actorId = await resolveActorProfileId(this.db, session);
    return this.tickets.addComment(id, actorId, body.body);
  }

  /** Guests may only touch tickets for the tenant matching their email. */
  private async assertGuestTenantAccess(actorId: string, tenantId: string) {
    const flags = await this.clients.actorRoleFlags(actorId);
    if (!flags.isGuest || flags.isAdmin) return;
    const profile = await this.db.userProfile.findUnique({
      where: { id: actorId },
      select: { email: true },
    });
    const tenant = await this.db.tenant.findUnique({
      where: { id: tenantId },
      select: { email: true },
    });
    if (
      !profile?.email ||
      !tenant?.email ||
      profile.email.trim().toLowerCase() !== tenant.email.trim().toLowerCase()
    ) {
      throw new ApiError('FORBIDDEN', 'Guests may only access their own tenant.');
    }
  }
}
