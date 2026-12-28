import type { RfpListItem } from '../lib/types.js';

export type RfpListFilters = {
  status: string;
  department: string;
  deadlineFrom: string;
  deadlineTo: string;
};

export const EMPTY_RFP_FILTERS: RfpListFilters = {
  status: '',
  department: '',
  deadlineFrom: '',
  deadlineTo: '',
};

export function countActiveRfpFilters(filters: RfpListFilters): number {
  return [
    filters.status,
    filters.department,
    filters.deadlineFrom,
    filters.deadlineTo,
  ].filter((value) => value.trim() !== '').length;
}

export function hasActiveRfpFilters(filters: RfpListFilters): boolean {
  return countActiveRfpFilters(filters) > 0;
}

export function validateRfpFilters(
  filters: RfpListFilters,
): 'deadlineRange' | null {
  return filters.deadlineFrom &&
    filters.deadlineTo &&
    filters.deadlineFrom > filters.deadlineTo
    ? 'deadlineRange'
    : null;
}

export function matchesRfpFilters(
  item: RfpListItem,
  filters: RfpListFilters,
): boolean {
  if (filters.status && item.status !== filters.status) return false;
  if (filters.department && item.department !== filters.department) return false;
  const deadline = item.submissionDeadline?.slice(0, 10) ?? '';
  if (filters.deadlineFrom && deadline < filters.deadlineFrom) return false;
  if (filters.deadlineTo && deadline > filters.deadlineTo) return false;
  return true;
}

/** Sidebar filters → GET /rfp query params (server-side). */
export function rfpFiltersToApiParams(filters: RfpListFilters): {
  status?: string;
  departmentName?: string;
  deadlineFrom?: string;
  deadlineTo?: string;
} {
  return {
    status: filters.status || undefined,
    departmentName: filters.department || undefined,
    deadlineFrom: filters.deadlineFrom || undefined,
    deadlineTo: filters.deadlineTo || undefined,
  };
}
