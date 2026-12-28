export type ReimbursementListFilters = {
  type: string;
  status: string;
  requestor: string;
  dateFrom: string;
  dateTo: string;
};

export const EMPTY_REIMBURSEMENT_FILTERS: ReimbursementListFilters = {
  type: '',
  status: '',
  requestor: '',
  dateFrom: '',
  dateTo: '',
};

export function hasActiveReimbursementFilters(
  filters: ReimbursementListFilters,
): boolean {
  return countActiveReimbursementFilters(filters) > 0;
}

export function countActiveReimbursementFilters(
  filters: ReimbursementListFilters,
): number {
  return Object.values(filters).filter((v) => Boolean(v)).length;
}

export function validateReimbursementFilters(
  filters: ReimbursementListFilters,
): string | null {
  if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) {
    return 'dateRange';
  }
  return null;
}
