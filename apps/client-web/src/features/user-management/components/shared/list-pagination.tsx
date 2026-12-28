import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { buildPageItems } from './build-page-items.js';
import { UmSelect } from './um-select.js';

export { buildPageItems } from './build-page-items.js';

/** Default page size for User Management list tabs (3×3 card grid). */
export const UM_PAGE_SIZE = 9;

export const UM_PAGE_SIZE_OPTIONS = [9, 18, 27, 36, 45] as const;

/**
 * Page state for server-paged lists.
 * After the list query resolves, call `useClampListPage(data?.totalPages, clampPage)`
 * so filters that shrink results never leave you on an empty page.
 */
export function useListPage() {
  const [page, setPage] = useState(1);
  const resetPage = useCallback(() => setPage(1), []);
  const clampPage = useCallback((totalPages: number) => {
    const max = Math.max(1, totalPages);
    setPage((p) => (p > max ? max : p));
  }, []);

  return { page, setPage, resetPage, clampPage };
}

/** Keep `page` in range when list `totalPages` changes. */
export function useClampListPage(
  totalPages: number | undefined,
  clampPage: (totalPages: number) => void,
) {
  useEffect(() => {
    if (totalPages == null) return;
    clampPage(totalPages);
  }, [totalPages, clampPage]);
}

type ListPaginationProps = {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPage: (page: number) => void;
  pageSizeOptions?: readonly number[];
  onPageSizeChange?: (pageSize: number) => void;
};

const pageBtnBase =
  'inline-flex h-8 items-center justify-center rounded-lg text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand/20';

/**
 * Shared list pagination: summary left, page controls + rows-per-page right.
 * Sit this in `ListPageFrame` footer (or page bottom) so it stays at the bottom
 * on all breakpoints.
 */
export function ListPagination({
  page,
  totalPages,
  total,
  pageSize,
  onPage,
  pageSizeOptions,
  onPageSizeChange,
}: ListPaginationProps) {
  const { t } = useTranslation();

  if (total <= 0) return null;

  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const from = (safePage - 1) * pageSize + 1;
  const to = Math.min(safePage * pageSize, total);
  const pages = buildPageItems(safePage, safeTotalPages);

  function goTo(next: number) {
    const clamped = Math.min(Math.max(1, next), safeTotalPages);
    if (clamped === safePage) return;
    onPage(clamped);
  }

  return (
    <div className="flex w-full flex-nowrap items-center justify-between gap-2 overflow-x-auto py-0.5 scrollbar-none">
      <p className="text-brand-muted min-w-0 shrink truncate text-xs leading-8 whitespace-nowrap">
        {t('userManagement:pagination.summary', { from, to, total })}
      </p>
      <div className="flex shrink-0 flex-nowrap items-center gap-1.5 lg:gap-3">
        <div className="flex shrink-0 items-center gap-0.5 lg:gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            className={`${pageBtnBase} cursor-pointer gap-1 px-1.5 text-brand-ink hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent lg:px-3`}
            onClick={() => goTo(safePage - 1)}
            aria-label={t('userManagement:pagination.previous')}
          >
            <ChevronLeftIcon className="size-4" />
            <span className="hidden lg:inline">
              {t('userManagement:pagination.previous')}
            </span>
          </button>

          <span className="text-brand-muted px-1 text-xs tabular-nums whitespace-nowrap lg:hidden">
            {safePage} / {safeTotalPages}
          </span>

          <div className="hidden items-center gap-1 lg:flex">
            {safeTotalPages > 1 ? (
              pages.map((p, i) =>
                p === 'ellipsis' ? (
                  <span
                    key={`e-${i}`}
                    className="text-brand-ink/45 px-1 text-xs"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    aria-current={p === safePage ? 'page' : undefined}
                    aria-label={t('userManagement:pagination.page', {
                      page: p,
                    })}
                    className={
                      p === safePage
                        ? `${pageBtnBase} min-w-8 cursor-default bg-brand px-2 text-white shadow-sm`
                        : `${pageBtnBase} min-w-8 cursor-pointer px-2 text-brand-ink hover:bg-brand-hover`
                    }
                    onClick={() => goTo(p)}
                  >
                    {p}
                  </button>
                ),
              )
            ) : (
              <span className="text-brand-muted px-2 text-xs">
                {safePage} / {safeTotalPages}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={safePage >= safeTotalPages}
            className={`${pageBtnBase} cursor-pointer gap-1 px-1.5 text-brand-ink hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent lg:px-3`}
            onClick={() => goTo(safePage + 1)}
            aria-label={t('userManagement:pagination.next')}
          >
            <span className="hidden lg:inline">
              {t('userManagement:pagination.next')}
            </span>
            <ChevronRightIcon className="size-4" />
          </button>
        </div>

        {pageSizeOptions && onPageSizeChange ? (
          <div className="flex min-h-8 shrink-0 items-center gap-1.5 py-0.5 lg:gap-2">
            <span className="text-brand-muted hidden whitespace-nowrap text-xs lg:inline">
              {t('userManagement:pagination.rowsPerPage')}
            </span>
            <UmSelect
              pageSize
              // ponytail: React Aria coerces numeric-looking keys (e.g. "10") and
              // selectedKey stops matching — prefix keeps string keys stable.
              value={`ps-${pageSize}`}
              onChange={(v) => {
                const next = Number(v.replace(/^ps-/, ''));
                if (!Number.isFinite(next)) return;
                onPageSizeChange(next);
              }}
              aria-label={t('userManagement:pagination.rowsPerPage')}
              options={pageSizeOptions.map((n) => ({
                id: `ps-${n}`,
                label: String(n),
              }))}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * List layout: scrollable body + pagination pinned to the bottom of the page
 * on every breakpoint (toolbar optional).
 */
export function ListPageFrame({
  toolbar,
  children,
  footer,
}: {
  toolbar?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 sm:gap-4">
      {toolbar ? <div className="shrink-0">{toolbar}</div> : null}
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-none">
        {children}
      </div>
      {footer ? (
        <div className="shrink-0 border-t border-brand-border bg-clm-canvas pt-1.5 sm:pt-2">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
