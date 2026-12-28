import type { Prisma, PrismaService } from '@clm/client-database';
import {
  FORM_SUBMISSION_STATUS,
  RFP_STATUS,
  WORKFLOW_SETUP_STATUS,
} from '@clm/workflow';
import { MODULE_VIEW_PERMISSION } from '../notification-templates/notification-templates.service.js';
import { money } from './dashboard-repository.js';
import type {
  DashboardCurrencyAmountDto,
  DashboardNamedCountDto,
} from './dashboard.dto.js';

/** Requests that count as real submissions (not drafts, not rejected). */
export function submittedRequestsInRange(
  rangeStart: Date,
  now: Date,
): Prisma.FormSubmissionWhereInput {
  return {
    isActive: true,
    createdAt: { gte: rangeStart, lte: now },
    status: {
      notIn: [FORM_SUBMISSION_STATUS.DRAFT, FORM_SUBMISSION_STATUS.REJECTED],
    },
  };
}

/** Per-currency totals from a `groupBy(['budgetCurrency'])` result. No conversion. */
export function sumByCurrency(
  groups: {
    budgetCurrency: string | null;
    _sum: { budgetValue: Parameters<typeof money>[0] };
    _count: { _all: number };
  }[],
): DashboardCurrencyAmountDto[] {
  return groups
    .map((row) => ({
      currency: row.budgetCurrency,
      amount: Math.round(money(row._sum.budgetValue)),
      count: row._count._all,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export async function loadBudgetByCurrency(
  db: PrismaService,
  where: Prisma.FormSubmissionWhereInput,
): Promise<DashboardCurrencyAmountDto[]> {
  const groups = await db.formSubmission.groupBy({
    by: ['budgetCurrency'],
    where,
    _sum: { budgetValue: true },
    _count: { _all: true },
  });
  return sumByCurrency(groups);
}

/** Same scope as the notification templates list default view (active, user's viewable modules). */
async function countNotificationTemplates(
  db: PrismaService,
  permissions: string[],
): Promise<number> {
  const granted = new Set(permissions);
  const codes = Object.entries(MODULE_VIEW_PERMISSION)
    .filter(([, perm]) => granted.has(perm))
    .map(([code]) => code);
  if (!codes.length) return 0;
  const modules = await db.module.findMany({
    where: { code: { in: codes }, isActive: true },
    select: { id: true },
  });
  if (!modules.length) return 0;
  return db.notificationTemplates.count({
    where: {
      isActive: true,
      notificationTemplateTypes: {
        moduleId: { in: modules.map((row) => row.id) },
      },
    },
  });
}

export async function loadAdminCounts(
  db: PrismaService,
  permissions: string[],
) {
  const [
    users,
    departments,
    publishedForms,
    publishedWorkflows,
    notificationTemplates,
    connectors,
  ] = await Promise.all([
    db.userProfile.count({
      where: { isActive: true, userAccountType: 'internal' },
    }),
    db.department.count({ where: { isActive: true } }),
    db.formTemplate.count({ where: { isActive: true, status: 'published' } }),
    db.workflowSetups.count({
      where: { isActive: true, status: WORKFLOW_SETUP_STATUS.PUBLISHED },
    }),
    countNotificationTemplates(db, permissions),
    db.connector.count({ where: { isActive: true } }),
  ]);
  return {
    users,
    departments,
    publishedForms,
    publishedWorkflows,
    notificationTemplates,
    connectors,
  };
}

/** Each module's own records in the range window. Date-only columns use date bounds. */
export async function loadActivityByFeature(
  db: PrismaService,
  range: { start: Date; now: Date; startDate: Date; today: Date },
): Promise<DashboardNamedCountDto[]> {
  const createdInRange = { gte: range.start, lte: range.now };
  const dateInRange = { gte: range.startDate, lte: range.today };

  const [contracts, repository, rfp, proposals, vendors] = await Promise.all([
    db.formSubmission.count({
      where: {
        isActive: true,
        createdAt: createdInRange,
        status: { not: FORM_SUBMISSION_STATUS.DRAFT },
      },
    }),
    db.contractDetails.count({
      where: {
        isActive: true,
        parentContractId: null,
        contractStartDate: dateInRange,
      },
    }),
    db.rfpSubmissions.count({
      where: {
        isActive: true,
        createdAt: createdInRange,
        rfpStatus: { not: RFP_STATUS.DRAFT },
      },
    }),
    db.proposalSubmissions.count({
      where: { isActive: true, submittedDate: dateInRange },
    }),
    db.organisations.count({ where: { createdAt: createdInRange } }),
  ]);

  return [
    { label: 'contracts', count: contracts },
    { label: 'repository', count: repository },
    { label: 'rfp', count: rfp },
    { label: 'proposals', count: proposals },
    { label: 'vendors', count: vendors },
  ];
}
