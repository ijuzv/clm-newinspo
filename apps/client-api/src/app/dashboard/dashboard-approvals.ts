import type { Prisma, PrismaService } from '@clm/client-database';
import {
  FORM_SUBMISSION_STATUS,
  RFP_STATUS,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import { DASHBOARD_LIST_LIMIT } from './dashboard-repository.js';
import type {
  DashboardActivityItemDto,
  DashboardApprovalsDto,
  DashboardNamedCountDto,
} from './dashboard.dto.js';

/** Contract approval rows only (no RFP publish, no proposal evaluation). */
export const CONTRACT_APPROVAL_WHERE = {
  isActive: true,
  submissionId: { not: null },
  isProposalEvaluation: false,
} satisfies Prisma.submissionApprovalsWhereInput;

/** RFP publish approval rows only. */
const RFP_APPROVAL_WHERE = {
  isActive: true,
  rfpSubmissionId: { not: null },
  isProposalEvaluation: false,
} satisfies Prisma.submissionApprovalsWhereInput;

const LIVE_CONTRACT_REQUEST_STATUSES: string[] = [
  FORM_SUBMISSION_STATUS.SUBMITTED,
  FORM_SUBMISSION_STATUS.PENDING,
  FORM_SUBMISSION_STATUS.REVIEW,
];

/** Statuses that represent a real approver action (not waiting / not reached). */
const APPROVAL_OUTCOME_STATUSES: string[] = [
  SUBMISSION_APPROVAL_STATUS.APPROVED,
  SUBMISSION_APPROVAL_STATUS.REJECT,
  SUBMISSION_APPROVAL_STATUS.REFER_BACK,
  SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
];

/**
 * Pending approver rows per module whose parent request is still live.
 * `slaExceedsAt` is only stamped on rows that became pending, so counting rows is exact.
 */
export async function countModuleApprovals(
  db: PrismaService,
  now: Date,
): Promise<DashboardApprovalsDto> {
  const contractPending = {
    ...CONTRACT_APPROVAL_WHERE,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
    formSubmissions: {
      isActive: true,
      status: { in: LIVE_CONTRACT_REQUEST_STATUSES },
    },
  } satisfies Prisma.submissionApprovalsWhereInput;
  const rfpPending = {
    ...RFP_APPROVAL_WHERE,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
    rfpSubmissions: {
      isActive: true,
      rfpStatus: RFP_STATUS.PENDING_APPROVAL,
    },
  } satisfies Prisma.submissionApprovalsWhereInput;

  const [contractsPending, contractsSla, rfpPendingCount, rfpSla] =
    await Promise.all([
      db.submissionApprovals.count({ where: contractPending }),
      db.submissionApprovals.count({
        where: { ...contractPending, slaExceedsAt: { lte: now } },
      }),
      db.submissionApprovals.count({ where: rfpPending }),
      db.submissionApprovals.count({
        where: { ...rfpPending, slaExceedsAt: { lte: now } },
      }),
    ]);

  return {
    contracts: { pending: contractsPending, slaOverdue: contractsSla },
    rfp: { pending: rfpPendingCount, slaOverdue: rfpSla },
  };
}

export type LevelApprovalRow = {
  submissionId: string | null;
  levelOrder: number;
  createdAt: Date;
  actionAt: Date | null;
  approvalStatus: string;
  workflowLevels: {
    levelOrder: number;
    roles: { name: string } | null;
  };
};

export type LevelStartedApprovalRow = Omit<LevelApprovalRow, 'submissionId'>;

/**
 * All levels are created at submit time, so `createdAt` is the submit time for every level.
 * A level really starts when the earlier levels of the same submission last acted.
 * Returned rows carry that start in `createdAt` so `aggregateBottlenecks` stays unchanged.
 */
export function withLevelStart(
  rows: LevelApprovalRow[],
): LevelStartedApprovalRow[] {
  const bySubmission = new Map<string, LevelApprovalRow[]>();
  for (const row of rows) {
    if (!row.submissionId) continue;
    const list = bySubmission.get(row.submissionId) ?? [];
    list.push(row);
    bySubmission.set(row.submissionId, list);
  }

  return rows.map(({ submissionId, ...row }) => {
    let start = row.createdAt;
    for (const prev of bySubmission.get(submissionId ?? '') ?? []) {
      if (
        prev.levelOrder < row.levelOrder &&
        prev.actionAt &&
        prev.actionAt > start
      ) {
        start = prev.actionAt;
      }
    }
    return { ...row, createdAt: start };
  });
}

/**
 * Contract approver rows for submissions created in range, excluding levels not reached yet.
 * ponytail: in-memory per range (same row volume as before); upgrade path is a SQL window query.
 */
export async function loadBottleneckRows(
  db: PrismaService,
  rangeStart: Date,
  now: Date,
): Promise<LevelStartedApprovalRow[]> {
  const rows = await db.submissionApprovals.findMany({
    where: {
      ...CONTRACT_APPROVAL_WHERE,
      createdAt: { gte: rangeStart, lte: now },
      approvalStatus: { not: SUBMISSION_APPROVAL_STATUS.UPCOMING },
    },
    select: {
      submissionId: true,
      levelOrder: true,
      createdAt: true,
      actionAt: true,
      approvalStatus: true,
      workflowLevels: {
        select: {
          levelOrder: true,
          roles: { select: { name: true } },
        },
      },
    },
  });
  return withLevelStart(rows);
}

/** Contract approver outcomes acted on in range. */
export async function loadApprovalOutcomes(
  db: PrismaService,
  rangeStart: Date,
  now: Date,
): Promise<DashboardNamedCountDto[]> {
  const groups = await db.submissionApprovals.groupBy({
    by: ['approvalStatus'],
    where: {
      ...CONTRACT_APPROVAL_WHERE,
      approvalStatus: { in: APPROVAL_OUTCOME_STATUSES },
      actionAt: { gte: rangeStart, lte: now },
    },
    _count: { _all: true },
  });
  return groups
    .map((row) => ({ label: row.approvalStatus, count: row._count._all }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** Real contract approver actions in range, newest first. */
export async function loadRecentApprovalActivity(
  db: PrismaService,
  rangeStart: Date,
  now: Date,
): Promise<DashboardActivityItemDto[]> {
  const rows = await db.submissionApprovals.findMany({
    where: {
      ...CONTRACT_APPROVAL_WHERE,
      approvalStatus: { in: APPROVAL_OUTCOME_STATUSES },
      actionAt: { gte: rangeStart, lte: now },
    },
    select: {
      id: true,
      approvalStatus: true,
      actionAt: true,
      formSubmissions: {
        select: { formTemplate: { select: { title: true } } },
      },
      workflowLevels: {
        select: {
          levelOrder: true,
          roles: { select: { name: true } },
        },
      },
    },
    orderBy: { actionAt: 'desc' },
    take: DASHBOARD_LIST_LIMIT,
  });

  return rows
    .filter((row) => row.actionAt && row.formSubmissions?.formTemplate)
    .map((row) => ({
      id: row.id,
      type: `approval_${row.approvalStatus}`,
      title: `${row.formSubmissions!.formTemplate.title} · ${
        row.workflowLevels.roles?.name ??
        `Level ${row.workflowLevels.levelOrder}`
      }`,
      at: row.actionAt!.toISOString(),
    }));
}

/**
 * Requests submitted in range, newest first. FormSubmission has no submitted-at column;
 * approval rows are created at submit, so their earliest `createdAt` is the submit time.
 */
export async function loadRecentSubmissionActivity(
  db: PrismaService,
  rangeStart: Date,
  now: Date,
): Promise<DashboardActivityItemDto[]> {
  const groups = await db.submissionApprovals.groupBy({
    by: ['submissionId'],
    where: CONTRACT_APPROVAL_WHERE,
    _min: { createdAt: true },
    having: { createdAt: { _min: { gte: rangeStart, lte: now } } },
    orderBy: { _min: { createdAt: 'desc' } },
    take: DASHBOARD_LIST_LIMIT,
  });

  const submittedAt = new Map<string, Date>();
  for (const group of groups) {
    if (group.submissionId && group._min.createdAt) {
      submittedAt.set(group.submissionId, group._min.createdAt);
    }
  }
  if (submittedAt.size === 0) return [];

  const submissions = await db.formSubmission.findMany({
    where: {
      id: { in: [...submittedAt.keys()] },
      isActive: true,
      status: { not: FORM_SUBMISSION_STATUS.DRAFT },
    },
    select: { id: true, formTemplate: { select: { title: true } } },
  });

  return submissions
    .filter((row) => row.formTemplate)
    .map((row) => ({
      id: row.id,
      type: 'contract_created',
      title: row.formTemplate.title,
      at: submittedAt.get(row.id)!.toISOString(),
    }));
}
