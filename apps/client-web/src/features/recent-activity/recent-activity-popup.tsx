import { useMemo } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  ArrowPathIcon,
  BuildingOffice2Icon,
  CheckBadgeIcon,
  DocumentTextIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { Button, Modal, useOverlayState } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { HistoryTimelineEmpty } from '../../components/history-timeline.js';
import { cn } from '../form-builder/lib/utils.js';
import { useMyActivity } from './api/queries.js';
import type {
  MyActivityEntityType,
  MyActivityItem,
} from './api/recent-activity-api.js';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

function startOfWeek(d: Date): Date {
  const copy = new Date(d);
  const day = copy.getDay();
  const diff = day === 0 ? 6 : day - 1;
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() - diff);
  return copy;
}

function bucketItems(items: MyActivityItem[]) {
  const weekStart = startOfWeek(new Date()).getTime();
  const thisWeek: MyActivityItem[] = [];
  const earlier: MyActivityItem[] = [];
  for (const item of items) {
    const at = new Date(item.at).getTime();
    if (Number.isFinite(at) && at >= weekStart) thisWeek.push(item);
    else earlier.push(item);
  }
  return { thisWeek, earlier };
}

function entityIcon(type: MyActivityEntityType) {
  switch (type) {
    case 'vendor':
      return BuildingOffice2Icon;
    case 'contract':
      return DocumentTextIcon;
    case 'approval':
      return CheckBadgeIcon;
    default: {
      const _exhaustive: never = type;
      return _exhaustive;
    }
  }
}

function entityLabelKey(type: MyActivityEntityType): string {
  switch (type) {
    case 'vendor':
      return 'recentActivity:entityVendor';
    case 'contract':
      return 'recentActivity:entityContract';
    case 'approval':
      return 'recentActivity:entityApproval';
    default: {
      const _exhaustive: never = type;
      return _exhaustive;
    }
  }
}

function formatActivityAt(iso: string, locale: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

function ActivityRow({
  item,
  locale,
  onNavigate,
}: {
  item: MyActivityItem;
  locale: string;
  onNavigate: (href: string) => void;
}) {
  const { t } = useTranslation();
  const Icon = entityIcon(item.entityType);
  const typeLabel = t(entityLabelKey(item.entityType));
  const meta = [item.actorEmail, formatActivityAt(item.at, locale)]
    .filter(Boolean)
    .join(' · ');

  return (
    <li className="flex gap-3 border-b border-brand-border/60 px-1 py-3 last:border-b-0">
      <span
        className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand"
        aria-hidden
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm text-brand-ink">
          <span className="font-medium text-brand-ink/70">{typeLabel}</span>
          {item.entityHref ? (
            <>
              {' '}
              <button
                type="button"
                className="cursor-pointer font-semibold text-brand hover:underline"
                onClick={() => onNavigate(item.entityHref!)}
              >
                {item.entityLabel}
              </button>
            </>
          ) : (
            <>
              {' '}
              <span className="font-semibold">{item.entityLabel}</span>
            </>
          )}
        </p>
        <p className="text-sm text-brand-ink/80">{item.summary}</p>
        {meta ? (
          <p className="text-xs text-brand-ink/50">{meta}</p>
        ) : null}
      </div>
    </li>
  );
}

function ActivitySection({
  title,
  items,
  locale,
  onNavigate,
}: {
  title: string;
  items: MyActivityItem[];
  locale: string;
  onNavigate: (href: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <section className="space-y-1">
      <h3 className="px-1 text-xs font-semibold uppercase tracking-wide text-brand-ink/45">
        {title}
      </h3>
      <ul>
        {items.map((item) => (
          <ActivityRow
            key={item.id}
            item={item}
            locale={locale}
            onNavigate={onNavigate}
          />
        ))}
      </ul>
    </section>
  );
}

export function RecentActivityPopup({ open, onOpenChange }: Props) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const state = useOverlayState({ isOpen: open, onOpenChange });
  // ponytail: My Activity tab hidden for now; API still supports scope=mine
  const query = useMyActivity('all', open);
  const buckets = useMemo(
    () => bucketItems(query.data?.items ?? []),
    [query.data?.items],
  );

  const close = () => onOpenChange(false);

  function goTo(href: string) {
    close();
    void navigate({ to: href });
  }

  return (
    <Modal state={state}>
      <Modal.Backdrop>
        <Modal.Container className="mx-3 w-full max-w-lg sm:mx-auto">
          <Modal.Dialog
            className={cn(
              'flex max-h-[min(85vh,720px)] flex-col overflow-hidden',
              'rounded-2xl border border-brand-border bg-clm-surface shadow-xl',
            )}
          >
            <Modal.Header className="flex shrink-0 items-center gap-2 border-b border-brand-border px-4 py-3">
              <Button
                isIconOnly
                variant="ghost"
                size="sm"
                className="cursor-pointer"
                aria-label={t('recentActivity:refresh')}
                isDisabled={query.isFetching}
                onPress={() => void query.refetch()}
              >
                <ArrowPathIcon
                  className={cn(
                    'size-4 text-brand',
                    query.isFetching && 'animate-spin',
                  )}
                  aria-hidden
                />
              </Button>
              <Modal.Heading className="flex-1 text-base font-semibold text-brand-ink">
                {t('recentActivity:title')}
              </Modal.Heading>
              <Button
                isIconOnly
                variant="ghost"
                size="sm"
                className="cursor-pointer"
                aria-label={t('recentActivity:close')}
                onPress={close}
              >
                <XMarkIcon className="size-4" aria-hidden />
              </Button>
            </Modal.Header>

            <Modal.Body className="clm-scroll-hidden min-h-0 flex-1 overflow-y-auto px-4 py-4">
              {query.isLoading ? (
                <HistoryTimelineEmpty message={t('recentActivity:loading')} />
              ) : query.isError ? (
                <HistoryTimelineEmpty message={t('recentActivity:error')} />
              ) : !query.data?.items.length ? (
                <HistoryTimelineEmpty message={t('recentActivity:empty')} />
              ) : (
                <div className="space-y-5">
                  <ActivitySection
                    title={t('recentActivity:thisWeek')}
                    items={buckets.thisWeek}
                    locale={i18n.language}
                    onNavigate={goTo}
                  />
                  <ActivitySection
                    title={t('recentActivity:earlier')}
                    items={buckets.earlier}
                    locale={i18n.language}
                    onNavigate={goTo}
                  />
                </div>
              )}
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
