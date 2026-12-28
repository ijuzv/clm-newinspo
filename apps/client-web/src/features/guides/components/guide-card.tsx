import type { KeyboardEvent } from 'react';
import { ArrowRightIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { cn } from '../../form-builder/lib/utils.js';
import { MetaField } from '../../../components/meta-field.js';
import { ntCardClass } from '../../notification-templates/styles/nt-styles.js';
import { guideIcon } from '@clm/guide-content';
import { mediaDetail, type GuideDetail, type GuideItemModel } from './guide-details.js';

export function GuideIconTile({
  title,
  size = 'md',
}: {
  title: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const Icon = guideIcon(title);
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/15',
        size === 'sm' && 'h-8 w-8 rounded-lg',
        size === 'md' && 'h-10 w-10',
        size === 'lg' && 'h-14 w-14 rounded-2xl',
      )}
    >
      <Icon className={size === 'lg' ? 'h-7 w-7' : size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
    </span>
  );
}

export function GuideChip({ detail, tone = 'neutral' }: { detail: GuideDetail; tone?: 'neutral' | 'primary' }) {
  const Icon = detail.icon;
  return (
    <span
      title={detail.label}
      className={cn(
        'inline-flex min-w-0 max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-tight',
        tone === 'primary'
          ? 'border-primary/25 bg-primary/5 text-primary'
          : 'border-brand-border bg-brand-hover/60 text-brand-ink/70',
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="truncate">{detail.value}</span>
    </span>
  );
}

function openOnKey(onOpen: () => void) {
  return (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen();
    }
  };
}

export function GuideCard({ item, onOpen }: { item: GuideItemModel; onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <article
      className={cn(ntCardClass, 'group h-full cursor-pointer')}
      onClick={onOpen}
      onKeyDown={openOnKey(onOpen)}
      role="link"
      tabIndex={0}
    >
      <div className="flex min-w-0 items-start gap-3">
        <GuideIconTile title={item.title} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
            {item.title}
          </h3>
          <p className="mt-0.5 text-[11px] text-brand-ink/50">{item.count.value}</p>
        </div>
        <span className="shrink-0 rounded-md border border-brand-border px-1.5 py-0.5 text-[10px] font-semibold text-brand-ink/60">
          v{item.version}
        </span>
      </div>

      <p className="line-clamp-2 min-h-8 min-w-0 text-xs text-brand-ink/70">
        {item.description || t('guides:noDescription')}
      </p>

      <div className="flex min-w-0 flex-wrap gap-1.5">
        <GuideChip detail={item.count} tone="primary" />
        <GuideChip detail={mediaDetail(t, item.hasMedia)} />
      </div>

      <div className="mt-auto flex min-w-0 items-center justify-between gap-2 border-t border-brand-border pt-2">
        <span className="block min-w-0 truncate text-[11px]">
          <MetaField label={item.published.label} value={item.published.value} />
          <span className="text-brand-ink/45"> · </span>
          <MetaField label={item.updated.label} value={item.updated.value} />
        </span>
        <ArrowRightIcon
          className="h-4 w-4 shrink-0 text-brand-ink/40 transition group-hover:translate-x-0.5 group-hover:text-primary rtl:rotate-180"
          aria-hidden
        />
      </div>
    </article>
  );
}

export function GuideListRow({ item, onOpen }: { item: GuideItemModel; onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <div
      className="clm-entity-list-row group cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand"
      onClick={onOpen}
      onKeyDown={openOnKey(onOpen)}
      role="link"
      tabIndex={0}
    >
      <GuideIconTile title={item.title} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-brand-ink group-hover:text-primary">
          {item.title}
        </p>
        {item.description ? (
          <p className="mt-0.5 truncate text-xs text-brand-ink/55">{item.description}</p>
        ) : null}
        <div className="mt-1.5 flex flex-wrap gap-1">
          <GuideChip detail={item.count} tone="primary" />
          <GuideChip detail={{ ...item.updated, value: `${item.updated.label} ${item.updated.value}` }} />
          <GuideChip detail={mediaDetail(t, item.hasMedia)} />
          <span className="inline-flex items-center rounded-full border border-brand-border px-2 py-0.5 text-[11px] font-semibold text-brand-ink/60">
            v{item.version}
          </span>
        </div>
      </div>
      <ChevronRightIcon className="h-4 w-4 shrink-0 text-brand-ink/40 rtl:rotate-180" aria-hidden />
    </div>
  );
}
