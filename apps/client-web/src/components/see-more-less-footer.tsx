import { ArrowLeftIcon, ArrowRightIcon } from '@heroicons/react/24/outline';
import { Button, Spinner } from '@heroui/react';
import { useTranslation } from '@clm/language';

export const BUILDER_LIST_PAGE_SIZE = 9;

const actionBtnClass =
  'cursor-pointer gap-1.5 rounded-lg border border-brand-border bg-brand-hover text-brand-ink/80 transition hover:border-brand-border hover:bg-brand-hover hover:text-foreground';

type SeeMoreLessFooterProps = {
  /** How many items are currently loaded (limit sent to the API). */
  limit: number;
  total: number;
  /** True while a see-more / see-less refetch is in flight. */
  isLoading?: boolean;
  onSeeMore: () => void;
  onSeeLess: () => void;
  /** When true, skip outer border (e.g. already inside ListPageFrame footer). */
  embedded?: boolean;
};

/**
 * List footer: summary left; See less / See more on one line at every breakpoint.
 */
export function SeeMoreLessFooter({
  limit,
  total,
  isLoading = false,
  onSeeMore,
  onSeeLess,
  embedded = false,
}: SeeMoreLessFooterProps) {
  const { t } = useTranslation();

  if (total <= 0) return null;

  const shown = Math.min(limit, total);
  const canSeeMore = shown < total;
  const canSeeLess = limit > BUILDER_LIST_PAGE_SIZE;

  const actions =
    canSeeMore || canSeeLess ? (
      isLoading ? (
        <Spinner size="sm" aria-label={t('common:loading')} />
      ) : (
        <>
          {canSeeLess ? (
            <Button
              size="sm"
              variant="ghost"
              className={actionBtnClass}
              onPress={onSeeLess}
              aria-label={t('common:seeLess')}
            >
              <ArrowLeftIcon className="size-4" aria-hidden />
              <span className="hidden sm:inline">{t('common:seeLess')}</span>
            </Button>
          ) : null}
          {canSeeMore ? (
            <Button
              size="sm"
              variant="ghost"
              className={actionBtnClass}
              onPress={onSeeMore}
              aria-label={t('common:seeMore')}
            >
              <span className="hidden sm:inline">{t('common:seeMore')}</span>
              <ArrowRightIcon className="size-4" aria-hidden />
            </Button>
          ) : null}
        </>
      )
    ) : null;

  return (
    <div
      className={
        embedded
          ? 'flex w-full flex-nowrap items-center justify-between gap-2 overflow-x-auto scrollbar-none'
          : 'flex w-full shrink-0 flex-nowrap items-center justify-between gap-2 overflow-x-auto border-t border-brand-border bg-clm-canvas pt-1.5 sm:pt-2 scrollbar-none'
      }
    >
      <p className="text-brand-muted min-w-0 shrink truncate text-xs leading-8 whitespace-nowrap">
        {t('common:showing', { from: 1, to: shown, total })}
      </p>
      <div className="flex min-h-8 shrink-0 flex-nowrap items-center justify-end gap-2">
        {actions}
      </div>
    </div>
  );
}
