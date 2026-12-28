import type { ReactNode } from 'react';
import { GuideChip, GuideIconTile } from './guide-card.js';
import type { GuideDetail } from './guide-details.js';

/** Title band for the collection and article pages: icon, kicker, title, description, meta chips. */
export function GuideHero({
  title,
  kicker,
  description,
  details,
  children,
}: {
  title: string;
  kicker?: ReactNode;
  description?: string | null;
  details: GuideDetail[];
  children?: ReactNode;
}) {
  return (
    <section className="clm-surface-card relative flex min-w-0 shrink-0 flex-col gap-4 overflow-hidden p-4 sm:flex-row sm:items-start sm:p-5">
      <span
        aria-hidden
        className="pointer-events-none absolute -end-16 -top-16 h-48 w-48 rounded-full bg-primary/5"
      />
      <GuideIconTile title={title} size="lg" />
      <div className="relative min-w-0 flex-1">
        {kicker ? (
          <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">{kicker}</p>
        ) : null}
        <h2 className="mt-0.5 font-[family-name:var(--font-display)] text-xl font-semibold leading-tight text-brand-ink sm:text-2xl">
          {title}
        </h2>
        {description ? (
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-brand-ink/70">{description}</p>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {details.map((detail, index) => (
            <GuideChip
              key={detail.key}
              detail={
                detail.key === 'published' || detail.key === 'updated'
                  ? { ...detail, value: `${detail.label} ${detail.value}` }
                  : detail
              }
              tone={index === 0 ? 'primary' : 'neutral'}
            />
          ))}
        </div>
        {children}
      </div>
    </section>
  );
}
