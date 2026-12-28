import type { Prisma } from '@clm/client-database';
import {
  CONTRACT_COPY_ALLOWLIST,
  CONTRACT_REPOSITORY_STATUS,
  isEndDatePast,
  isStartDateTodayOrPast,
  type ContractRepositoryStatus,
} from './contract-status.js';

export type LinkedSnapshot = {
  contractName: string;
  contractCode: string;
  submissionRefId: string;
  vendorId: string;
  formSubmissionCode: string | null;
  budgetCurrency: string | null;
  budgetValue: Prisma.Decimal | number | null;
  contractStartDate: Date | null;
  contractEndDate: Date | null;
  departmentId: string | null;
  requestorName: string | null;
  requestorEmail: string | null;
  status?: string;
  createdBy?: string | null;
  updatedBy?: string | null;
};

/** Allowlist fields for parent ← linked copy (excludes contractCode). */
export function buildParentCopyFromLinked(
  linked: LinkedSnapshot,
): Prisma.contractDetailsUncheckedUpdateInput {
  const data: Prisma.contractDetailsUncheckedUpdateInput = {
    updatedAt: new Date(),
  };
  for (const key of CONTRACT_COPY_ALLOWLIST) {
    (data as Record<string, unknown>)[key] = linked[key];
  }
  if (isEndDatePast(linked.contractEndDate)) {
    data.status = CONTRACT_REPOSITORY_STATUS.EXPIRED;
  } else {
    data.status = CONTRACT_REPOSITORY_STATUS.ACTIVE;
  }
  return data;
}

export function resolveUpcomingFlag(start: Date | null | undefined): boolean {
  return !isStartDateTodayOrPast(start);
}

/** New promote / renewal linked: future start → upcoming, else active or expired. */
export function resolveLifecycleFromDates(
  start: Date | null | undefined,
  end: Date | null | undefined,
): ContractRepositoryStatus {
  if (resolveUpcomingFlag(start)) return CONTRACT_REPOSITORY_STATUS.UPCOMING;
  if (isEndDatePast(end)) return CONTRACT_REPOSITORY_STATUS.EXPIRED;
  return CONTRACT_REPOSITORY_STATUS.ACTIVE;
}

/** Amend: ignore start date, take effect immediately. */
export function resolveImmediateLifecycle(
  end: Date | null | undefined,
): ContractRepositoryStatus {
  return isEndDatePast(end)
    ? CONTRACT_REPOSITORY_STATUS.EXPIRED
    : CONTRACT_REPOSITORY_STATUS.ACTIVE;
}

const isSelfCheck =
  typeof process !== 'undefined' &&
  /contract-copy\.(ts|js)$/.test(process.argv[1]?.replace(/\\/g, '/') ?? '');

if (isSelfCheck) {
  const assert = (cond: boolean, msg: string): void => {
    if (!cond) throw new Error(msg);
  };
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const future = new Date(today.getTime() + 3 * 24 * 60 * 60 * 1000);
  const past = new Date(today.getTime() - 3 * 24 * 60 * 60 * 1000);
  assert(
    resolveLifecycleFromDates(future, future) ===
      CONTRACT_REPOSITORY_STATUS.UPCOMING,
    'future start is upcoming',
  );
  assert(
    resolveLifecycleFromDates(today, future) ===
      CONTRACT_REPOSITORY_STATUS.ACTIVE,
    'today start is active',
  );
  assert(
    resolveLifecycleFromDates(past, past) ===
      CONTRACT_REPOSITORY_STATUS.EXPIRED,
    'past end is expired',
  );
  assert(
    resolveImmediateLifecycle(future) === CONTRACT_REPOSITORY_STATUS.ACTIVE,
    'amend ignores future start',
  );
  assert(
    resolveImmediateLifecycle(past) === CONTRACT_REPOSITORY_STATUS.EXPIRED,
    'amend expired if ended',
  );
  console.log('contract-copy: ok');
}
