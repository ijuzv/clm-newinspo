import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { FORM_SUBMISSION_STATUS, PROPOSAL_STATUS } from '@clm/workflow';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ActorPermissionsService } from '../common/actor-permissions.service.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import {
  CONTRACT_REPOSITORY_STATUS,
  utcTodayDate,
} from '../contract-management/common/contract-status.js';
import {
  LIST_VIEW_FUNCTION,
  type ListViewFunctionName,
} from '../form-detail/constants/tab-types.js';
import {
  RFP_DETAIL_TAB_TYPES,
  RFP_LIST_VIEW_FUNCTION,
  type RfpListViewFunctionName,
} from '../rfp/detail/constants/tab-types.js';
import { queryRfpListView } from '../rfp/rfp-list.query.js';
import { resolveActorProfileId } from '../user-management/common/actor.js';
import {
  countModuleApprovals,
  loadApprovalOutcomes,
  loadBottleneckRows,
  loadRecentApprovalActivity,
  loadRecentSubmissionActivity,
} from './dashboard-approvals.js';
import {
  loadActivityByFeature,
  loadAdminCounts,
  loadBudgetByCurrency,
  submittedRequestsInRange,
} from './dashboard-counts.js';
import {
  buildPortfolioHealth,
  DASHBOARD_LIST_LIMIT,
  loadRepositorySnapshot,
} from './dashboard-repository.js';
import type {
  DashboardBottleneckDto,
  DashboardNamedCountDto,
  DashboardOverviewDto,
  DashboardRangeDays,
  DashboardSummaryDto,
} from './dashboard.dto.js';

export { buildRepositorySnapshot } from './dashboard-repository.js';

const EMPTY_COUNTS: DashboardNamedCountDto[] = [];

type ContractLifecycleTab = {
  label: string;
  tabPerm: string;
  viewFn: ListViewFunctionName;
};

type RfpManagementTab = {
  label: string;
  tabPerm: string;
  viewFn: RfpListViewFunctionName;
};

const CONTRACT_LIFECYCLE_TABS: ContractLifecycleTab[] = [
  {
    label: 'My Request',
    tabPerm: PERMISSIONS.VIEW_CONTRACT_MY_REQUEST_TAB,
    viewFn: LIST_VIEW_FUNCTION.MY_REQUEST_SUMMARY,
  },
  {
    label: 'Team Request',
    tabPerm: PERMISSIONS.VIEW_CONTRACT_TEAM_REQUEST_TAB,
    viewFn: LIST_VIEW_FUNCTION.TEAM_REQUEST_SUMMARY,
  },
  {
    label: 'Pending Approvals',
    tabPerm: PERMISSIONS.VIEW_CONTRACT_APPROVE_LIST_TAB,
    viewFn: LIST_VIEW_FUNCTION.PENDING_APPROVAL,
  },
  {
    label: 'E-sign in progress',
    tabPerm: PERMISSIONS.VIEW_CONTRACT_ESIGN_INITIATED_TAB,
    viewFn: LIST_VIEW_FUNCTION.ESIGN_INITIATED,
  },
  {
    label: 'My Approved List',
    tabPerm: PERMISSIONS.VIEW_CONTRACT_APPROVED_LIST_TAB,
    viewFn: LIST_VIEW_FUNCTION.APPROVED_REQUEST_SUMMARY,
  },
];

const RFP_MANAGEMENT_TABS: RfpManagementTab[] = [
  {
    label: 'My Request',
    tabPerm: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
    viewFn: RFP_LIST_VIEW_FUNCTION.MY_REQUEST,
  },
  {
    label: 'Team Request',
    tabPerm: RFP_DETAIL_TAB_TYPES.TEAM_REQUEST,
    viewFn: RFP_LIST_VIEW_FUNCTION.TEAM_REQUEST,
  },
  {
    label: 'Pending Approvals',
    tabPerm: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
    viewFn: RFP_LIST_VIEW_FUNCTION.PENDING_APPROVAL,
  },
  {
    label: 'My Approved List',
    tabPerm: RFP_DETAIL_TAB_TYPES.APPROVED_LIST,
    viewFn: RFP_LIST_VIEW_FUNCTION.APPROVED_REQUEST,
  },
];

const ALLOWED_DAYS = new Set<DashboardRangeDays>([7, 30, 90, 365]);
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Synthetic contract end date: createdAt + 365 days (demo until real dates exist). */
export function syntheticEndDate(createdAt: Date): Date {
  const end = new Date(createdAt);
  end.setUTCDate(end.getUTCDate() + 365);
  return end;
}

export function parseRangeDays(raw: string | undefined): DashboardRangeDays {
  const n = Number(raw ?? 30);
  if (ALLOWED_DAYS.has(n as DashboardRangeDays)) {
    return n as DashboardRangeDays;
  }
  return 30;
}

type BottleneckApprovalRow = {
  createdAt: Date;
  actionAt: Date | null;
  approvalStatus: string;
  workflowLevels: {
    levelOrder: number;
    roles: { name: string } | null;
  };
};

/**
 * Avg dwell days per approver role.
 * Groups by role name (not levelOrder) so renamed/replaced steps with the
 * same role still aggregate together.
 */
export function aggregateBottlenecks(
  rows: BottleneckApprovalRow[],
  now: Date,
): DashboardBottleneckDto[] {
  const buckets = new Map<
    string,
    {
      levelLabel: string;
      totalDays: number;
      count: number;
      levelOrder: number;
    }
  >();

  for (const row of rows) {
    const end = row.actionAt ?? now;
    const days = Math.max(
      0,
      (end.getTime() - row.createdAt.getTime()) / MS_PER_DAY,
    );
    const order = row.workflowLevels.levelOrder;
    const label =
      row.workflowLevels.roles?.name?.trim() ||
      (order > 0 ? `Level ${order}` : 'Unknown level');
    const key = label.toLowerCase();
    const bucket = buckets.get(key) ?? {
      levelLabel: label,
      totalDays: 0,
      count: 0,
      levelOrder: order > 0 ? order : Number.MAX_SAFE_INTEGER,
    };
    bucket.totalDays += days;
    bucket.count += 1;
    if (order > 0 && order < bucket.levelOrder) {
      bucket.levelOrder = order;
    }
    buckets.set(key, bucket);
  }

  return [...buckets.values()]
    .map((bucket) => ({
      levelOrder:
        bucket.levelOrder === Number.MAX_SAFE_INTEGER ? 0 : bucket.levelOrder,
      levelLabel: bucket.levelLabel,
      avgDays:
        bucket.count === 0
          ? 0
          : Math.round((bucket.totalDays / bucket.count) * 10) / 10,
      count: bucket.count,
    }))
    .sort(
      (a, b) =>
        b.avgDays - a.avgDays || a.levelLabel.localeCompare(b.levelLabel),
    );
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly db: PrismaService,
    private readonly actorPermissions: ActorPermissionsService,
  ) {}

  async getSummary(session: UserSession): Promise<DashboardSummaryDto> {
    const email = session.user.email?.trim();
    if (!email) {
      throw new BadRequestException('Session email is required');
    }

    const profileId = await resolveActorProfileId(this.db, session);
    const { permissions } =
      await this.actorPermissions.resolveForProfile(profileId);
    const can = (code: string) => permissions.includes(code);

    const [
      contracts_lifecycle,
      repository,
      rfp_management,
      proposal_management,
    ] = await Promise.all([
      can(PERMISSIONS.VIEW_CONTRACT_PAGE)
        ? this.countContractLifecycle(email, can)
        : Promise.resolve(EMPTY_COUNTS),
      can(PERMISSIONS.VIEW_CONTRACT_REPOSITORY_PAGE)
        ? this.countRepositoryStatuses()
        : Promise.resolve(EMPTY_COUNTS),
      can(PERMISSIONS.VIEW_RFP_PAGE)
        ? this.countRfpManagement(email, can)
        : Promise.resolve(EMPTY_COUNTS),
      can(PERMISSIONS.VIEW_PROPOSALS_PAGE)
        ? this.countProposalInsights()
        : Promise.resolve(EMPTY_COUNTS),
    ]);

    return {
      contracts_lifecycle,
      repository,
      rfp_management,
      proposal_management,
    };
  }

  async getOverview(
    session: UserSession,
    daysRaw?: string,
  ): Promise<DashboardOverviewDto> {
    const rangeDays = parseRangeDays(daysRaw);
    const profileId = await resolveActorProfileId(this.db, session);
    const { permissions } =
      await this.actorPermissions.resolveForProfile(profileId);
    const now = new Date();
    const rangeStart = new Date(now.getTime() - rangeDays * MS_PER_DAY);
    const today = utcTodayDate();
    const submittedWhere = submittedRequestsInRange(rangeStart, now);

    const [
      totalVendors,
      approvals,
      submissionsInRange,
      bottleneckRows,
      approvalOutcomes,
      recentApprovals,
      recentSubmissions,
      repositoryBundle,
      submissionStatusRows,
      budgetAgg,
      budgetInRangeByCurrency,
      adminCounts,
      activityByFeature,
    ] = await Promise.all([
      this.db.organisations.count({ where: { isActive: true } }),
      countModuleApprovals(this.db, now),
      this.db.formSubmission.count({ where: submittedWhere }),
      loadBottleneckRows(this.db, rangeStart, now),
      loadApprovalOutcomes(this.db, rangeStart, now),
      loadRecentApprovalActivity(this.db, rangeStart, now),
      loadRecentSubmissionActivity(this.db, rangeStart, now),
      loadRepositorySnapshot(this.db, rangeDays),
      this.db.formSubmission.groupBy({
        by: ['status'],
        where: { isActive: true, createdAt: { gte: rangeStart, lte: now } },
        _count: { _all: true },
      }),
      this.db.formSubmission.aggregate({
        where: submittedWhere,
        _sum: { budgetValue: true },
      }),
      loadBudgetByCurrency(this.db, submittedWhere),
      loadAdminCounts(this.db, permissions),
      loadActivityByFeature(this.db, {
        start: rangeStart,
        now,
        startDate: new Date(today.getTime() - rangeDays * MS_PER_DAY),
        today,
      }),
    ]);

    const { repository, recentContracts, upcomingRenewals } = repositoryBundle;
    const pendingApprovals =
      approvals.contracts.pending + approvals.rfp.pending;
    const slaOverdue =
      approvals.contracts.slaOverdue + approvals.rfp.slaOverdue;

    const statusCount = (status: string) =>
      submissionStatusRows.find((row) => row.status === status)?._count._all ??
      0;
    const drafts = statusCount(FORM_SUBMISSION_STATUS.DRAFT);
    const inFlight =
      statusCount(FORM_SUBMISSION_STATUS.SUBMITTED) +
      statusCount(FORM_SUBMISSION_STATUS.PENDING) +
      statusCount(FORM_SUBMISSION_STATUS.REVIEW);
    const referback = statusCount(FORM_SUBMISSION_STATUS.REFERBACK);
    const esignInitiated = statusCount(FORM_SUBMISSION_STATUS.ESIGN_INITIATED);
    const executed =
      statusCount(FORM_SUBMISSION_STATUS.EXECUTED) +
      statusCount(FORM_SUBMISSION_STATUS.COMPLETED);
    const rejected = statusCount(FORM_SUBMISSION_STATUS.REJECTED);

    const statusDistribution = submissionStatusRows
      .map((row) => ({ status: row.status, count: row._count._all }))
      .sort((a, b) => b.count - a.count || a.status.localeCompare(b.status));

    const bottlenecks = aggregateBottlenecks(bottleneckRows, now);

    const recentActivity = [...recentApprovals, ...recentSubmissions]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, DASHBOARD_LIST_LIMIT);

    return {
      rangeDays,
      kpis: {
        totalVendors,
        pendingApprovals,
        expiringContracts: repository.endingSoon,
        drafts,
        inFlight,
        referback,
        esignInitiated,
        executed,
        rejected,
        submissionsInRange,
        repositoryContracts: repository.total,
        slaOverdue,
        contractsSlaOverdue: approvals.contracts.slaOverdue,
        rfpSlaOverdue: approvals.rfp.slaOverdue,
        ...adminCounts,
        budgetInRange: Number(budgetAgg._sum.budgetValue ?? 0),
        budgetInRangeByCurrency,
        upcomingRenewals: repositoryBundle.upcomingRenewalsCount,
      },
      statusDistribution,
      bottlenecks,
      recentActivity,
      upcomingRenewals,
      recentContracts,
      repository,
      lifecycle: { approvalOutcomes },
      overall: {
        mix: [
          { label: 'active', count: repository.active },
          { label: 'inFlight', count: inFlight },
          { label: 'pending', count: pendingApprovals },
          { label: 'expiring', count: repository.endingSoon },
          { label: 'expired', count: repository.expired },
          { label: 'drafts', count: drafts },
          { label: 'executed', count: executed },
        ].filter((row) => row.count > 0),
        byFeature: [
          { label: 'repository', count: repository.total },
          { label: 'lifecycle', count: inFlight + pendingApprovals },
          { label: 'vendors', count: totalVendors },
          { label: 'submissions', count: submissionsInRange },
        ],
        portfolioHealth: buildPortfolioHealth(repository.status),
        activityByFeature,
      },
    };
  }

  private async countContractLifecycle(
    email: string,
    can: (code: string) => boolean,
  ): Promise<DashboardNamedCountDto[]> {
    return Promise.all(
      CONTRACT_LIFECYCLE_TABS.map(async ({ label, tabPerm, viewFn }) => {
        if (!can(tabPerm)) return { label, count: 0 };
        const count = await this.countContractListView(viewFn, email);
        return { label, count };
      }),
    );
  }

  private async countRfpManagement(
    email: string,
    can: (code: string) => boolean,
  ): Promise<DashboardNamedCountDto[]> {
    return Promise.all(
      RFP_MANAGEMENT_TABS.map(async ({ label, tabPerm, viewFn }) => {
        if (!can(tabPerm)) return { label, count: 0 };
        const rows = await queryRfpListView(this.db, viewFn, {
          email,
          departmentName: null,
          deadlineFrom: null,
          deadlineTo: null,
          status: null,
          limit: 1,
          sqlOffset: 0,
        });
        return { label, count: rows[0]?._total ?? 0 };
      }),
    );
  }

  private async countRepositoryStatuses(): Promise<DashboardNamedCountDto[]> {
    const rootWhere = { isActive: true as const, parentContractId: null };

    const [total, statusGroups, upcomingRows, linkedUpcomingParents] =
      await Promise.all([
        this.db.contractDetails.count({ where: rootWhere }),
        this.db.contractDetails.groupBy({
          by: ['status'],
          where: rootWhere,
          _count: { _all: true },
        }),
        this.db.contractDetails.findMany({
          where: {
            ...rootWhere,
            status: {
              in: [
                CONTRACT_REPOSITORY_STATUS.UPCOMING,
                CONTRACT_REPOSITORY_STATUS.RENEWAL,
              ],
            },
          },
          select: { id: true },
        }),
        this.db.linkedContractDetails.findMany({
          where: {
            isActive: true,
            status: CONTRACT_REPOSITORY_STATUS.UPCOMING,
          },
          select: { contractDetailId: true },
        }),
      ]);

    const byStatus = new Map<string, number>();
    for (const row of statusGroups) {
      byStatus.set(row.status, row._count._all);
    }

    const upcomingIds = new Set(upcomingRows.map((row) => row.id));
    for (const row of linkedUpcomingParents) {
      upcomingIds.add(row.contractDetailId);
    }

    return [
      { label: 'total', count: total },
      {
        label: 'active',
        count: byStatus.get(CONTRACT_REPOSITORY_STATUS.ACTIVE) ?? 0,
      },
      {
        label: 'expired',
        count: byStatus.get(CONTRACT_REPOSITORY_STATUS.EXPIRED) ?? 0,
      },
      {
        label: 'suspended',
        count: byStatus.get(CONTRACT_REPOSITORY_STATUS.SUSPENDED) ?? 0,
      },
      {
        label: 'amended',
        count: byStatus.get(CONTRACT_REPOSITORY_STATUS.AMENDED) ?? 0,
      },
      { label: 'upcoming', count: upcomingIds.size },
    ];
  }

  private async countProposalInsights(): Promise<DashboardNamedCountDto[]> {
    const base = {
      isActive: true as const,
      status: { not: PROPOSAL_STATUS.OPEN },
    };
    const [total, draft, submitted] = await Promise.all([
      this.db.proposalSubmissions.count({ where: base }),
      this.db.proposalSubmissions.count({
        where: { ...base, status: PROPOSAL_STATUS.DRAFT },
      }),
      this.db.proposalSubmissions.count({
        where: { ...base, status: PROPOSAL_STATUS.SUBMITTED },
      }),
    ]);
    return [
      { label: 'total', count: total },
      { label: 'draft', count: draft },
      { label: 'submitted', count: submitted },
    ];
  }

  /** Count-only: page 1 size 1, read the function's full-match "_total". */
  private async countContractListView(
    viewFn: ListViewFunctionName,
    email: string,
  ): Promise<number> {
    type TotalRow = { _total: number };
    let rows: TotalRow[];

    switch (viewFn) {
      case LIST_VIEW_FUNCTION.MY_REQUEST_SUMMARY:
        rows = await this.db.$queryRaw<TotalRow[]>`
          SELECT s."_total"
          FROM reports.get_my_request_submissions_summary_by_email(
            ${email}::varchar,
            NULL::uuid,
            NULL::int,
            NULL::date,
            NULL::date,
            NULL::varchar,
            NULL::numeric,
            NULL::varchar,
            NULL::varchar,
            NULL::numeric,
            NULL::numeric,
            1::int,
            1::int
          ) s
        `;
        break;
      case LIST_VIEW_FUNCTION.PENDING_APPROVAL:
        rows = await this.db.$queryRaw<TotalRow[]>`
          SELECT s."_total"
          FROM reports.get_pending_approval_submissions_by_email(
            ${email}::varchar,
            NULL::uuid,
            NULL::int,
            NULL::date,
            NULL::date,
            NULL::varchar,
            NULL::numeric,
            NULL::varchar,
            NULL::varchar,
            NULL::numeric,
            NULL::numeric,
            1::int,
            1::int
          ) s
        `;
        break;
      case LIST_VIEW_FUNCTION.TEAM_REQUEST_SUMMARY:
        rows = await this.db.$queryRaw<TotalRow[]>`
          SELECT s."_total"
          FROM reports.get_team_request_submissions_summary_by_email(
            ${email}::varchar,
            NULL::uuid,
            NULL::int,
            NULL::date,
            NULL::date,
            NULL::varchar,
            NULL::numeric,
            NULL::varchar,
            NULL::varchar,
            NULL::numeric,
            NULL::numeric,
            1::int,
            1::int
          ) s
        `;
        break;
      case LIST_VIEW_FUNCTION.APPROVED_REQUEST_SUMMARY:
        rows = await this.db.$queryRaw<TotalRow[]>`
          SELECT s."_total"
          FROM reports.get_approved_request_submissions_summary_by_email(
            ${email}::varchar,
            NULL::uuid,
            NULL::int,
            NULL::date,
            NULL::date,
            NULL::varchar,
            NULL::numeric,
            NULL::varchar,
            NULL::varchar,
            NULL::numeric,
            NULL::numeric,
            1::int,
            1::int
          ) s
        `;
        break;
      case LIST_VIEW_FUNCTION.ESIGN_INITIATED:
        rows = await this.db.$queryRaw<TotalRow[]>`
          SELECT s."_total"
          FROM reports.get_esign_initiated_submissions_summary_by_email(
            ${email}::varchar,
            NULL::date,
            NULL::date,
            NULL::varchar,
            NULL::numeric,
            NULL::varchar,
            NULL::varchar,
            NULL::numeric,
            NULL::numeric,
            1::int,
            1::int
          ) s
        `;
        break;
      default: {
        const _exhaustive: never = viewFn;
        throw new BadRequestException(`Unsupported list view: ${_exhaustive}`);
      }
    }

    return rows[0]?._total ?? 0;
  }
}
