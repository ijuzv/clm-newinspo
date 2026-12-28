/** Shared list ↔ detail return search: paging (+ optional tab/filters). */

export type ListPagingSearch = {
  page?: number;
  pageSize?: number;
};

export function parseListPaging(
  search: Record<string, unknown>,
): ListPagingSearch {
  const page = Number(search.page);
  const pageSize = Number(search.pageSize);
  const next: ListPagingSearch = {};
  if (Number.isFinite(page) && page >= 1) next.page = Math.floor(page);
  if (Number.isFinite(pageSize) && pageSize >= 1) {
    next.pageSize = Math.floor(pageSize);
  }
  return next;
}

export function withListPaging<T extends Record<string, unknown>>(
  base: T,
  paging: ListPagingSearch,
): T & ListPagingSearch {
  return {
    ...base,
    ...(paging.page != null ? { page: paging.page } : {}),
    ...(paging.pageSize != null ? { pageSize: paging.pageSize } : {}),
  };
}
