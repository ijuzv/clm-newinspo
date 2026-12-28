import type { Prisma, PrismaService } from '@clm/client-database';
import {
  CONTRACT_REPOSITORY_STATUS,
  utcTodayDate,
} from '../contract-management/common/contract-status.js';
import { OPEN_RENEWAL_STATUSES } from '../contract-management/repository/repository.service.js';
import type {
  DashboardContractRowDto,
  DashboardGroupedCountDto,
  DashboardGroupedValueDto,
  DashboardNamedCountDto,
  DashboardNamedValueDto,
  DashboardMonthPointDto,
  DashboardRangeDays,
  DashboardRenewalRowDto,
  DashboardRepositoryDto,
  DashboardRepositoryOverviewDto,
} from './dashboard.dto.js';

export const DASHBOARD_LIST_LIMIT = 8;
export const DASHBOARD_CHART_TOP = 8;

type RepositoryRow = {
  id: string;
  contractName: string;
  status: string;
  createdAt: Date;
  contractEndDate: Date | null;
  budgetValue: { toNumber?: () => number } | number | null;
  submissionRefId: string;
  organisations: { organisationName: string };
  departments: { name: string } | null;
};

export function money(value: RepositoryRow['budgetValue']): number {
  if (value == null) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  return Number(value.toNumber?.() ?? value);
}

function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function topCounts(
  map: Map<string, number>,
  n: number,
): DashboardNamedCountDto[] {
  return [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, n);
}

function topValues(
  map: Map<string, number>,
  n: number,
): DashboardNamedValueDto[] {
  return [...map.entries()]
    .map(([label, value]) => ({ label, value: Math.round(value) }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
    .slice(0, n);
}

/**
 * Pure in-memory snapshot (kept for unit tests / parity).
 * Production overview uses {@link loadRepositorySnapshot} instead.
 */
export function buildRepositorySnapshot(
  rows: RepositoryRow[],
  now: Date,
  rangeStart: Date,
  rangeEnd: Date,
  linkedUpcomingParentIds: string[] = [],
): DashboardRepositoryDto {
  const statusMap = new Map<string, number>();
  const deptMap = new Map<string, number>();
  const vendorValue = new Map<string, number>();
  const vendorCountMap = new Map<string, number>();
  const monthMap = new Map<string, { count: number; value: number }>();
  let totalValue = 0;
  let active = 0;
  let expired = 0;
  const upcomingIds = new Set<string>();

  const endingSoonRows = rows
    .filter((row) => {
      const end = row.contractEndDate;
      return end != null && end >= now && end <= rangeEnd;
    })
    .sort(
      (a, b) =>
        (a.contractEndDate?.getTime() ?? 0) -
        (b.contractEndDate?.getTime() ?? 0),
    )
    .slice(0, DASHBOARD_LIST_LIMIT)
    .map((row) => ({
      id: row.submissionRefId,
      title: row.contractName,
      vendorName: row.organisations.organisationName,
      endDate: row.contractEndDate!.toISOString(),
    }));

  for (const row of rows) {
    const amount = money(row.budgetValue);
    totalValue += amount;
    statusMap.set(row.status, (statusMap.get(row.status) ?? 0) + 1);
    const dept = row.departments?.name?.trim() || 'Unassigned';
    deptMap.set(dept, (deptMap.get(dept) ?? 0) + 1);
    const vendor = row.organisations.organisationName;
    vendorValue.set(vendor, (vendorValue.get(vendor) ?? 0) + amount);
    vendorCountMap.set(vendor, (vendorCountMap.get(vendor) ?? 0) + 1);
    if (row.status === CONTRACT_REPOSITORY_STATUS.ACTIVE) active += 1;
    if (row.status === CONTRACT_REPOSITORY_STATUS.EXPIRED) expired += 1;
    if (
      row.status === CONTRACT_REPOSITORY_STATUS.UPCOMING ||
      row.status === CONTRACT_REPOSITORY_STATUS.RENEWAL
    ) {
      upcomingIds.add(row.id);
    }
    if (row.createdAt >= rangeStart && row.createdAt <= now) {
      const key = monthKey(row.createdAt);
      const bucket = monthMap.get(key) ?? { count: 0, value: 0 };
      bucket.count += 1;
      bucket.value += amount;
      monthMap.set(key, bucket);
    }
  }

  for (const id of linkedUpcomingParentIds) upcomingIds.add(id);
  const upcoming = upcomingIds.size;

  const months: DashboardRepositoryDto['monthly'] = [];
  const cursor = new Date(
    Date.UTC(rangeStart.getUTCFullYear(), rangeStart.getUTCMonth(), 1),
  );
  const endMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );
  while (cursor <= endMonth) {
    const key = monthKey(cursor);
    const bucket = monthMap.get(key) ?? { count: 0, value: 0 };
    months.push({
      month: key,
      count: bucket.count,
      value: Math.round(bucket.value),
    });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  return {
    total: rows.length,
    active,
    expired,
    upcoming,
    endingSoon: endingSoonRows.length,
    totalValue: Math.round(totalValue),
    avgValue: rows.length === 0 ? 0 : Math.round(totalValue / rows.length),
    vendorCount: vendorCountMap.size,
    departmentCount: deptMap.size,
    status: topCounts(statusMap, 12),
    byDepartment: topCounts(deptMap, DASHBOARD_CHART_TOP),
    byVendorCount: topCounts(vendorCountMap, DASHBOARD_CHART_TOP),
    byVendorValue: topValues(vendorValue, DASHBOARD_CHART_TOP),
    monthly: months,
    endingSoonRows,
  };
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Zero-filled `YYYY-MM` buckets from `from` to `to` (inclusive). */
export function buildMonthly(
  rows: { date: Date; value: number }[],
  from: Date,
  to: Date,
): DashboardMonthPointDto[] {
  const totals = new Map<string, { count: number; value: number }>();
  for (const row of rows) {
    const key = monthKey(row.date);
    const bucket = totals.get(key) ?? { count: 0, value: 0 };
    bucket.count += 1;
    bucket.value += row.value;
    totals.set(key, bucket);
  }

  const months: DashboardMonthPointDto[] = [];
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  const endMonth = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 1));
  while (cursor <= endMonth) {
    const key = monthKey(cursor);
    const bucket = totals.get(key) ?? { count: 0, value: 0 };
    months.push({ month: key, count: bucket.count, value: Math.round(bucket.value) });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

const PORTFOLIO_HEALTH_STATUSES = [
  CONTRACT_REPOSITORY_STATUS.ACTIVE,
  CONTRACT_REPOSITORY_STATUS.UPCOMING,
  CONTRACT_REPOSITORY_STATUS.RENEWAL,
  CONTRACT_REPOSITORY_STATUS.SUSPENDED,
  CONTRACT_REPOSITORY_STATUS.AMENDED,
  CONTRACT_REPOSITORY_STATUS.EXPIRED,
];

/** Non-overlapping status slices (ending soon is a separate tile, not a slice). */
export function buildPortfolioHealth(
  status: DashboardNamedCountDto[],
): DashboardNamedCountDto[] {
  return PORTFOLIO_HEALTH_STATUSES.map((label) => ({
    label,
    count: status.find((row) => row.label === label)?.count ?? 0,
  }));
}

function topGrouped<T extends { label: string }>(
  items: T[],
  score: (item: T) => number,
): T[] {
  return [...items]
    .sort((a, b) => score(b) - score(a) || a.label.localeCompare(b.label))
    .slice(0, DASHBOARD_CHART_TOP);
}

const renewalRow = (row: {
  submissionRefId: string;
  contractName: string;
  contractEndDate: Date | null;
  organisations: { organisationName: string };
}): DashboardRenewalRowDto => ({
  id: row.submissionRefId,
  title: row.contractName,
  vendorName: row.organisations.organisationName,
  endDate: row.contractEndDate!.toISOString(),
});

const renewalRowSelect = {
  submissionRefId: true,
  contractName: true,
  contractEndDate: true,
  organisations: { select: { organisationName: true } },
} satisfies Prisma.contractDetailsSelect;

/**
 * Repository overview without loading every contract into memory.
 * Charts use groupBy; lists use take=LIST_LIMIT with a separate count;
 * monthly uses contracts whose start date is inside the selected range.
 */
export async function loadRepositorySnapshot(
  db: PrismaService,
  rangeDays: DashboardRangeDays,
): Promise<{
  repository: DashboardRepositoryOverviewDto;
  recentContracts: DashboardContractRowDto[];
  upcomingRenewals: DashboardRenewalRowDto[];
  upcomingRenewalsCount: number;
}> {
  const today = utcTodayDate();
  const startDate = new Date(today.getTime() - rangeDays * MS_PER_DAY);
  const futureEnd = new Date(today.getTime() + rangeDays * MS_PER_DAY);

  const rootWhere = {
    isActive: true,
    parentContractId: null,
  } satisfies Prisma.contractDetailsWhereInput;
  const endingSoonWhere = {
    ...rootWhere,
    status: CONTRACT_REPOSITORY_STATUS.ACTIVE,
    contractEndDate: { gte: today, lte: futureEnd },
  } satisfies Prisma.contractDetailsWhereInput;
  const renewalWhere = {
    ...endingSoonWhere,
    formSubmissions_formSubmissions_parentContractIdTocontractDetails: {
      none: { isActive: true, status: { in: OPEN_RENEWAL_STATUSES } },
    },
    linkedContractDetails: {
      none: { isActive: true, status: CONTRACT_REPOSITORY_STATUS.UPCOMING },
    },
  } satisfies Prisma.contractDetailsWhereInput;

  const [
    totals,
    statusGroups,
    currencyGroups,
    deptGroups,
    vendorGroups,
    vendorCurrencyGroups,
    linkedUpcomingParents,
    endingSoonCount,
    endingSoonDb,
    renewalCount,
    renewalDb,
    recentDb,
    startedInRange,
  ] = await Promise.all([
    db.contractDetails.aggregate({
      where: rootWhere,
      _count: { _all: true },
      _sum: { budgetValue: true },
    }),
    db.contractDetails.groupBy({
      by: ['status'],
      where: rootWhere,
      _count: { _all: true },
    }),
    db.contractDetails.groupBy({
      by: ['budgetCurrency'],
      where: rootWhere,
      _count: { _all: true },
      _sum: { budgetValue: true },
    }),
    db.contractDetails.groupBy({
      by: ['departmentId'],
      where: rootWhere,
      _count: { _all: true },
    }),
    db.contractDetails.groupBy({
      by: ['vendorId'],
      where: rootWhere,
      _count: { _all: true },
      _sum: { budgetValue: true },
    }),
    db.contractDetails.groupBy({
      by: ['vendorId', 'budgetCurrency'],
      where: rootWhere,
      _sum: { budgetValue: true },
    }),
    db.linkedContractDetails.findMany({
      where: {
        isActive: true,
        status: CONTRACT_REPOSITORY_STATUS.UPCOMING,
        contractDetails: {
          ...rootWhere,
          status: CONTRACT_REPOSITORY_STATUS.ACTIVE,
        },
      },
      select: { contractDetailId: true },
      distinct: ['contractDetailId'],
    }),
    db.contractDetails.count({ where: endingSoonWhere }),
    db.contractDetails.findMany({
      where: endingSoonWhere,
      select: renewalRowSelect,
      orderBy: { contractEndDate: 'asc' },
      take: DASHBOARD_LIST_LIMIT,
    }),
    db.contractDetails.count({ where: renewalWhere }),
    db.contractDetails.findMany({
      where: renewalWhere,
      select: renewalRowSelect,
      orderBy: { contractEndDate: 'asc' },
      take: DASHBOARD_LIST_LIMIT,
    }),
    db.contractDetails.findMany({
      where: rootWhere,
      select: {
        submissionRefId: true,
        contractName: true,
        status: true,
        createdAt: true,
        organisations: { select: { organisationName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: DASHBOARD_LIST_LIMIT,
    }),
    db.contractDetails.findMany({
      where: {
        ...rootWhere,
        contractStartDate: { gte: startDate, lte: today },
      },
      select: { contractStartDate: true, budgetValue: true },
    }),
  ]);

  const deptIds = deptGroups
    .map((row) => row.departmentId)
    .filter((id): id is string => id != null);
  const vendorIds = vendorGroups.map((row) => row.vendorId);

  const [departments, organisations] = await Promise.all([
    deptIds.length === 0
      ? Promise.resolve([] as { id: string; name: string; code: string }[])
      : db.department.findMany({
          where: { id: { in: deptIds } },
          select: { id: true, name: true, code: true },
        }),
    vendorIds.length === 0
      ? Promise.resolve(
          [] as {
            id: string;
            organisationName: string;
            organisationCode: string;
          }[],
        )
      : db.organisations.findMany({
          where: { id: { in: vendorIds } },
          select: { id: true, organisationName: true, organisationCode: true },
        }),
  ]);

  const deptById = new Map(departments.map((row) => [row.id, row]));
  const vendorById = new Map(organisations.map((row) => [row.id, row]));
  const vendorRef = (id: string) => {
    const vendor = vendorById.get(id);
    return {
      id,
      code: vendor?.organisationCode ?? null,
      label: vendor?.organisationName?.trim() || id,
    };
  };

  const statusMap = new Map<string, number>();
  for (const row of statusGroups) statusMap.set(row.status, row._count._all);
  const statusCount = (status: string) => statusMap.get(status) ?? 0;

  const byDepartment: DashboardGroupedCountDto[] = deptGroups.map((row) => {
    const dept = row.departmentId ? deptById.get(row.departmentId) : undefined;
    return {
      id: row.departmentId,
      code: dept?.code ?? null,
      label: dept?.name?.trim() || 'Unassigned',
      count: row._count._all,
    };
  });
  const byVendorCount: DashboardGroupedCountDto[] = vendorGroups.map((row) => ({
    ...vendorRef(row.vendorId),
    count: row._count._all,
  }));
  const byVendorValue: DashboardGroupedValueDto[] = vendorGroups.map((row) => ({
    ...vendorRef(row.vendorId),
    value: Math.round(money(row._sum.budgetValue)),
  }));
  const byVendorValueByCurrency = vendorCurrencyGroups
    .map((row) => ({
      ...vendorRef(row.vendorId),
      currency: row.budgetCurrency,
      value: Math.round(money(row._sum.budgetValue)),
    }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
    .slice(0, DASHBOARD_CHART_TOP);

  const valueByCurrency = currencyGroups
    .map((row) => {
      const sum = money(row._sum.budgetValue);
      const count = row._count._all;
      return {
        currency: row.budgetCurrency,
        total: Math.round(sum),
        avg: count === 0 ? 0 : Math.round(sum / count),
        count,
      };
    })
    .sort((a, b) => b.total - a.total);

  const upcomingIds = new Set(
    linkedUpcomingParents.map((row) => row.contractDetailId),
  );
  const upcoming = statusCount(CONTRACT_REPOSITORY_STATUS.UPCOMING) + upcomingIds.size;

  const startedRows = startedInRange.map((row) => ({
    date: row.contractStartDate!,
    value: money(row.budgetValue),
  }));
  const monthly = buildMonthly(startedRows, startDate, today);

  const total = totals._count._all;
  const totalValueRaw = money(totals._sum.budgetValue);

  const repository: DashboardRepositoryOverviewDto = {
    total,
    active: statusCount(CONTRACT_REPOSITORY_STATUS.ACTIVE),
    expired: statusCount(CONTRACT_REPOSITORY_STATUS.EXPIRED),
    upcoming,
    endingSoon: endingSoonCount,
    totalValue: Math.round(totalValueRaw),
    avgValue: total === 0 ? 0 : Math.round(totalValueRaw / total),
    vendorCount: vendorGroups.length,
    departmentCount: deptIds.length,
    status: topCounts(statusMap, 12),
    byDepartment: topGrouped(byDepartment, (row) => row.count),
    byVendorCount: topGrouped(byVendorCount, (row) => row.count),
    byVendorValue: topGrouped(byVendorValue, (row) => row.value),
    monthly,
    endingSoonRows: endingSoonDb.map(renewalRow),
    suspended: statusCount(CONTRACT_REPOSITORY_STATUS.SUSPENDED),
    amended: statusCount(CONTRACT_REPOSITORY_STATUS.AMENDED),
    renewal: statusCount(CONTRACT_REPOSITORY_STATUS.RENEWAL),
    valueByCurrency,
    byVendorValueByCurrency,
  };

  const recentContracts: DashboardContractRowDto[] = recentDb.map((row) => ({
    id: row.submissionRefId,
    title: row.contractName,
    vendorName: row.organisations.organisationName,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  }));

  return {
    repository,
    recentContracts,
    upcomingRenewals: renewalDb.map(renewalRow),
    upcomingRenewalsCount: renewalCount,
  };
}

