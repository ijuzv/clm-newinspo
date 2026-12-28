import { Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import type {
  MyActivityEntityType,
  MyActivityItemDto,
  MyActivityQuery,
  MyActivityResponseDto,
} from './dto/my-activity.dto.js';
import { mergeAndLimit } from './merge-activity.js';

type InternalEvent = MyActivityItemDto & { sortAt: number };

@Injectable()
export class MyActivityService {
  constructor(private readonly db: PrismaService) {}

  async list(
    actorId: string,
    query: MyActivityQuery,
  ): Promise<MyActivityResponseDto> {
    const scope = query.scope ?? 'mine';
    const limit = query.limit ?? 50;
    const take = Math.min(limit * 2, 100);

    const [vendors, submissions, approvals] = await Promise.all([
      this.loadVendorEvents(actorId, scope, take),
      this.loadSubmissionEvents(actorId, scope, take),
      this.loadApprovalEvents(actorId, scope, take),
    ]);

    const items = mergeAndLimit(
      [...vendors, ...submissions, ...approvals],
      limit,
    ).map(({ sortAt: _sortAt, ...item }) => item);

    return { items };
  }

  private async loadVendorEvents(
    actorId: string,
    scope: 'mine' | 'all',
    take: number,
  ): Promise<InternalEvent[]> {
    const where =
      scope === 'mine'
        ? { OR: [{ createdBy: actorId }, { updatedBy: actorId }] }
        : {};

    const rows = await this.db.organisations.findMany({
      where,
      select: {
        id: true,
        organisationName: true,
        createdAt: true,
        updatedAt: true,
        createdBy: true,
        updatedBy: true,
        userProfiles_organisations_createdByTouserProfiles: {
          select: { email: true },
        },
        userProfiles_organisations_updatedByTouserProfiles: {
          select: { email: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take,
    });

    const events: InternalEvent[] = [];
    for (const row of rows) {
      const name = row.organisationName?.trim();
      if (!name) continue;

      const createdByMe = scope === 'all' || row.createdBy === actorId;
      const updatedByMe = scope === 'all' || row.updatedBy === actorId;
      const isCreateOnly =
        Math.abs(row.updatedAt.getTime() - row.createdAt.getTime()) < 2000;

      if (createdByMe) {
        events.push(
          this.event({
            id: `vendor-create-${row.id}`,
            entityType: 'vendor',
            entityId: row.id,
            entityLabel: name,
            entityHref: `/vendor-management/${row.id}`,
            summary: `Vendor '${name}' created.`,
            actorEmail:
              row.userProfiles_organisations_createdByTouserProfiles.email,
            at: row.createdAt,
          }),
        );
      }

      if (updatedByMe && !isCreateOnly) {
        events.push(
          this.event({
            id: `vendor-update-${row.id}-${row.updatedAt.toISOString()}`,
            entityType: 'vendor',
            entityId: row.id,
            entityLabel: name,
            entityHref: `/vendor-management/${row.id}`,
            summary: `Vendor '${name}' updated.`,
            actorEmail:
              row.userProfiles_organisations_updatedByTouserProfiles.email,
            at: row.updatedAt,
          }),
        );
      }
    }
    return events;
  }

  private async loadSubmissionEvents(
    actorId: string,
    scope: 'mine' | 'all',
    take: number,
  ): Promise<InternalEvent[]> {
    const where =
      scope === 'mine'
        ? { OR: [{ createdBy: actorId }, { updatedBy: actorId }] }
        : {};

    const rows = await this.db.formSubmission.findMany({
      where,
      select: {
        id: true,
        contractName: true,
        createdAt: true,
        updatedAt: true,
        createdBy: true,
        updatedBy: true,
        formTemplate: { select: { title: true } },
        createdByProfile: { select: { email: true } },
        updatedByProfile: { select: { email: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take,
    });

    const events: InternalEvent[] = [];
    for (const row of rows) {
      const label =
        row.contractName?.trim() ||
        row.formTemplate?.title?.trim() ||
        null;
      if (!label) continue;

      const createdByMe = scope === 'all' || row.createdBy === actorId;
      const updatedByMe = scope === 'all' || row.updatedBy === actorId;
      const isCreateOnly =
        Math.abs(row.updatedAt.getTime() - row.createdAt.getTime()) < 2000;

      if (createdByMe) {
        events.push(
          this.event({
            id: `contract-create-${row.id}`,
            entityType: 'contract',
            entityId: row.id,
            entityLabel: label,
            entityHref: `/contracts/${row.id}`,
            summary: `Contract '${label}' created.`,
            actorEmail: row.createdByProfile?.email ?? null,
            at: row.createdAt,
          }),
        );
      }

      if (updatedByMe && !isCreateOnly) {
        events.push(
          this.event({
            id: `contract-update-${row.id}-${row.updatedAt.toISOString()}`,
            entityType: 'contract',
            entityId: row.id,
            entityLabel: label,
            entityHref: `/contracts/${row.id}`,
            summary: `Contract '${label}' updated.`,
            actorEmail: row.updatedByProfile?.email ?? null,
            at: row.updatedAt,
          }),
        );
      }
    }
    return events;
  }

  private async loadApprovalEvents(
    actorId: string,
    scope: 'mine' | 'all',
    take: number,
  ): Promise<InternalEvent[]> {
    const where =
      scope === 'mine'
        ? {
            actionAt: { not: null },
            OR: [{ userId: actorId }, { updatedBy: actorId }],
          }
        : { actionAt: { not: null } };

    const rows = await this.db.submissionApprovals.findMany({
      where,
      select: {
        id: true,
        approvalStatus: true,
        actionAt: true,
        userId: true,
        updatedBy: true,
        formSubmissions: {
          select: {
            id: true,
            contractName: true,
            formTemplate: { select: { title: true } },
          },
        },
        userProfiles_submissionApprovals_updatedByTouserProfiles: {
          select: { email: true },
        },
        userProfiles_submissionApprovals_userIdTouserProfiles: {
          select: { email: true },
        },
      },
      orderBy: { actionAt: 'desc' },
      take,
    });

    const events: InternalEvent[] = [];
    for (const row of rows) {
      if (!row.actionAt || !row.formSubmissions) continue;
      const label =
        row.formSubmissions.contractName?.trim() ||
        row.formSubmissions.formTemplate?.title?.trim() ||
        null;
      if (!label) continue;

      const status = row.approvalStatus?.trim() || 'updated';
      const actorEmail =
        row.userProfiles_submissionApprovals_updatedByTouserProfiles?.email ??
        row.userProfiles_submissionApprovals_userIdTouserProfiles?.email ??
        null;

      events.push(
        this.event({
          id: `approval-${row.id}`,
          entityType: 'approval',
          entityId: row.formSubmissions.id,
          entityLabel: label,
          entityHref: `/contracts/${row.formSubmissions.id}`,
          summary: `Approval '${status}' on contract '${label}'.`,
          actorEmail,
          at: row.actionAt,
        }),
      );
    }
    return events;
  }

  private event(input: {
    id: string;
    entityType: MyActivityEntityType;
    entityId: string | null;
    entityLabel: string;
    entityHref: string | null;
    summary: string;
    actorEmail: string | null;
    at: Date;
  }): InternalEvent {
    return {
      id: input.id,
      entityType: input.entityType,
      entityId: input.entityId,
      entityLabel: input.entityLabel,
      entityHref: input.entityHref,
      summary: input.summary,
      actorEmail: input.actorEmail,
      at: input.at.toISOString(),
      sortAt: input.at.getTime(),
    };
  }
}
