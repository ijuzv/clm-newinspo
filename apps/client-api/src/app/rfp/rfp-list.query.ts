import { BadRequestException } from '@nestjs/common';
import { type PrismaService } from '@clm/client-database';
import {
  RFP_LIST_VIEW_FUNCTION,
  type RfpListViewFunctionName,
} from './detail/constants/tab-types.js';

export type RfpListViewRow = {
  rfpSubmissionId: string;
  rfpNumber: string | null;
  rfpStatus: string | null;
  departmentName: string | null;
  rfpSubmittedBy: string | null;
  rfpSubmittedAt: Date | string | null;
  rfpStartDate: Date | string | null;
  rfpEndDate: Date | string | null;
  budgetCurrency: string | null;
  invitedVendorCount: number | bigint | null;
  rfpName: string | null;
  rfpCategory: string | null;
  rfpType: string | null;
  priority: string | null;
  budgetType: string | null;
  updatedAt: Date | string | null;
  _total: number;
};

type ListViewArgs = {
  email: string;
  departmentName: string | null;
  deadlineFrom: string | null;
  deadlineTo: string | null;
  status: string | null;
  /** Contains match on RFP number, name, department, requester, category. */
  search?: string | null;
  limit: number;
  sqlOffset: number;
};

/**
 * Allowlisted reports.get_rfp_* calls. The function filters, distincts, and
 * pages, and returns "_total" on every row of the page.
 */
export async function queryRfpListView(
  db: PrismaService,
  viewFn: RfpListViewFunctionName,
  args: ListViewArgs,
): Promise<RfpListViewRow[]> {
  const pageNumber = Math.floor(args.sqlOffset / args.limit) + 1;
  const search = args.search ?? null;

  switch (viewFn) {
    case RFP_LIST_VIEW_FUNCTION.MY_REQUEST:
      return db.$queryRaw<RfpListViewRow[]>`
        SELECT s.*
        FROM reports.get_rfp_myrequest(
          ${args.email}::varchar,
          NULL::uuid,
          NULL::int,
          NULL::date,
          NULL::date,
          NULL::varchar,
          NULL::numeric,
          NULL::varchar,
          ${args.departmentName}::varchar,
          NULL::numeric,
          NULL::numeric,
          ${args.deadlineFrom}::date,
          ${args.deadlineTo}::date,
          ${args.status}::varchar,
          ${search}::varchar,
          ${pageNumber}::int,
          ${args.limit}::int
        ) s
      `;

    case RFP_LIST_VIEW_FUNCTION.TEAM_REQUEST:
      return db.$queryRaw<RfpListViewRow[]>`
        SELECT s.*
        FROM reports.get_rfp_teamrequest(
          ${args.email}::varchar,
          NULL::uuid,
          NULL::int,
          NULL::date,
          NULL::date,
          NULL::varchar,
          NULL::numeric,
          NULL::varchar,
          ${args.departmentName}::varchar,
          NULL::numeric,
          NULL::numeric,
          ${args.deadlineFrom}::date,
          ${args.deadlineTo}::date,
          ${args.status}::varchar,
          ${search}::varchar,
          ${pageNumber}::int,
          ${args.limit}::int
        ) s
      `;

    case RFP_LIST_VIEW_FUNCTION.PENDING_APPROVAL:
      return db.$queryRaw<RfpListViewRow[]>`
        SELECT s.*
        FROM reports.get_rfp_pendingrequest(
          ${args.email}::varchar,
          NULL::uuid,
          NULL::int,
          NULL::date,
          NULL::date,
          NULL::varchar,
          NULL::numeric,
          NULL::varchar,
          ${args.departmentName}::varchar,
          NULL::numeric,
          NULL::numeric,
          ${args.deadlineFrom}::date,
          ${args.deadlineTo}::date,
          ${args.status}::varchar,
          ${search}::varchar,
          ${pageNumber}::int,
          ${args.limit}::int
        ) s
      `;

    case RFP_LIST_VIEW_FUNCTION.APPROVED_REQUEST:
      return db.$queryRaw<RfpListViewRow[]>`
        SELECT s.*
        FROM reports.get_rfp_approvedrequest(
          ${args.email}::varchar,
          NULL::uuid,
          NULL::int,
          NULL::date,
          NULL::date,
          NULL::varchar,
          NULL::numeric,
          NULL::varchar,
          ${args.departmentName}::varchar,
          NULL::numeric,
          NULL::numeric,
          ${args.deadlineFrom}::date,
          ${args.deadlineTo}::date,
          ${args.status}::varchar,
          ${search}::varchar,
          ${pageNumber}::int,
          ${args.limit}::int
        ) s
      `;

    default: {
      const _exhaustive: never = viewFn;
      throw new BadRequestException(
        `Unsupported RFP list view: ${_exhaustive}`,
      );
    }
  }
}

export function optionalTrim(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function parseListInt(
  value: string | number | undefined,
  fallback: number,
): number {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n)) {
    throw new BadRequestException('limit and offset must be integers');
  }
  return n;
}

export function optionalDate(value: string | undefined): string | null {
  const trimmed = optionalTrim(value);
  if (!trimmed) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new BadRequestException('Dates must be YYYY-MM-DD');
  }
  return trimmed;
}
