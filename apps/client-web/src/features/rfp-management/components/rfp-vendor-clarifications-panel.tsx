import { useState } from 'react';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { Textarea } from '../../form-builder/ui/textarea.js';
import { toast } from '../../form-builder/lib/toast.js';
import { useRespondProposalClarification } from '../../proposals/api/queries.js';
import type {
  ProposalClarificationItem,
} from '../../proposals/api/proposals-clarifications-api.js';
import { formatDate } from '../../proposals/lib/format.js';
import {
  clarificationCardToneClass,
  clarificationDirection,
  documentMatchesSender,
  isOpenClarificationStatus,
  splitClarificationMessages,
} from '../lib/clarification-messages.js';
import { ClarificationStatusBadge } from './rfp-badges.js';
import { DetailItem, FormSection } from './procurement-ui.js';
import { ClarificationAttachmentList } from '../../proposals/components/clarification-attachment-list.js';
import {
  CategorizedFileUploadField,
  toClarificationDocumentPayloads,
  type CategorizedFileRef,
} from '../../proposals/components/categorized-file-upload-field.js';
import {
  clarificationCategoryLabel,
} from '../../proposals/components/clarification-category-field.js';
import { PDF_DOC_ACCEPT } from '../../../components/FileUploadField.js';

function toUiStatus(status: string): 'open' | 'closed' {
  return isOpenClarificationStatus(status) ? 'open' : 'closed';
}

function ClarificationCard({
  item,
  canRespond,
  onRespond,
}: {
  item: ProposalClarificationItem;
  canRespond: boolean;
  onRespond: (
    id: string,
    message: string,
    documents?: ReturnType<typeof toClarificationDocumentPayloads>,
  ) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const [files, setFiles] = useState<CategorizedFileRef[]>([]);
  const [busy, setBusy] = useState(false);
  const open = isOpenClarificationStatus(item.status);
  const { question, response } = splitClarificationMessages(item.messages);
  const direction = clarificationDirection(question?.senderType);
  const showReplyForm = canRespond && open && direction === 'vendor_to_owner';
  const allDocs = item.documents ?? [];
  const questionDocs = allDocs.filter((d) =>
    question
      ? documentMatchesSender(d.direction, question.senderType)
      : false,
  );
  const responseDocs = allDocs.filter((d) =>
    response
      ? documentMatchesSender(d.direction, response.senderType)
      : false,
  );
  const orphanDocs = allDocs.filter(
    (d) =>
      !(question && documentMatchesSender(d.direction, question.senderType)) &&
      !(response && documentMatchesSender(d.direction, response.senderType)),
  );
  // No direction metadata — still surface every file under the question.
  const fallbackDocs =
    !questionDocs.length && !responseDocs.length && !orphanDocs.length
      ? allDocs
      : orphanDocs;
  const categoryName = clarificationCategoryLabel(item);

  async function send(): Promise<void> {
    if (!draft.trim()) return;
    setBusy(true);
    try {
      await onRespond(
        item.clarificationId,
        draft.trim(),
        toClarificationDocumentPayloads(
          files,
          item.categoryId ?? undefined,
        ),
      );
      setDraft('');
      setFiles([]);
      toast.success(
        t('proposals:clarifications.replySent', { defaultValue: 'Reply sent' }),
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t('proposals:clarifications.replyFailed', {
              defaultValue: 'Reply failed',
            }),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={`rounded-xl border p-3 sm:p-4 ${clarificationCardToneClass(item.status)}`}
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm font-semibold text-primary">
          {item.subject}
        </p>
        <ClarificationStatusBadge status={toUiStatus(item.status)} />
      </div>

      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <DetailItem
          label={t('rfp:sim.clarifications.askedBy')}
          value={question?.senderName ?? item.vendor?.name ?? '—'}
        />
        <DetailItem
          label={t('rfp:sim.clarifications.askedAt')}
          value={formatDate(item.createdAt ?? question?.createdAt)}
        />
        {categoryName ? (
          <DetailItem
            label={t('rfp:sim.clarifications.category', {
              defaultValue: 'Category',
            })}
            value={categoryName}
          />
        ) : null}
        <DetailItem
          label={t('rfp:sim.clarifications.direction')}
          value={t(`rfp:sim.direction.${direction}`, {
            defaultValue: direction.replace(/_/g, ' '),
          })}
          fullWidth
        />
        <DetailItem
          label={t('rfp:sim.clarifications.question')}
          value={
            <div className="space-y-2">
              <span className="whitespace-pre-wrap">
                “{question?.message ?? item.subject}”
              </span>
              <ClarificationAttachmentList documents={questionDocs} />
            </div>
          }
          fullWidth
        />
        <DetailItem
          label={t('rfp:sim.clarifications.response')}
          value={
            <div className="space-y-2">
              {response?.message ? (
                <span className="whitespace-pre-wrap">
                  “{response.message}”
                </span>
              ) : showReplyForm ? (
                <span className="text-brand-muted">
                  {t('rfp:sim.clarifications.awaiting')}
                </span>
              ) : (
                t('rfp:sim.clarifications.awaiting')
              )}
              <ClarificationAttachmentList documents={responseDocs} />
            </div>
          }
          fullWidth
        />
        {fallbackDocs.length ? (
          <DetailItem
            label={t('rfp:sim.clarifications.attachment', {
              defaultValue: 'Attachments',
            })}
            fullWidth
            value={<ClarificationAttachmentList documents={fallbackDocs} />}
          />
        ) : null}
        {response?.createdAt ? (
          <DetailItem
            label={t('rfp:sim.clarifications.respondedAt')}
            value={formatDate(response.createdAt)}
          />
        ) : null}
        {item.closedAt ? (
          <DetailItem
            label={t('rfp:sim.clarifications.closedAt', {
              defaultValue: 'Closed At',
            })}
            value={
              <span className="inline-flex rounded-md bg-red-100 px-2 py-0.5 text-sm font-medium text-red-800">
                {formatDate(item.closedAt)}
              </span>
            }
          />
        ) : null}
      </dl>

      {showReplyForm ? (
        <div className="mt-3 space-y-2 border-t border-brand-border pt-3">
          <p className="text-xs text-brand-muted">
            {t('proposals:clarifications.categoryLocked', {
              defaultValue: 'You can answer and add files. Category cannot be changed.',
            })}
          </p>
          <label
            htmlFor={`vendor-clarification-reply-${item.clarificationId}`}
            className="text-xs font-medium text-foreground"
          >
            {t('rfp:sim.clarifications.responseLabel', {
              defaultValue: 'Response',
            })}
            <span className="ms-0.5 text-red-600" aria-hidden>
              *
            </span>
          </label>
          <Textarea
            id={`vendor-clarification-reply-${item.clarificationId}`}
            rows={3}
            value={draft}
            disabled={busy}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t('rfp:sim.clarifications.replyPlaceholder', {
              defaultValue: 'Write a response…',
            })}
          />
          <CategorizedFileUploadField
            value={files}
            onChange={setFiles}
            hideCategory
            fieldId={`vendor-clarification-reply-${item.clarificationId}`}
            folder="RFPClarifications"
            accept={PDF_DOC_ACCEPT}
            multiple
            disabled={busy}
          />
          <Button
            size="sm"
            className="cursor-pointer"
            disabled={busy || !draft.trim()}
            onClick={() => void send()}
          >
            {busy
              ? t('common:saving', { defaultValue: 'Saving…' })
              : t('rfp:sim.clarifications.reply', {
                  defaultValue: 'Send response',
                })}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** Body for Vendor Invitation → View clarifications drawer. */
export function RfpVendorClarificationsPanel({
  rfpId,
  vendorName,
  items,
  loading,
  errorMessage,
  canRespond = false,
}: {
  rfpId: string;
  vendorName: string;
  items: ProposalClarificationItem[];
  loading: boolean;
  errorMessage?: string | null;
  canRespond?: boolean;
}) {
  const { t } = useTranslation();
  const respondMutation = useRespondProposalClarification();

  if (loading) {
    return (
      <p className="text-sm text-brand-muted">
        {t('common:loading', { defaultValue: 'Loading…' })}
      </p>
    );
  }

  if (errorMessage) {
    return <p className="text-sm text-danger">{errorMessage}</p>;
  }

  if (!items.length) {
    return (
      <p className="text-sm text-brand-muted">
        {t('rfp:sim.clarifications.empty', {
          defaultValue: 'No clarifications.',
        })}
      </p>
    );
  }

  return (
    <FormSection title={vendorName} accent="violet">
      <div className="space-y-3 sm:space-y-4">
        {items.map((item) => (
          <ClarificationCard
            key={item.clarificationId}
            item={item}
            canRespond={canRespond}
            onRespond={async (id, message, documents) => {
              await respondMutation.mutateAsync({
                rfpSubmissionId: rfpId,
                clarificationId: id,
                message,
                documents,
              });
            }}
          />
        ))}
      </div>
    </FormSection>
  );
}
