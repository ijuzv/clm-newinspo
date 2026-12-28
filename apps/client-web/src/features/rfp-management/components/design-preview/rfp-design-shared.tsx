import type { ReactNode } from 'react';
import { useTranslation } from '@clm/language';
import type { RfpListItem } from '../../lib/types.js';
import { daysUntil } from '../../lib/rfp-design-helpers.js';

export {
  daysUntil,
  initials,
  money,
  needsDecision,
  rowTitle,
} from '../../lib/rfp-design-helpers.js';

export function DesignBanner({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="rounded-xl border border-brand-border bg-brand-hover px-3 py-2 text-xs text-brand-muted">
      {children ?? t('rfp:designPreview.banner')}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = 'brand',
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'brand' | 'amber' | 'violet' | 'emerald' | 'rose';
}) {
  const bar =
    tone === 'amber'
      ? 'bg-amber-400'
      : tone === 'violet'
        ? 'bg-violet-500'
        : tone === 'emerald'
          ? 'bg-emerald-500'
          : tone === 'rose'
            ? 'bg-rose-500'
            : 'bg-brand';
  return (
    <div className="rounded-2xl border border-brand-border bg-clm-surface px-4 py-3">
      <p className="text-xs text-brand-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-brand-ink">
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-[11px] text-brand-muted">{hint}</p> : null}
      <span className={`mt-2 block h-1 w-10 rounded-full ${bar}`} />
    </div>
  );
}

export function inboxWhy(
  row: RfpListItem,
  t: (key: string, opts?: Record<string, string | number>) => string,
): string {
  const days = daysUntil(row.submissionDeadline);
  if (/pending/i.test(row.status)) {
    return t('rfp:designPreview.whyPending', {
      defaultValue: 'Waiting on approval before vendors can be invited.',
    });
  }
  if (/refer/i.test(row.status)) {
    return t('rfp:designPreview.whyRefer', {
      defaultValue: 'Returned for changes. Update the form and resubmit.',
    });
  }
  if (/evaluat/i.test(row.status)) {
    return t('rfp:designPreview.whyEvaluating', {
      defaultValue: 'Proposals are in. Score them, then award or escalate.',
    });
  }
  if (/no_proposals/i.test(row.status)) {
    return t('rfp:designPreview.whyNoProposals', {
      defaultValue: 'Deadline passed with no proposals. Extend the date to reopen.',
    });
  }
  if (/draft/i.test(row.status)) {
    return t('rfp:designPreview.whyDraft', {
      defaultValue: 'Still a draft. Finish the form and send it for approval.',
    });
  }
  if (/award/i.test(row.status)) {
    return t('rfp:designPreview.whyAwarded', {
      defaultValue: 'Awarded. Open the linked contract or create one.',
    });
  }
  if (days != null && days < 0) {
    return t('rfp:designPreview.whyOverdue', {
      defaultValue: 'Submission window closed. Decide the next step.',
      count: Math.abs(days),
    });
  }
  if (/published/i.test(row.status)) {
    return t('rfp:designPreview.whyPublished', {
      defaultValue: 'Published. Invite vendors before the window closes.',
      count: row.invitedVendorCount,
    });
  }
  return t('rfp:designPreview.whyOpen', {
    defaultValue: '{{count}} vendors invited. Submissions close soon.',
    count: row.invitedVendorCount,
  });
}
