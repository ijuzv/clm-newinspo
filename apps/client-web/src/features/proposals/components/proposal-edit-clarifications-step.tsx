import { useTranslation } from '@clm/language';
import { useMemo } from 'react';
import {
  CheckCircleIcon,
  ExclamationCircleIcon,
} from '@heroicons/react/24/outline';
import type {
  ProposalClarificationDocument,
  ProposalClarificationItem,
} from '../api/proposals-clarifications-api.js';
import { PDF_DOC_ACCEPT } from '../../../components/FileUploadField.js';
import {
  documentMatchesSender,
  isVendorSenderType,
} from '../../rfp-management/lib/clarification-messages.js';
import { formatAppDate } from '../../../lib/datetime/format-app-date.js';
import { umTextareaClass } from '../../user-management/components/shared/um-styles.js';
import { ClarificationAttachmentList } from './clarification-attachment-list.js';
import {
  CategorizedFileUploadField,
  type CategorizedFileRef,
} from './categorized-file-upload-field.js';
import {
  ClarificationCategoryNote,
  clarificationCategoryLabel,
} from './clarification-category-field.js';

interface ClarificationsStepProps {
  pendingClarifications: ProposalClarificationItem[];
  expiredClarifications: ProposalClarificationItem[];
  responses: Record<string, string>;
  documentsByClarification: Record<string, CategorizedFileRef[]>;
  onResponseChange: (clarificationId: string, response: string) => void;
  onDocumentsChange: (
    clarificationId: string,
    files: CategorizedFileRef[],
  ) => void;
}

function isClosedByCutoffDate(closedAt?: string | Date | null): boolean {
  if (!closedAt) return false;
  const closedDate = new Date(closedAt);
  return closedDate <= new Date();
}

function askedDocuments(
  clarification: ProposalClarificationItem,
): ProposalClarificationDocument[] {
  const docs = clarification.documents ?? [];
  const question = clarification.messages?.[0];
  if (question && !isVendorSenderType(question.senderType)) {
    return docs.filter((d) =>
      documentMatchesSender(d.direction, question.senderType),
    );
  }
  // Need-clarification asks are from evaluator/requestor.
  return docs.filter((d) => {
    const direction = (d.direction ?? '').toLowerCase();
    return (
      direction === 'evaluator_to_vendor' ||
      direction === 'requestor_to_vendor' ||
      (!direction && !isVendorSenderType(question?.senderType ?? 'VENDOR'))
    );
  });
}

function AskedDocumentsList({
  documents,
}: {
  documents: ProposalClarificationDocument[];
}) {
  return <ClarificationAttachmentList documents={documents} />;
}

export function ClarificationsStep({
  pendingClarifications,
  expiredClarifications,
  responses,
  documentsByClarification,
  onResponseChange,
  onDocumentsChange,
}: ClarificationsStepProps) {
  const { t } = useTranslation();

  // Organize clarifications by status and closure date
  const openClarifications = useMemo(() => {
    const result = pendingClarifications.filter((c) => {
      const isClosed = c.status === 'closed' || isClosedByCutoffDate(c.closedAt);
      const status = c.status?.toLowerCase();
      return !isClosed && (status === 'open' || c.status === 'PENDING_RESPONSE');
    });
    console.log('[DEBUG ClarificationsStep] Open clarifications:', JSON.stringify(result.map(c => ({ id: c.clarificationId, status: c.status, closedAt: c.closedAt })), null, 2));
    return result;
  }, [pendingClarifications]);

  const respondedClarifications = useMemo(() => {
    const result = pendingClarifications.filter((c) => {
      const isClosed = c.status === 'closed' || isClosedByCutoffDate(c.closedAt);
      const status = c.status?.toLowerCase();
      return !isClosed && (status === 'vendor_responded' || c.status === 'ANSWERED');
    });
    console.log('[DEBUG ClarificationsStep] Responded clarifications:', JSON.stringify(result.map(c => ({ id: c.clarificationId, status: c.status, closedAt: c.closedAt })), null, 2));
    return result;
  }, [pendingClarifications]);

  const closedClarifications = useMemo(() => {
    const byStatus = expiredClarifications;
    const byDate = pendingClarifications.filter((c) => isClosedByCutoffDate(c.closedAt));
    const result = [...byStatus, ...byDate];
    console.log('[DEBUG ClarificationsStep] Closed clarifications (by status):', JSON.stringify(byStatus.map(c => ({ id: c.clarificationId, status: c.status, closedAt: c.closedAt })), null, 2));
    console.log('[DEBUG ClarificationsStep] Closed clarifications (by date):', JSON.stringify(byDate.map(c => ({ id: c.clarificationId, status: c.status, closedAt: c.closedAt })), null, 2));
    console.log('[DEBUG ClarificationsStep] All closed:', JSON.stringify(result.map(c => ({ id: c.clarificationId, status: c.status, closedAt: c.closedAt })), null, 2));
    return result;
  }, [expiredClarifications, pendingClarifications]);

  const renderClarificationCard = (
    clarification: typeof pendingClarifications[0],
    isEditable: boolean,
    showResponseField = true,
    isClosed = false,
  ) => {
    const closedByDate = isClosedByCutoffDate(clarification.closedAt);
    const closureStatus = isClosed ? (closedByDate ? 'Deadline Reached' : 'Closed') : undefined;

    const isResponded = clarification.status?.toLowerCase() === 'vendor_responded' || clarification.status === 'ANSWERED';
    const cardBorderColor = closedByDate ? 'border-l-red-500' : isResponded ? 'border-l-emerald-500' : isEditable ? 'border-l-sky-500' : 'border-l-brand-border';
    const cardBgColor = closedByDate ? 'bg-red-50/40 dark:bg-red-950/20' : isResponded ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : isEditable ? 'bg-sky-50/40 dark:bg-sky-950/20' : 'bg-brand-hover/40 dark:bg-brand-hover';
    const questionMessage = clarification.messages?.[0]?.message;
    const questionDocs = askedDocuments(clarification);

    return (
    <div
      key={clarification.clarificationId}
      className={`rounded-lg border-l-4 border-brand-border p-4 ${cardBorderColor} ${cardBgColor} ${
        !isEditable && !closedByDate ? 'opacity-70' : ''
      }`}
    >
      <div className="mb-3 space-y-1">
        <h4 className="font-medium text-foreground">
          {clarification.subject}
        </h4>
        <div className="flex items-center justify-between">
          <p className="text-xs text-brand-muted">
            {t('proposals:clarifications.askedBy', {
              defaultValue: 'Asked by',
            })}{' '}
            {clarification.vendor?.name} on{' '}
            {formatAppDate(clarification.createdAt)}
          </p>
          {closureStatus && (
            <span className={`inline-block rounded px-2 py-1 text-xs font-medium ${
              closedByDate ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300' : 'bg-warning-100 text-warning-700 dark:bg-warning-950/40 dark:text-warning-300'
            }`}>
              {closureStatus}
            </span>
          )}
        </div>
          {clarification.closedAt && (
          <p className="text-xs font-medium text-red-600 dark:text-red-400">
            Response deadline: {formatAppDate(clarification.closedAt)}
          </p>
        )}
        <ClarificationCategoryNote
          name={clarificationCategoryLabel(clarification)}
        />
      </div>

      {(questionMessage || questionDocs.length > 0) && (
        <div className="mb-4 border-t border-brand-border pt-3">
          {questionMessage ? (
            <p className="whitespace-pre-wrap text-sm text-brand-ink/80">
              {questionMessage}
            </p>
          ) : null}
          <AskedDocumentsList documents={questionDocs} />
        </div>
      )}

      {showResponseField && (
        isEditable ? (
          <div className="space-y-2">
            <textarea
              value={responses[clarification.clarificationId] ?? ''}
              onChange={(e) =>
                onResponseChange(clarification.clarificationId, e.target.value)
              }
              placeholder={t('proposals:clarifications.placeholder', {
                defaultValue: 'Enter your response...',
              })}
              className={umTextareaClass}
              rows={4}
            />
            <p className="text-xs text-brand-muted">
              {t('proposals:clarifications.categoryLocked', {
                defaultValue: 'You can answer and add files. Category cannot be changed.',
              })}
            </p>
            <CategorizedFileUploadField
              value={documentsByClarification[clarification.clarificationId] ?? []}
              onChange={(files) =>
                onDocumentsChange(clarification.clarificationId, files)
              }
              hideCategory
              fieldId={`clarification-docs-${clarification.clarificationId}`}
              folder="RFPClarifications"
              accept={PDF_DOC_ACCEPT}
              multiple
            />
          </div>
        ) : (
          <div className="rounded-md border border-brand-border bg-brand-hover px-3 py-2 text-sm text-brand-ink/70">
            {(() => {
              const stateResponse = responses[clarification.clarificationId];
              const vendorMessage = clarification.messages?.find(
                (m) => m.senderType === 'VENDOR'
              )?.message;
              const response = stateResponse || vendorMessage;
              return response ? response : 'No response provided';
            })()}
          </div>
        )
      )}
    </div>
    );
  };

  const hasAnyContent =
    openClarifications.length > 0 ||
    respondedClarifications.length > 0 ||
    closedClarifications.length > 0;

  if (!hasAnyContent) {
    return (
      <div className="rounded-lg border border-brand-border bg-brand-hover p-6 text-center dark:bg-brand-hover">
        <p className="text-sm text-brand-ink/70">
          {t('proposals:clarifications.noItems', {
            defaultValue: 'No clarifications to respond to',
          })}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Open Clarifications Section */}
      {openClarifications.length > 0 && (
        <div className="space-y-4 rounded-lg border-l-4 border-l-success-600 bg-success-50 p-4 dark:bg-success-950/25">
          <div className="flex items-center gap-2">
            <CheckCircleIcon className="h-5 w-5 text-success-600" />
            <h3 className="font-semibold text-foreground">
              {t('proposals:clarifications.open', {
                defaultValue: 'Open',
              })}
            </h3>
            <span className="rounded-full bg-success-100 px-2.5 py-0.5 text-xs font-medium text-success-700 dark:bg-success-950/40 dark:text-success-300">
              {openClarifications.length}
            </span>
          </div>
          <div className="space-y-4">
            {openClarifications.map((clarification) =>
              renderClarificationCard(clarification, true)
            )}
          </div>
        </div>
      )}

      {/* Responded Clarifications Section */}
      {respondedClarifications.length > 0 && (
        <div className="space-y-4 rounded-lg border-l-4 border-l-primary-600 bg-primary-50 p-4 dark:bg-primary-950/25">
          <div className="flex items-center gap-2">
            <CheckCircleIcon className="h-5 w-5 text-primary-600" />
            <h3 className="font-semibold text-foreground">
              {t('proposals:clarifications.responded', {
                defaultValue: 'Responded',
              })}
            </h3>
            <span className="rounded-full bg-primary-100 px-2.5 py-0.5 text-xs font-medium text-primary-700 dark:bg-primary-950/40 dark:text-primary-300">
              {respondedClarifications.length}
            </span>
          </div>
          <div className="space-y-4">
            {respondedClarifications.map((clarification) =>
              renderClarificationCard(clarification, false)
            )}
          </div>
        </div>
      )}

      {/* Closed Clarifications Section */}
      {closedClarifications.length > 0 && (
        <div className="space-y-4 rounded-lg border-l-4 border-l-warning-600 bg-warning-50 p-4 dark:bg-warning-950/25">
          <div className="flex items-center gap-2">
            <ExclamationCircleIcon className="h-5 w-5 text-warning-600" />
            <h3 className="font-semibold text-foreground">
              {t('proposals:clarifications.closed', {
                defaultValue: 'Closed',
              })}
            </h3>
            <span className="rounded-full bg-warning-100 px-2.5 py-0.5 text-xs font-medium text-warning-700 dark:bg-warning-950/40 dark:text-warning-300">
              {closedClarifications.length}
            </span>
          </div>
          <div className="space-y-3">
            {closedClarifications.map((clarification) =>
              renderClarificationCard(clarification, false, false, true)
            )}
          </div>
        </div>
      )}
    </div>
  );
}
