import { CheckBadgeIcon, CheckCircleIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';

/** Circle check in the verified-badge blue. Sits beside a vendor name. */
export function NdaVerifiedIcon() {
  const { t } = useTranslation();
  const label = t('vendors:nda.verifiedBadge');
  return (
    <span title={label} className="inline-flex shrink-0">
      <CheckCircleIcon
        className="h-4 w-4 text-blue-600 dark:text-blue-500"
        aria-label={label}
      />
    </span>
  );
}

/** Same pill as StatusBadge. Solid blue. Shown when verified is Approved. */
export function NdaVerifiedBadge() {
  const { t } = useTranslation();
  const label = t('vendors:nda.verifiedBadge');
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-blue-600 bg-blue-600 px-2.5 py-0.5 text-xs font-semibold text-white dark:border-blue-400 dark:bg-blue-500 dark:text-white"
      title={label}
    >
      <CheckBadgeIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {label}
    </span>
  );
}
