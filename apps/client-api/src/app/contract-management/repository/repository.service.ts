import { Injectable } from '@nestjs/common';
import { Prisma, PrismaService } from '@clm/client-database';
import { FORM_SUBMISSION_STATUS } from '@clm/workflow';
import { ApiError } from '../../user-management/common/api-error.js';
import { ScheduledJobsService } from '../../scheduled-jobs/scheduled-jobs.service.js';
import {
  paginated,
  parseListQuery,
  type ListQuery,
} from '../../user-management/common/list-query.js';
import {
  CONTRACT_REPOSITORY_STATUS,
  PENDING_UPCOMING_LINKED,
  isContractRepositoryStatus,
  type ContractRepositoryStatus,
} from '../common/contract-status.js';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import type {
  RepositoryActionBodyDto,
  RepositoryActionResponseDto,
  RepositoryDetailDto,
  RepositoryLinkedItemDto,
  RepositoryListItemDto,
} from './dto/repository.dto.js';

export const OPEN_RENEWAL_STATUSES: string[] = [
  FORM_SUBMISSION_STATUS.DRAFT,
  FORM_SUBMISSION_STATUS.SUBMITTED,
  FORM_SUBMISSION_STATUS.PENDING,
  FORM_SUBMISSION_STATUS.REVIEW,
  FORM_SUBMISSION_STATUS.APPROVED,
  FORM_SUBMISSION_STATUS.REFERBACK,
  FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
];

function dec(v: Prisma.Decimal | number | null | undefined): number | null {
  if (v == null) return null;
  return typeof v === 'number' ? v : Number(v);
}

function dateIso(d: Date | null | undefined): string | null {
  if (!d) return null;
  return d.toISOString().slice(0, 10);
}

/** Date-only: endDate - offsetDays <= today <= endDate. Expired handled by callers. */
function isWithinRenewalWindow(
  endDateIso: string | null | undefined,
  offsetDays: number,
  today = new Date(),
): boolean {
  if (!endDateIso?.trim()) return false;
  if (!Number.isFinite(offsetDays) || offsetDays < 0) return false;

  const end = parseDateOnlyUtc(endDateIso);
  if (!end) return false;

  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - offsetDays);

  const t = utcDateOnly(today);
  return t.getTime() >= start.getTime() && t.getTime() <= end.getTime();
}

function parseDateOnlyUtc(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function utcDateOnly(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export type RepositoryListQuery = ListQuery & {
  status?: string;
  /**
   * Permission component code for list tab (same pattern as `/form-submissions?tabType=`).
   * `view_contract_repository_my_tab` = My; `view_contract_repository_team_tab` = Team.
   */
  tabType?: string;
  department?: string;
  budgetMin?: string;
  budgetMax?: string;
  startDateFrom?: string;
  startDateTo?: string;
  endDateFrom?: string;
  endDateTo?: string;
  invited?: string;
};

function isFlagEnabled(value?: string): boolean {
  const v = value?.trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes';
}

@Injectable()
export class RepositoryService {
  constructor(
    private readonly db: PrismaService,
    private readonly scheduledJobs: ScheduledJobsService,
  ) {}

  async findAll(
    query: RepositoryListQuery,
    actorId?: string,
    opts?: { isAdmin?: boolean },
  ) {
    const { page, pageSize, search, sortOrder, skip } = parseListQuery(query);
    const statusRaw = query.status?.trim().toLowerCase() || '';

    if (statusRaw && statusRaw !== 'all' && !isContractRepositoryStatus(statusRaw)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        `Invalid status filter: ${query.status}`,
      );
    }

    const where: Prisma.contractDetailsWhereInput = {
      isActive: true,
      parentContractId: null,
    };

    if (query.tabType && actorId) {
      const tabScope = await this.buildAskAiScopeWhere(
        actorId,
        query.tabType,
        opts,
      );
      Object.assign(where, tabScope);
    }

    const vendorOrganisationId = actorId
      ? await this.resolveVendorOrganisationId(actorId)
      : null;
    const invitedOnly = isFlagEnabled(query.invited);
    const vendorScoped = Boolean(invitedOnly || vendorOrganisationId);
    if (vendorScoped) {
      if (!vendorOrganisationId) {
        return paginated([], 0, page, pageSize);
      }
      where.vendorId = vendorOrganisationId;
    }

    if (statusRaw && statusRaw !== 'all') {
      where.status = statusRaw as ContractRepositoryStatus;
    }

    if (search) {
      where.OR = [
        { contractCode: { contains: search, mode: 'insensitive' } },
        { contractName: { contains: search, mode: 'insensitive' } },
        {
          organisations: {
            organisationName: { contains: search, mode: 'insensitive' },
          },
        },
      ];
    }

    const department = query.department?.trim();
    if (department) {
      where.departments = {
        name: { equals: department, mode: 'insensitive' },
      };
    }

    const budgetMin = query.budgetMin?.trim();
    const budgetMax = query.budgetMax?.trim();
    if (budgetMin || budgetMax) {
      where.budgetValue = {
        ...(budgetMin && Number.isFinite(Number(budgetMin))
          ? { gte: Number(budgetMin) }
          : {}),
        ...(budgetMax && Number.isFinite(Number(budgetMax))
          ? { lte: Number(budgetMax) }
          : {}),
      };
    }

    const startFrom = query.startDateFrom?.trim();
    const startTo = query.startDateTo?.trim();
    if (startFrom || startTo) {
      where.contractStartDate = {
        ...(startFrom ? { gte: new Date(startFrom) } : {}),
        ...(startTo ? { lte: new Date(startTo) } : {}),
      };
    }

    const endFrom = query.endDateFrom?.trim();
    const endTo = query.endDateTo?.trim();
    if (endFrom || endTo) {
      where.contractEndDate = {
        ...(endFrom ? { gte: new Date(endFrom) } : {}),
        ...(endTo ? { lte: new Date(endTo) } : {}),
      };
    }

    const [total, rows] = await Promise.all([
      this.db.contractDetails.count({ where }),
      this.db.contractDetails.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { updatedAt: sortOrder as Prisma.SortOrder },
        include: {
          organisations: {
            select: { organisationName: true, organisationCode: true },
          },
          departments: { select: { name: true } },
        },
      }),
    ]);

    const rootIds = rows.map((r) => r.id);
    const linkedRefs =
      rootIds.length === 0
        ? []
        : await this.db.linkedContractDetails.findMany({
            where: { contractDetailId: { in: rootIds }, isActive: true },
            select: { contractDetailId: true, submissionRefId: true },
          });

    const linkedCountByRoot = new Map<string, number>();
    for (const row of rows) {
      linkedCountByRoot.set(row.id, 0);
    }
    for (const l of linkedRefs) {
      linkedCountByRoot.set(
        l.contractDetailId,
        (linkedCountByRoot.get(l.contractDetailId) ?? 0) + 1,
      );
    }

    const items: RepositoryListItemDto[] = rows.map((r) =>
      // >1 linked = amend/renew history beyond the initial twin (same submission).
      this.toListItem(r, (linkedCountByRoot.get(r.id) ?? 0) > 1),
    );
    return paginated(items, total, page, pageSize);
  }

  async findOne(id: string, actorId?: string): Promise<RepositoryDetailDto> {
    const vendorOrganisationId = actorId
      ? await this.resolveVendorOrganisationId(actorId)
      : null;
    const linkedRow = await this.db.linkedContractDetails.findFirst({
      where: { id, isActive: true },
      include: {
        organisations: {
          select: { organisationName: true, organisationCode: true },
        },
        departments: { select: { name: true } },
      },
    });

    if (linkedRow) {
      if (
        vendorOrganisationId &&
        linkedRow.vendorId !== vendorOrganisationId
      ) {
        throw new ApiError('ENTITY_NOT_FOUND', 'Contract not found.');
      }
      return {
        id: linkedRow.id,
        reference: linkedRow.contractCode,
        title: linkedRow.contractName,
        vendorName: linkedRow.organisations.organisationName,
        vendorCode: linkedRow.organisations.organisationCode ?? '',
        department: linkedRow.departments?.name ?? null,
        budgetAmount: dec(linkedRow.budgetValue),
        budgetCurrency: linkedRow.budgetCurrency,
        startDate: dateIso(linkedRow.contractStartDate),
        endDate: dateIso(linkedRow.contractEndDate),
        lifecycleStatus: linkedRow.status as ContractRepositoryStatus,
        submissionRefId: linkedRow.submissionRefId,
        hasLinked: false,
        requestorName: linkedRow.requestorName,
        requestorEmail: linkedRow.requestorEmail,
        formSubmissionCode: linkedRow.formSubmissionCode,
        createdAt: linkedRow.createdAt.toISOString(),
        isLinked: true,
        parentContractId: linkedRow.contractDetailId,
        linked: [],
        canRenew: false,
        renewalWindowDays: null,
      };
    }

    const root = await this.db.contractDetails.findFirst({
      where: { id, isActive: true },
      include: {
        organisations: {
          select: { organisationName: true, organisationCode: true },
        },
        departments: { select: { name: true } },
      },
    });
    if (!root) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Contract not found.');
    }
    if (vendorOrganisationId && root.vendorId !== vendorOrganisationId) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Contract not found.');
    }

    const chain = await this.loadLinkedChain(root.id);
    // Initial twin alone is not shown — list only when renew/amend history exists.
    const linkedForUi = chain.length > 1 ? chain : [];
    const renewalWindowDays = await this.getRenewalOffsetDays();
    const openRenewal = await this.hasOpenRenewal(root.id);
    const hasUpcomingLinked = await this.hasUpcomingLinked(root.id);
    const canRenew = await this.computeCanRenew({
      status: root.status,
      hasUpcomingLinked,
      endDate: dateIso(root.contractEndDate),
      openRenewal,
      renewalWindowDays,
    });

    return {
      ...this.toListItem(root, linkedForUi.length > 0),
      requestorName: root.requestorName,
      requestorEmail: root.requestorEmail,
      formSubmissionCode: root.formSubmissionCode,
      isLinked: false,
      parentContractId: null,
      linked: linkedForUi,
      canRenew,
      renewalWindowDays,
    };
  }

  async runAction(
    id: string,
    body: RepositoryActionBodyDto,
    actorId: string,
  ): Promise<RepositoryActionResponseDto> {
    const action = body.action;
    if (!action) {
      throw new ApiError('VALIDATION_ERROR', 'action is required');
    }

    const root = await this.db.contractDetails.findFirst({
      where: { id, isActive: true, parentContractId: null },
    });
    if (!root) {
      throw new ApiError('ENTITY_NOT_FOUND', 'Contract not found.');
    }

    switch (action) {
      case 'renew':
        return this.actionRenew(root);
      case 'suspend':
        return this.actionStatus(
          root,
          CONTRACT_REPOSITORY_STATUS.SUSPENDED,
          body.comments,
          actorId,
        );
      case 'amend':
        return this.actionAmend(root, actorId);
      default:
        throw new ApiError('VALIDATION_ERROR', `Unknown action: ${action}`);
    }
  }

  private async actionRenew(root: {
    id: string;
    status: string;
    submissionRefId: string;
    contractEndDate: Date | null;
  }): Promise<RepositoryActionResponseDto> {
    if (
      root.status === CONTRACT_REPOSITORY_STATUS.RENEWAL ||
      root.status === CONTRACT_REPOSITORY_STATUS.UPCOMING ||
      (await this.hasUpcomingLinked(root.id))
    ) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Cannot renew while a renewal is already upcoming.',
      );
    }
    if (root.status === CONTRACT_REPOSITORY_STATUS.AMENDED) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Cannot renew while contract is being amended.',
      );
    }
    if (
      root.status !== CONTRACT_REPOSITORY_STATUS.ACTIVE &&
      root.status !== CONTRACT_REPOSITORY_STATUS.EXPIRED
    ) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Only active or expired contracts can be renewed.',
      );
    }
    if (await this.hasOpenRenewal(root.id)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'A renewal is already in progress for this contract.',
      );
    }

    if (root.status === CONTRACT_REPOSITORY_STATUS.ACTIVE) {
      const offsetDays = await this.getRenewalOffsetDays();
      // No active trigger → no window restriction (status / open-renewal only).
      if (
        offsetDays != null &&
        !isWithinRenewalWindow(dateIso(root.contractEndDate), offsetDays)
      ) {
        throw new ApiError(
          'VALIDATION_ERROR',
          'Renewal is only available within the configured window before contract end.',
        );
      }
    }

    return {
      id: root.id,
      parentContractId: root.id,
    };
  }

  private async actionStatus(
    root: { id: string; status: string },
    next: typeof CONTRACT_REPOSITORY_STATUS.SUSPENDED,
    comments: string | undefined,
    actorId: string,
  ): Promise<RepositoryActionResponseDto> {
    const reason = comments?.trim() ?? '';
    if (reason.length < 10 || reason.split(/\s+/).filter(Boolean).length < 2) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'A reason of at least two words is required.',
      );
    }

    const canAct =
      root.status === CONTRACT_REPOSITORY_STATUS.ACTIVE ||
      root.status === CONTRACT_REPOSITORY_STATUS.UPCOMING;
    if (!canAct) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Only active or upcoming contracts can be suspended.',
      );
    }
    if (root.status === CONTRACT_REPOSITORY_STATUS.AMENDED) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'No repository actions while amended.',
      );
    }

    await this.declineOpenRenewals(root.id, actorId);

    const updated = await this.db.contractDetails.update({
      where: { id: root.id },
      data: {
        status: next,
        updatedBy: actorId,
        updatedAt: new Date(),
      },
      select: { id: true, status: true, updatedAt: true },
    });

    this.scheduledJobs.afterContractStatusChange(updated.id, updated.status);

    return {
      id: updated.id,
      status: updated.status,
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  private async actionAmend(
    root: { id: string; status: string; submissionRefId: string },
    _actorId: string,
  ): Promise<RepositoryActionResponseDto> {
    if (root.status !== CONTRACT_REPOSITORY_STATUS.ACTIVE) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Only active contracts can be amended.',
      );
    }
    if (await this.hasUpcomingLinked(root.id)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Cannot amend while a renewal is already upcoming.',
      );
    }
    if (await this.hasOpenRenewal(root.id)) {
      throw new ApiError(
        'VALIDATION_ERROR',
        'Cannot amend while a renewal is in progress.',
      );
    }

    // Navigate-only: keep contract active until amend-submit.
    return {
      id: root.id,
      submissionId: root.submissionRefId,
    };
  }

  private async hasOpenRenewal(parentId: string): Promise<boolean> {
    const count = await this.db.formSubmission.count({
      where: {
        parentContractId: parentId,
        isActive: true,
        status: { in: OPEN_RENEWAL_STATUSES },
      },
    });
    return count > 0;
  }

  private async declineOpenRenewals(
    parentId: string,
    actorId: string,
  ): Promise<void> {
    const open = await this.db.formSubmission.findMany({
      where: {
        parentContractId: parentId,
        isActive: true,
        status: { in: OPEN_RENEWAL_STATUSES },
      },
      select: { id: true },
    });
    if (open.length === 0) return;

    const ids = open.map((o) => o.id);
    await this.db.$transaction(async (tx) => {
      await tx.formSubmission.updateMany({
        where: { id: { in: ids } },
        data: {
          status: FORM_SUBMISSION_STATUS.REJECTED,
          updatedBy: actorId,
          updatedAt: new Date(),
        },
      });
      await tx.submissionApprovals.updateMany({
        where: { submissionId: { in: ids }, isActive: true },
        data: {
          isActive: false,
          updatedBy: actorId,
          updatedAt: new Date(),
        },
      });
    });
  }

  /**
   * All active linked rows for this parent (initial twin, renewals, amends).
   * Amend reuses the parent submissionRefId, so we must not exclude by that.
   */
  private async loadLinkedChain(
    rootId: string,
  ): Promise<RepositoryLinkedItemDto[]> {
    const rows = await this.db.linkedContractDetails.findMany({
      where: {
        contractDetailId: rootId,
        isActive: true,
      },
      orderBy: { createdAt: 'asc' },
      include: {
        organisations: {
          select: { organisationName: true, organisationCode: true },
        },
        departments: { select: { name: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      reference: r.contractCode,
      title: r.contractName,
      lifecycleStatus: r.status as ContractRepositoryStatus,
      vendorName: r.organisations.organisationName,
      department: r.departments?.name ?? null,
      requestorName: r.requestorName,
      startDate: dateIso(r.contractStartDate),
      endDate: dateIso(r.contractEndDate),
      budgetAmount: dec(r.budgetValue),
      budgetCurrency: r.budgetCurrency,
      submissionRefId: r.submissionRefId,
      isLinked: true as const,
      parentContractId: r.contractDetailId,
    }));
  }

  private async resolveVendorOrganisationId(
    actorId: string,
  ): Promise<string | null> {
    const organisation = await this.db.organisations.findFirst({
      where: { linkedUserProfileId: actorId, isActive: true },
      select: { id: true },
    });
    return organisation?.id ?? null;
  }

  private async resolveActorDepartmentIds(actorId: string): Promise<string[]> {
    const mappings = await this.db.userMapping.findMany({
      where: { userId: actorId, isActive: true },
      select: { departmentId: true },
    });
    return [...new Set(mappings.map((m) => m.departmentId))];
  }

  /**
   * Shared Repository list + Ask AI row scope for a tab.
   * - My Contracts: repository contracts (any status) whose form submission the actor created.
   * - Team Contracts: contracts in the actor's mapped departments (admins: no dept filter).
   */
  async buildAskAiScopeWhere(
    actorId: string | undefined,
    tabType: string | null | undefined,
    opts?: { isAdmin?: boolean },
  ): Promise<Prisma.contractDetailsWhereInput> {
    if (!actorId || !tabType) return {};
    const code = tabType.trim().toLowerCase();
    if (code === PERMISSIONS.VIEW_CONTRACT_REPOSITORY_MY_TAB) {
      return {
        formSubmissions_contractDetails_submissionRefIdToformSubmissions: {
          createdBy: actorId,
        },
      };
    }
    if (code === PERMISSIONS.VIEW_CONTRACT_REPOSITORY_TEAM_TAB) {
      if (opts?.isAdmin) return {};
      const departmentIds = await this.resolveActorDepartmentIds(actorId);
      if (departmentIds.length === 0) {
        // No departments → empty result set (impossible id).
        return { id: { in: [] } };
      }
      return { departmentId: { in: departmentIds } };
    }
    return {};
  }

  private toListItem(
    r: {
      id: string;
      contractCode: string;
      contractName: string;
      budgetValue: Prisma.Decimal | null;
      budgetCurrency: string | null;
      contractStartDate: Date | null;
      contractEndDate: Date | null;
      status: string;
      submissionRefId: string;
      requestorName: string | null;
      createdAt: Date;
      organisations: {
        organisationName: string;
        organisationCode: string | null;
      };
      departments: { name: string } | null;
    },
    hasLinked: boolean,
  ): RepositoryListItemDto {
    return {
      id: r.id,
      reference: r.contractCode,
      title: r.contractName,
      vendorName: r.organisations.organisationName,
      vendorCode: r.organisations.organisationCode ?? '',
      department: r.departments?.name ?? null,
      budgetAmount: dec(r.budgetValue),
      budgetCurrency: r.budgetCurrency,
      startDate: dateIso(r.contractStartDate),
      endDate: dateIso(r.contractEndDate),
      lifecycleStatus: r.status as ContractRepositoryStatus,
      submissionRefId: r.submissionRefId,
      hasLinked,
      requestorName: r.requestorName,
      createdAt: r.createdAt.toISOString(),
    };
  }

  private async getRenewalOffsetDays(): Promise<number | null> {
    const row = await this.db.scheduledTriggers.findFirst({
      where: {
        isActive: true,
        triggerType: 'contract_renewal',
        action: 'show_renewal_button',
        entityType: 'contract',
      },
      orderBy: { updatedAt: 'desc' },
      select: { offsetDays: true, offsetDirection: true },
    });
    if (!row || row.offsetDirection !== 'before') return null;
    return row.offsetDays;
  }

  private async hasUpcomingLinked(parentId: string): Promise<boolean> {
    const count = await this.db.linkedContractDetails.count({
      where: { contractDetailId: parentId, ...PENDING_UPCOMING_LINKED },
    });
    return count > 0;
  }

  private async computeCanRenew(input: {
    status: string;
    hasUpcomingLinked: boolean;
    endDate: string | null;
    openRenewal: boolean;
    renewalWindowDays: number | null;
  }): Promise<boolean> {
    if (input.openRenewal) return false;
    if (
      input.hasUpcomingLinked ||
      input.status === CONTRACT_REPOSITORY_STATUS.RENEWAL ||
      input.status === CONTRACT_REPOSITORY_STATUS.UPCOMING
    ) {
      return false;
    }
    if (input.status === CONTRACT_REPOSITORY_STATUS.EXPIRED) return true;
    if (input.status !== CONTRACT_REPOSITORY_STATUS.ACTIVE) return false;
    // No configured / inactive trigger → show renew with no date window.
    if (input.renewalWindowDays == null) return true;
    return isWithinRenewalWindow(input.endDate, input.renewalWindowDays);
  }
}
