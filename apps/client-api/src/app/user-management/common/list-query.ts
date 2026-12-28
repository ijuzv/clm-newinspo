/**
 * Common list query parameters used by user-management endpoints.
 */
export type ListQuery = {
  page?: string;
  pageSize?: string;
  search?: string;
  sortBy?: string;
  sortOrder?: string;
  status?: string;
  departmentId?: string;
  roleId?: string;
  moduleId?: string;
  featureId?: string;
};

/**
 * Parse and normalize list query values.
 *
 * @param q Raw query object.
 * @returns Parsed pagination and sorting values.
 */
export function parseListQuery(q: ListQuery) {
  const page = Math.max(1, Number(q.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(q.pageSize) || 12));
  const search = q.search?.trim() ?? '';
  const sortOrder = q.sortOrder === 'asc' ? 'asc' : 'desc';
  return {
    page,
    pageSize,
    search,
    sortBy: q.sortBy,
    sortOrder,
    skip: (page - 1) * pageSize,
  };
}

/**
 * Generic paginated API response.
 */
export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

/**
 * Build paginated response metadata and payload.
 *
 * @param items Page items.
 * @param total Total matching records.
 * @param page Current page number.
 * @param pageSize Requested page size.
 * @returns Paginated payload.
 */
export function paginated<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number,
): Paginated<T> {
  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}
