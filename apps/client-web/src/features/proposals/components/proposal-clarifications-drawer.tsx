import { useState } from 'react';
import { useTranslation } from '@clm/language';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { cn } from '../../form-builder/lib/utils.js';
import { Button } from '../../form-builder/ui/button.js';
import { Input } from '../../form-builder/ui/input.js';
import { Textarea } from '../../form-builder/ui/textarea.js';
import { toast } from '../../form-builder/lib/toast.js';
import { PDF_DOC_ACCEPT } from '../../../components/FileUploadField.js';
import { useCreateProposalClarification } from '../api/queries.js';
import type { ProposalClarificationItem } from '../api/proposals-clarifications-api.js';
import { formatDateTime } from '../lib/format.js';
import {
  documentsForMessageIndex,
  unassignedClarificationDocuments,
} from '../../rfp-management/lib/clarification-messages.js';
import { ClarificationAttachmentList } from './clarification-attachment-list.js';
import {
  CategorizedFileUploadField,
  toClarificationDocumentPayloads,
  type CategorizedFileRef,
} from './categorized-file-upload-field.js';
import {
  ClarificationCategoryField,
  ClarificationCategoryNote,
  clarificationCategoryLabel,
} from './clarification-category-field.js';

const SIZE_CLASS = {
  md: 'w-[min(100%-2rem,26.25rem)]',
  lg: 'w-[min(100%-2rem,42rem)]',
};

function ClarificationStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  const normalizedStatus = status?.toLowerCase() ?? '';
  const statusColor: Record<string, string> = {
    open: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
    responded: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
    closed: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
    vendor_responded: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
    pending_response: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
    answered: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  };

  const statusLabel = {
    open: t('proposals:clarifications.status.open', { defaultValue: 'Open' }),
    responded: t('proposals:clarifications.status.responded', { defaultValue: 'Responded' }),
    closed: t('proposals:clarifications.status.closed', { defaultValue: 'Closed' }),
    vendor_responded: t('proposals:clarifications.status.responded', { defaultValue: 'Responded' }),
    pending_response: t('proposals:clarifications.status.pending', { defaultValue: 'Open' }),
    answered: t('proposals:clarifications.status.answered', { defaultValue: 'Responded' }),
  }[normalizedStatus] || status;

  return (
    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap', statusColor[normalizedStatus] || 'bg-brand-hover text-brand-ink')}>
      {statusLabel}
    </span>
  );
}

function ClarificationMessage({
  sender,
  senderType,
  message,
  date,
  sectionType,
  documents = [],
}: {
  sender: string;
  senderType: string;
  message: string;
  date: string | null;
  sectionType: 'evaluator-vendor' | 'vendor-requestor';
  documents?: ProposalClarificationItem['documents'];
}) {
  const isQuestion = ['REQUESTOR', 'RFP_OWNER', 'APPROVER'].includes(
    senderType.toUpperCase(),
  );

  const isVendor = senderType.toUpperCase() === 'VENDOR';

  // Alignment logic:
  // Evaluator → Vendor: questions (left), answers (right)
  // Vendor → Requestor: questions (right), answers (left)
  const alignRight =
    (sectionType === 'evaluator-vendor' && isVendor) ||
    (sectionType === 'vendor-requestor' && isVendor);

  return (
    <div className={`flex ${alignRight ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[min(100%,20rem)] space-y-2 rounded-lg border p-3 sm:max-w-sm ${isQuestion
          ? 'border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/40'
          : 'border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40'
          }`}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span
            className={
              isQuestion
                ? 'text-xs font-semibold text-blue-800 dark:text-blue-200'
                : 'text-xs font-semibold text-emerald-800 dark:text-emerald-200'
            }
          >
            {sender}
          </span>
          {date && <span className="text-xs text-brand-muted">{formatDateTime(date)}</span>}
        </div>
        <p className="whitespace-pre-wrap text-sm text-foreground">{message}</p>
        {documents.length ? (
          <div className="border-t border-black/5 pt-2 dark:border-white/10">
            <ClarificationAttachmentList documents={documents} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function isClosedByCutoffDate(closedAt?: string | Date | null): boolean {
  if (!closedAt) return false;
  const closedDate = new Date(closedAt);
  return closedDate <= new Date();
}

function getDetailedCounts(items: ProposalClarificationItem[]): { open: number; responded: number; closed: number } {
  let open = 0;
  let responded = 0;
  let closed = 0;

  items.forEach((item) => {
    const isClosed = item.status === 'closed' || isClosedByCutoffDate(item.closedAt);
    const statusKey = item.status?.toUpperCase();

    if (isClosed) {
      closed++;
    } else if (statusKey === 'RESPONDED' || statusKey === 'ANSWERED' || statusKey === 'VENDOR_RESPONDED') {
      responded++;
    } else {
      open++;
    }
  });

  return { open, responded, closed };
}

function ClarificationItem({
  item,
  sectionType,
}: {
  item: ProposalClarificationItem;
  sectionType: 'evaluator-vendor' | 'vendor-requestor';
}) {
  const { t } = useTranslation();
  const isClosed = item.status === 'closed' || isClosedByCutoffDate(item.closedAt);
  const statusKey = item.status.toUpperCase();
  const borderColor = isClosed
    ? 'border-l-red-500'
    : statusKey === 'OPEN' || statusKey === 'PENDING_RESPONSE'
      ? 'border-l-sky-500'
      : statusKey === 'RESPONDED' || statusKey === 'ANSWERED' || statusKey === 'VENDOR_RESPONDED'
        ? 'border-l-emerald-500'
        : 'border-l-brand-border';

  const backgroundColor = isClosed
    ? 'bg-red-50/45 dark:bg-red-950/30'
    : statusKey === 'OPEN' || statusKey === 'PENDING_RESPONSE'
      ? 'bg-sky-50/45 dark:bg-sky-950/30'
      : statusKey === 'RESPONDED' || statusKey === 'ANSWERED' || statusKey === 'VENDOR_RESPONDED'
        ? 'bg-emerald-50/45 dark:bg-emerald-950/30'
        : 'bg-brand-hover/45 dark:bg-brand-hover';

  const displayStatus = isClosed ? 'closed' : item.status;
  const orphanDocuments = unassignedClarificationDocuments(
    item.documents,
    item.messages,
  );

  return (
    <div className={cn('space-y-3 rounded-lg border-l-4 p-4 shadow-sm transition-shadow hover:shadow-md', borderColor, backgroundColor)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h4 className="font-semibold text-foreground truncate">{item.subject}</h4>
          </div>
          <p className="mt-1 text-xs text-brand-muted">{formatDateTime(item.createdAt)}</p>
          <div className="mt-1">
            <ClarificationCategoryNote name={clarificationCategoryLabel(item)} />
          </div>
        </div>
        <ClarificationStatusBadge status={displayStatus} />
      </div>

      <div className="space-y-2">
        {item.messages.map((msg, idx) => (
          <ClarificationMessage
            key={idx}
            sender={msg.senderName}
            senderType={msg.senderType}
            message={msg.message}
            date={msg.createdAt}
            sectionType={sectionType}
            documents={documentsForMessageIndex(
              item.documents,
              item.messages,
              idx,
            )}
          />
        ))}
      </div>

      {orphanDocuments.length ? (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-brand-muted">
            {t('proposals:clarifications.attachments', {
              defaultValue: 'Attachments',
            })}
          </p>
          <ClarificationAttachmentList documents={orphanDocuments} />
        </div>
      ) : null}
    </div>
  );
}

function NewClarificationForm({
  rfpSubmissionId,
  onSuccess,
}: {
  rfpSubmissionId: string;
  onSuccess: () => void;
}) {
  const { t } = useTranslation();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<CategorizedFileRef[]>([]);
  const [showCategoryError, setShowCategoryError] = useState(false);
  const createMutation = useCreateProposalClarification();

  async function handleSubmit() {
    if (!subject.trim() || !message.trim()) {
      toast.error(t('proposals:clarifications.fieldsRequired'));
      return;
    }
    if (!categoryId.trim()) {
      setShowCategoryError(true);
      toast.error(
        t('proposals:clarifications.questionCategoryRequired', {
          defaultValue: 'Select a category before sending.',
        }),
      );
      return;
    }

    try {
      await createMutation.mutateAsync({
        rfpSubmissionId,
        subject: subject.trim(),
        message: message.trim(),
        categoryId,
        documents: toClarificationDocumentPayloads(uploadedFiles, categoryId),
      });
      setSubject('');
      setMessage('');
      setCategoryId('');
      setUploadedFiles([]);
      setShowCategoryError(false);
      toast.success(t('proposals:clarifications.created', { defaultValue: 'Clarification created' }));
      onSuccess();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('proposals:clarifications.creationFailed'));
    }
  }

  return (
    <div className="space-y-3 rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 p-4">
      <h4 className="font-semibold text-foreground">
        {t('proposals:clarifications.newClarification', { defaultValue: 'Ask a Question' })}
      </h4>
      <div className="space-y-3">
        <ClarificationCategoryField
          id="proposal-clarify-category"
          value={categoryId}
          onChange={(next) => {
            setCategoryId(next);
            setShowCategoryError(false);
          }}
          disabled={createMutation.isPending}
          invalid={showCategoryError}
        />
        <div className="space-y-1">
          <label
            htmlFor="proposal-clarify-subject"
            className="text-xs font-medium text-foreground"
          >
            {t('proposals:clarifications.subject', { defaultValue: 'Subject' })}
            <span className="ms-0.5 text-red-600" aria-hidden>
              *
            </span>
          </label>
          <Input
            id="proposal-clarify-subject"
            placeholder={t('proposals:clarifications.subjectPlaceholder', {
              defaultValue: 'Subject of your question...',
            })}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            disabled={createMutation.isPending}
          />
        </div>
        <div className="space-y-1">
          <label
            htmlFor="proposal-clarify-message"
            className="text-xs font-medium text-foreground"
          >
            {t('proposals:clarifications.question', {
              defaultValue: 'Question',
            })}
            <span className="ms-0.5 text-red-600" aria-hidden>
              *
            </span>
          </label>
          <Textarea
            id="proposal-clarify-message"
            placeholder={t('proposals:clarifications.messagePlaceholder', {
              defaultValue: 'Describe your question in detail...',
            })}
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            disabled={createMutation.isPending}
          />
        </div>
        <CategorizedFileUploadField
          value={uploadedFiles}
          onChange={setUploadedFiles}
          hideCategory
          fieldId="clarification-document"
          folder="RFPClarifications"
          accept={PDF_DOC_ACCEPT}
          multiple
          disabled={createMutation.isPending}
        />
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="accent"
            onClick={() => void handleSubmit()}
            disabled={
              createMutation.isPending ||
              !subject.trim() ||
              !message.trim() ||
              !categoryId.trim()
            }
          >
            {createMutation.isPending
              ? t('common:saving')
              : t('proposals:clarifications.send', { defaultValue: 'Send' })}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ProposalClarificationsDrawer({
  open,
  rfpSubmissionId,
  clarifications,
  vendorClarifications,
  proposalClarifications,
  isRequestor,
  canAskQuestion = false,
  onClose,
}: {
  open: boolean;
  rfpSubmissionId: string;
  clarifications?: ProposalClarificationItem[];
  vendorClarifications?: ProposalClarificationItem[];
  proposalClarifications?: ProposalClarificationItem[];
  isRequestor: boolean;
  canAskQuestion?: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(open);
  const canAddClarification = !isRequestor && canAskQuestion;

  // Support both old single-array format and new split-arrays format
  const allClarifications = clarifications ?? [];
  const vendorClarsToShow = vendorClarifications ?? allClarifications.filter((c) => !c.subject?.includes('proposal'));
  const proposalClarsToShow = proposalClarifications ?? [];

  const handleClose = () => {
    setVisible(false);
    window.setTimeout(() => setMounted(false), 220);
    onClose();
  };

  if (!open && !mounted) return null;

  if (open && !visible) {
    requestAnimationFrame(() => setVisible(true));
  }

  if (open && !mounted) {
    setMounted(true);
  }

  return (
    <div className="fixed inset-0 z-50" role="presentation">
      <button
        type="button"
        className={cn(
          'absolute inset-0 bg-black/40 transition-opacity duration-200 dark:bg-black/70',
          visible ? 'opacity-100' : 'opacity-0',
        )}
        aria-label="Close"
        onClick={handleClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="proposal-clarifications-drawer-title"
        className={cn(
          'absolute inset-y-6 end-6 flex flex-col overflow-hidden',
          SIZE_CLASS.lg,
          'rounded-2xl border border-brand-border bg-clm-surface dark:bg-clm-surface shadow-2xl',
          'transition-transform duration-200 ease-out',
          visible ? 'translate-x-0 opacity-100' : 'translate-x-6 opacity-0',
        )}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-brand-border bg-clm-surface px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2
              id="proposal-clarifications-drawer-title"
              className="text-base font-semibold text-foreground"
            >
              {t('proposals:clarifications.title', { defaultValue: 'Clarifications' })}
            </h2>
            <p className="mt-0.5 text-xs text-brand-muted">
              {(vendorClarsToShow.length + proposalClarsToShow.length || allClarifications.length)}{' '}
              {(vendorClarsToShow.length + proposalClarsToShow.length || allClarifications.length) === 1
                ? t('proposals:clarifications.singular', { defaultValue: 'question' })
                : t('proposals:clarifications.plural', { defaultValue: 'questions' })}
            </p>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 shrink-0"
            onClick={handleClose}
            aria-label="Close"
          >
            <XMarkIcon className="h-5 w-5" aria-hidden />
          </Button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto bg-clm-surface p-4">
          {/* New Layout: Evaluator → Vendor first, then Vendor → Requestor */}
          <div className="space-y-6">
            {/* TOP: Evaluator → Vendor (only if exists) */}
            {proposalClarsToShow.length > 0 && (() => {
              const counts = getDetailedCounts(proposalClarsToShow);
              return (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-foreground">
                      Evaluator <span className="text-brand-ink/45">→</span> Vendor
                    </h3>
                    <div className="flex gap-1.5">
                      {counts.open > 0 && (
                        <span className="rounded-full bg-sky-100 dark:bg-sky-900/50 px-2 py-0.5 text-xs font-medium text-sky-800">
                          Open: {counts.open}
                        </span>
                      )}
                      {counts.responded > 0 && (
                        <span className="rounded-full bg-emerald-100 dark:bg-emerald-900/50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                          Answered: {counts.responded}
                        </span>
                      )}
                      {counts.closed > 0 && (
                        <span className="rounded-full bg-red-100 dark:bg-red-900/50 px-2 py-0.5 text-xs font-medium text-red-800">
                          Closed: {counts.closed}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="space-y-3">
                    {proposalClarsToShow
                      .slice()
                      .sort(
                        (a, b) =>
                          new Date(b.createdAt || 0).getTime() -
                          new Date(a.createdAt || 0).getTime(),
                      )
                      .map((item) => (
                        <ClarificationItem
                          key={item.clarificationId}
                          item={item}
                          sectionType="evaluator-vendor"
                        />
                      ))}
                  </div>
                </div>
              );
            })()}

            {/* BOTTOM: Vendor → Requestor (render if exists or if can add clarification) */}
            {(vendorClarsToShow.length > 0 || canAddClarification) && (() => {
              const counts = vendorClarsToShow.length > 0 ? getDetailedCounts(vendorClarsToShow) : { open: 0, responded: 0, closed: 0 };
              return (
                <>
                  {proposalClarsToShow.length > 0 && <div className="border-t border-brand-border" />}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-foreground">
                        Vendor <span className="text-brand-ink/45">→</span> Requestor
                      </h3>
                      {vendorClarsToShow.length > 0 && (
                        <div className="flex gap-1.5">
                          {counts.open > 0 && (
                            <span className="rounded-full bg-emerald-100 dark:bg-emerald-900/50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                              Open: {counts.open}
                            </span>
                          )}
                          {counts.responded > 0 && (
                            <span className="rounded-full bg-sky-100 dark:bg-sky-900/50 px-2 py-0.5 text-xs font-medium text-sky-800">
                              Answered: {counts.responded}
                            </span>
                          )}
                          {counts.closed > 0 && (
                            <span className="rounded-full bg-red-100 dark:bg-red-900/50 px-2 py-0.5 text-xs font-medium text-red-800">
                              Closed: {counts.closed}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    {canAddClarification && (
                      <NewClarificationForm rfpSubmissionId={rfpSubmissionId} onSuccess={() => { }} />
                    )}
                    {vendorClarsToShow.length > 0 && (
                      <div className="space-y-3">
                        {vendorClarsToShow
                          .slice()
                          .sort(
                            (a, b) =>
                              new Date(b.createdAt || 0).getTime() -
                              new Date(a.createdAt || 0).getTime(),
                          )
                          .map((item) => (
                            <ClarificationItem
                              key={item.clarificationId}
                              item={item}
                              sectionType="vendor-requestor"
                            />
                          ))}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}

            {/* Empty State: Show only if both sections are empty */}
            {proposalClarsToShow.length === 0 && vendorClarsToShow.length === 0 && (
              <div className="rounded-lg border border-dashed border-brand-border bg-brand-hover p-6 text-center">
                <p className="text-xs text-brand-muted">No clarifications yet</p>
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
