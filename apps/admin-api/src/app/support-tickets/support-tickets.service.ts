import { Injectable, Logger } from '@nestjs/common';
import {
  AdminNotificationService,
  AdminNotificationType,
} from '@clm/notification-admin';
import { RecipientType } from '@clm/notification-core';
import { AdminPrismaService } from '@clm/admin-database';
import { ApiError } from '../common/api-error.js';
import { ROLE_CODES } from '../common/constants.js';
import { adminWebUrl } from '../common/admin-web-url.js';
import { emailsForRole } from '../common/emails-for-role.js';

const STATUS = {
  RAISED: 'RAISED',
  CLAIMED: 'CLAIMED',
  ESCALATED: 'ESCALATED',
  RESOLVED: 'RESOLVED',
} as const;

@Injectable()
export class SupportTicketsService {
  private readonly logger = new Logger(SupportTicketsService.name);

  constructor(
    private readonly db: AdminPrismaService,
    private readonly notifications: AdminNotificationService,
  ) {}

  async listForTenant(
    tenantId: string,
    opts: {
      escalatedOnly?: boolean;
      claimedByMe?: boolean;
      actorId?: string;
    },
  ) {
    return this.db.supportTicket.findMany({
      where: {
        tenantId,
        ...(opts.escalatedOnly ? { status: STATUS.ESCALATED } : {}),
        ...(opts.claimedByMe && opts.actorId
          ? { claimedBy: opts.actorId }
          : {}),
      },
      include: {
        comments: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getById(ticketId: string) {
    const ticket = await this.db.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            displayId: true,
            email: true,
          },
        },
        comments: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!ticket) throw new ApiError('ENTITY_NOT_FOUND', 'Ticket not found.');
    return ticket;
  }

  async listQueue(opts: {
    escalatedOnly: boolean;
    excludeResolved?: boolean;
  }) {
    return this.db.supportTicket.findMany({
      where: {
        ...(opts.escalatedOnly
          ? { status: STATUS.ESCALATED }
          : {
              status: opts.excludeResolved
                ? { not: STATUS.RESOLVED }
                : undefined,
            }),
      },
      include: {
        tenant: {
          select: { id: true, name: true, slug: true, displayId: true },
        },
        comments: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async raise(
    tenantId: string,
    actorId: string,
    data: { subject: string; description: string },
  ) {
    const tenant = await this.db.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) throw new ApiError('ENTITY_NOT_FOUND', 'Tenant not found.');
    if (!data.subject?.trim() || !data.description?.trim()) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'subject and description are required.',
      );
    }

    const ticket = await this.db.supportTicket.create({
      data: {
        tenantId,
        subject: data.subject.trim(),
        description: data.description.trim(),
        status: STATUS.RAISED,
        raisedBy: actorId,
      },
      include: {
        comments: true,
        tenant: {
          select: { id: true, name: true, slug: true, displayId: true },
        },
      },
    });

    const monitors = await emailsForRole(this.db, ROLE_CODES.MONITORING);
    await this.emit(
      AdminNotificationType.TICKET_RAISED,
      monitors,
      {
        subject: ticket.subject,
        tenantName: tenant.name,
        displayId: tenant.displayId,
        actionUrl: adminWebUrl(`/tenants/${tenant.slug}?tab=tickets`),
        actionLabel: 'View Ticket',
      },
      `ticket.raised:${ticket.id}`,
      ROLE_CODES.MONITORING,
    );

    return ticket;
  }

  async claim(ticketId: string, actorId: string) {
    const ticket = await this.findOrThrow(ticketId);
    if (ticket.status !== STATUS.RAISED) {
      throw new ApiError('VALIDATION_ERROR', 'Only RAISED tickets can be claimed.');
    }
    return this.db.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: STATUS.CLAIMED,
        claimedBy: actorId,
        claimedAt: new Date(),
      },
    });
  }

  async escalate(ticketId: string, actorId: string, reason: string) {
    const ticket = await this.findOrThrow(ticketId);
    if (ticket.status !== STATUS.CLAIMED) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Only CLAIMED tickets can be escalated.',
      );
    }
    if (ticket.claimedBy !== actorId) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Only the user who claimed this ticket can escalate it.',
      );
    }
    if (!reason?.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'escalateReason is required.');
    }

    const updated = await this.db.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: STATUS.ESCALATED,
        escalatedBy: actorId,
        escalatedAt: new Date(),
        escalateReason: reason.trim(),
      },
      include: { tenant: true },
    });

    const supers = await emailsForRole(this.db, ROLE_CODES.SUPER_ADMIN);
    await this.emit(
      AdminNotificationType.TICKET_ESCALATED,
      supers,
      {
        subject: updated.subject,
        tenantName: updated.tenant.name,
        displayId: updated.tenant.displayId,
        reason: reason.trim(),
        actionUrl: adminWebUrl(`/tenants/${updated.tenant.slug}?tab=tickets`),
        actionLabel: 'Review Escalation',
      },
      `ticket.escalated:${ticketId}`,
      ROLE_CODES.SUPER_ADMIN,
    );

    return updated;
  }

  async resolve(ticketId: string, actorId: string, comment: string) {
    const ticket = await this.findOrThrow(ticketId);
    if (ticket.status !== STATUS.ESCALATED) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Only ESCALATED tickets can be resolved.',
      );
    }
    if (!comment?.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'Resolve comment is required.');
    }

    const updated = await this.db.$transaction(async (tx) => {
      await tx.supportTicketComment.create({
        data: {
          ticketId,
          authorId: actorId,
          body: comment.trim(),
        },
      });
      return tx.supportTicket.update({
        where: { id: ticketId },
        data: {
          status: STATUS.RESOLVED,
          resolvedBy: actorId,
          resolvedAt: new Date(),
        },
        include: { tenant: true, comments: true },
      });
    });

    await this.emit(
      AdminNotificationType.TICKET_RESOLVED,
      [updated.tenant.email],
      {
        subject: updated.subject,
        tenantName: updated.tenant.name,
        displayId: updated.tenant.displayId,
        comment: comment.trim(),
        actionUrl: adminWebUrl(`/workspace/support/${ticketId}`),
        actionLabel: 'View Ticket',
      },
      `ticket.resolved:${ticketId}`,
    );

    return updated;
  }

  async addComment(ticketId: string, actorId: string, body: string) {
    await this.findOrThrow(ticketId);
    if (!body?.trim()) {
      throw new ApiError('VALIDATION_ERROR', 'Comment body is required.');
    }
    return this.db.supportTicketComment.create({
      data: {
        ticketId,
        authorId: actorId,
        body: body.trim(),
      },
    });
  }

  private async findOrThrow(id: string) {
    const ticket = await this.db.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new ApiError('ENTITY_NOT_FOUND', 'Ticket not found.');
    return ticket;
  }

  private async emit(
    type: AdminNotificationType,
    emails: string[],
    context: Record<string, unknown>,
    idempotencyKey: string,
    roleCode?: string,
  ) {
    const recipients = [...new Set(emails.map((e) => e.trim().toLowerCase()))]
      .filter(Boolean)
      .map((email) => ({ type: RecipientType.EMAIL, ref: email }));
    if (!recipients.length) {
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
}
