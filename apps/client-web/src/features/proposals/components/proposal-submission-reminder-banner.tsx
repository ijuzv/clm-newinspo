import { XMarkIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';

export function ProposalSubmissionReminderBanner({
  onClose,
}: {
  onClose: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div
      className="flex items-start gap-2 rounded-lg border border-brand-border border-l-4 border-sky-400 bg-sky-100 px-3 py-2 text-sm leading-snug text-sky-950 shadow-sm dark:border-sky-700 dark:bg-sky-950/40 dark:text-sky-100"
      role="status"
    >
      <p className="min-w-0 flex-1">
        {t('proposals:detail.submissionReminder', {
          defaultValue:
            'Review the RFP, request clarification if needed, and submit your proposal before the submission deadline.',
        })}
      </p>
      <button
        type="button"
        className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-sky-800 hover:bg-sky-200/80 dark:text-sky-200 dark:hover:bg-sky-900/60"
        aria-label={t('common:close', { defaultValue: 'Close' })}
        onClick={onClose}
      >
        <XMarkIcon className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
