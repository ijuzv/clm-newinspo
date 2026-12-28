/** DB-backed repository lifecycle statuses (contracts.contract_status). */
export const CONTRACT_REPOSITORY_STATUS = {
  ACTIVE: 'active',
  EXPIRED: 'expired',
  SUSPENDED: 'suspended',
  CANCELLED: 'cancelled',
  CLOSED: 'closed',
  RENEWAL: 'renewal',
  AMENDED: 'amended',
  UPCOMING: 'upcoming',
} as const;

export type ContractRepositoryStatus =
  (typeof CONTRACT_REPOSITORY_STATUS)[keyof typeof CONTRACT_REPOSITORY_STATUS];

/** Linked row that is waiting to become the live version. */
export const PENDING_UPCOMING_LINKED = {
  isActive: true,
  status: CONTRACT_REPOSITORY_STATUS.UPCOMING,
} as const;

/** List/filter tabs (closed / cancelled excluded from UI). */
export const CONTRACT_REPOSITORY_LIST_STATUSES = [
  CONTRACT_REPOSITORY_STATUS.ACTIVE,
  CONTRACT_REPOSITORY_STATUS.UPCOMING,
  CONTRACT_REPOSITORY_STATUS.EXPIRED,
  CONTRACT_REPOSITORY_STATUS.SUSPENDED,
  CONTRACT_REPOSITORY_STATUS.RENEWAL,
  CONTRACT_REPOSITORY_STATUS.AMENDED,
] as const;

const ALL_STATUSES = new Set<string>(Object.values(CONTRACT_REPOSITORY_STATUS));

/** Fields copied from linked → parent on activate (never contractCode). */
export const CONTRACT_COPY_ALLOWLIST = [
  'contractName',
  'vendorId',
  'formSubmissionCode',
  'submissionRefId',
  'budgetCurrency',
  'budgetValue',
  'contractStartDate',
  'contractEndDate',
  'departmentId',
  'requestorName',
  'requestorEmail',
] as const;

export type ContractCopyAllowlistKey = (typeof CONTRACT_COPY_ALLOWLIST)[number];

/** Manual status targets (cancel removed; DB enum drop later). */
export const MANUAL_STATUS_TARGETS: readonly ContractRepositoryStatus[] = [
  CONTRACT_REPOSITORY_STATUS.SUSPENDED,
];

export function isContractRepositoryStatus(
  value: string,
): value is ContractRepositoryStatus {
  return ALL_STATUSES.has(value);
}

export function isManualStatusTarget(
  value: string,
): value is (typeof MANUAL_STATUS_TARGETS)[number] {
  return (MANUAL_STATUS_TARGETS as readonly string[]).includes(value);
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function todayYmd(): string {
  const n = new Date();
  const m = String(n.getMonth() + 1).padStart(2, '0');
  const day = String(n.getDate()).padStart(2, '0');
  return `${n.getFullYear()}-${m}-${day}`;
}

/** UTC midnight of the local calendar day — same shape as expire-job `today`. */
export function utcTodayDate(): Date {
  return new Date(`${todayYmd()}T00:00:00.000Z`);
}

export function isStartDateTodayOrPast(start: Date | null | undefined): boolean {
  if (!start) return true;
  return ymd(start) <= todayYmd();
}

export function isEndDatePast(end: Date | null | undefined): boolean {
  if (!end) return false;
  return ymd(end) < todayYmd();
}
