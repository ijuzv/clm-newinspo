import { useTranslation } from '@clm/language';
import {
  ArrowDownTrayIcon,
  DocumentIcon,
} from '@heroicons/react/24/outline';
import { toast } from '../../form-builder/lib/toast.js';
import { fileNameFromDownloadUrl } from '../../contract-management/lib/download-from-url.js';
import type { ProposalClarificationDocument } from '../api/proposals-clarifications-api.js';
import { clarificationDisplayFileName } from '../lib/clarification-display-file-name.js';

export { clarificationDisplayFileName } from '../lib/clarification-display-file-name.js';

export function ClarificationAttachmentList({
  documents,
  className,
  hideCategory = false,
}: {
  documents: ProposalClarificationDocument[];
  className?: string;
  /** Omit when files are already grouped under a category heading. */
  hideCategory?: boolean;
}) {
  const { t } = useTranslation();
  if (!documents.length) return null;

  return (
    <ul className={className ?? 'space-y-1.5'}>
      {documents.map((doc) => {
        const fullName =
          doc.fileName?.trim() ||
          (doc.downloadUrl ? fileNameFromDownloadUrl(doc.downloadUrl) : null) ||
          'Attachment';
        const displayName = clarificationDisplayFileName(fullName);
        const openFile = () => {
          if (!doc.downloadUrl) {
            toast.error(
              t('proposals:clarifications.downloadFailed', {
                defaultValue: 'File is not available',
              }),
            );
            return;
          }
          window.open(doc.downloadUrl, '_blank', 'noopener,noreferrer');
        };
        return (
          <li key={doc.id}>
            <button
              type="button"
              onClick={openFile}
              disabled={!doc.downloadUrl}
              className="flex w-full min-w-0 cursor-pointer items-start gap-2 rounded-lg border border-brand-border bg-clm-surface px-2.5 py-2 text-start shadow-sm hover:border-primary/30 hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"
              title={t('proposals:clarifications.openAttachment', {
                defaultValue: 'Open attachment',
              })}
            >
              <DocumentIcon
                className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink/45"
                aria-hidden
              />
              <span className="min-w-0 flex-1 space-y-0.5">
                <span
                  className="block truncate text-xs font-medium text-foreground"
                  title={fullName}
                >
                  {displayName}
                </span>
                {!hideCategory && doc.categoryName ? (
                  <span className="block truncate text-[0.6875rem] text-brand-ink/70">
                    <span className="font-medium text-brand-muted">
                      {t('proposals:clarifications.category', {
                        defaultValue: 'Category',
                      })}
                      :{' '}
                    </span>
                    {doc.categoryName}
                  </span>
                ) : null}
                {doc.description?.trim() ? (
                  <span
                    className="block line-clamp-2 text-[0.6875rem] text-brand-muted"
                    title={doc.description.trim()}
                  >
                    <span className="font-medium text-brand-muted">
                      {t('proposals:clarifications.description', {
                        defaultValue: 'Description',
                      })}
                      :{' '}
                    </span>
                    {doc.description.trim()}
                  </span>
                ) : null}
              </span>
              <ArrowDownTrayIcon
                className="mt-0.5 h-4 w-4 shrink-0 text-brand-muted"
                aria-hidden
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
