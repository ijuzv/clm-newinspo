import { Pagination as HeroPagination } from '@heroui/react';

export type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  className?: string;
  /** Compact summary only (no page links) when total fits one page. */
  hideWhenSinglePage?: boolean;
};

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  className,
  hideWhenSinglePage = true,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, total);
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);

  if (total === 0) return null;
  if (hideWhenSinglePage && total <= pageSize) {
    return (
      <HeroPagination size="sm" className={['ui-pagination', className].filter(Boolean).join(' ')}>
        <HeroPagination.Summary>
          {start} to {end} of {total} results
        </HeroPagination.Summary>
      </HeroPagination>
    );
  }

  return (
    <HeroPagination
      size="sm"
      className={['ui-pagination', className].filter(Boolean).join(' ')}
    >
      <HeroPagination.Summary>
        {start} to {end} of {total} results
      </HeroPagination.Summary>
      <HeroPagination.Content>
        <HeroPagination.Item>
          <HeroPagination.Previous
            isDisabled={safePage <= 1}
            onPress={() => onPageChange(Math.max(1, safePage - 1))}
          >
            <HeroPagination.PreviousIcon />
            Prev
          </HeroPagination.Previous>
        </HeroPagination.Item>
        {pages.map((p) => (
          <HeroPagination.Item key={p}>
            <HeroPagination.Link
              isActive={p === safePage}
              onPress={() => onPageChange(p)}
            >
              {p}
            </HeroPagination.Link>
          </HeroPagination.Item>
        ))}
        <HeroPagination.Item>
          <HeroPagination.Next
            isDisabled={safePage >= totalPages}
            onPress={() => onPageChange(Math.min(totalPages, safePage + 1))}
          >
            Next
            <HeroPagination.NextIcon />
          </HeroPagination.Next>
        </HeroPagination.Item>
      </HeroPagination.Content>
    </HeroPagination>
  );
}
