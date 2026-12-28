import type { ReactNode } from 'react';
import { useTranslation } from '@clm/language';
import { cn } from '../../features/form-builder/lib/utils.js';
import { useProfileStore } from '../../lib/profile/store.js';
import { greetingPeriod } from './greeting-period.js';

/** First character uppercased; rest unchanged (handles lowercase stored names). */
function capitalizeFirst(value: string): string {
  const s = value.trim();
  if (!s) return s;
  return s.charAt(0).toLocaleUpperCase() + s.slice(1);
}

export function GreetingHeader({
  subtitle,
  actions,
  className,
}: {
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();
  const profile = useProfileStore((s) => s.profile);
  const rawName =
    profile?.firstName?.trim() ||
    profile?.email?.split('@')[0]?.trim() ||
    t('common:greetingFallbackName');
  const name = capitalizeFirst(rawName);
  const period = greetingPeriod();
  const title = capitalizeFirst(t(`common:greeting.${period}`, { name }));

  return (
    <div className={cn('clm-greeting-header', className)}>
      <div className="clm-greeting-header__row">
        <div className="min-w-0">
          <h1 className="clm-greeting-title">{title}</h1>
          {subtitle ? <p className="clm-greeting-subtitle">{subtitle}</p> : null}
        </div>
        {actions ? (
          <div className="clm-toolbar w-full shrink-0 sm:w-auto">{actions}</div>
        ) : null}
      </div>
    </div>
  );
}
