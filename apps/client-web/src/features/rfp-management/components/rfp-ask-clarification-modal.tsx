import { useEffect } from 'react';
import { format } from 'date-fns';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { Calendar } from '../../form-builder/ui/calendar.js';
import { Input } from '../../form-builder/ui/input.js';
import { Label } from '../../form-builder/ui/label.js';
import { Textarea } from '../../form-builder/ui/textarea.js';
import { claimOverlay } from '../../../lib/exclusive-overlay.js';
import { fieldDateInputClass } from '../../../lib/field-styles.js';
import { PDF_DOC_ACCEPT } from '../../../components/FileUploadField.js';
import {
  CategorizedFileUploadField,
  type CategorizedFileRef,
} from '../../proposals/components/categorized-file-upload-field.js';
import { ClarificationCategoryField } from '../../proposals/components/clarification-category-field.js';

function openNativeDatePicker(el: HTMLInputElement): void {
  claimOverlay(() => {});
  if (typeof el.showPicker === 'function') {
    try {
      el.showPicker();
    } catch {
      /* unsupported — native control still works */
    }
  }
}

export function RfpAskClarificationModal({
  open,
  subject,
  detail,
  endDate,
  files,
  busy = false,
  showCategoryError = false,
  categoryId,
  onCategoryChange,
  onSubjectChange,
  onDetailChange,
  onEndDateChange,
  onFilesChange,
  onClose,
  onSubmit,
}: {
  open: boolean;
  subject: string;
  detail: string;
  endDate: string;
  files: CategorizedFileRef[];
  busy?: boolean;
  showCategoryError?: boolean;
  categoryId: string;
  onCategoryChange: (value: string) => void;
  onSubjectChange: (value: string) => void;
  onDetailChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onFilesChange: (files: CategorizedFileRef[]) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const { t } = useTranslation();
  const canSubmit =
    Boolean(subject.trim()) &&
    Boolean(detail.trim()) &&
    Boolean(endDate.trim()) &&
    Boolean(categoryId.trim()) &&
    !busy;

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4"
      role="presentation"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/45"
        aria-label={t('rfp:sim.actions.cancel')}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="clarify-modal-title"
        className="relative z-10 flex max-h-[min(92vh,44rem)] w-[min(100%,36rem)] flex-col rounded-xl border border-brand-border bg-clm-surface shadow-xl dark:bg-clm-surface"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-brand-border px-4 py-3">
          <div className="min-w-0">
            <h2
              id="clarify-modal-title"
              className="text-base font-semibold text-foreground"
            >
              {t('rfp:sim.evaluate.askClarification', {
                defaultValue: 'Ask Clarification',
              })}
            </h2>
            <p className="mt-0.5 text-xs text-brand-muted">
              {t('rfp:sim.evaluate.askClarificationHint', {
                defaultValue:
                  'Send a clarification request to the vendor before the end date.',
              })}
            </p>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 shrink-0"
            disabled={busy}
            onClick={onClose}
            aria-label="Close"
          >
            <XMarkIcon className="h-5 w-5" aria-hidden />
          </Button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
          <ClarificationCategoryField
            id="clarify-category"
            value={categoryId}
            onChange={onCategoryChange}
            disabled={busy}
            invalid={showCategoryError}
          />
          <div className="space-y-1">
            <Label htmlFor="clarify-subject" className="text-xs font-medium">
              {t('rfp:sim.evaluate.subject', { defaultValue: 'Subject' })}
              <span className="ms-0.5 text-red-600" aria-hidden>
                *
              </span>
            </Label>
            <Input
              id="clarify-subject"
              className="h-9 text-sm"
              placeholder={t('rfp:sim.evaluate.subjectPlaceholder', {
                defaultValue: 'Subject of your question...',
              })}
              value={subject}
              onChange={(e) => onSubjectChange(e.target.value)}
              disabled={busy}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="clarify-detail" className="text-xs font-medium">
              {t('rfp:sim.evaluate.comments', { defaultValue: 'Comments' })}
              <span className="ms-0.5 text-red-600" aria-hidden>
                *
              </span>
            </Label>
            <Textarea
              id="clarify-detail"
              rows={3}
              className="resize-none text-sm"
              placeholder={t('rfp:sim.evaluate.detailPlaceholder', {
                defaultValue: 'Describe your question in detail...',
              })}
              value={detail}
              onChange={(e) => onDetailChange(e.target.value)}
              disabled={busy}
            />
          </div>

          <div className="space-y-1">
            <Label id="clarify-end-date-label" className="text-xs font-medium">
              {t('rfp:sim.evaluate.clarificationEndDate', {
                defaultValue: 'Clarification end date',
              })}
              <span className="ms-0.5 text-red-600" aria-hidden>
                *
              </span>
            </Label>
            <Calendar
              mode="single"
              selected={endDate || undefined}
              disabled={busy}
              className={`h-9 ${fieldDateInputClass}`}
              onSelect={(d) => {
                onEndDateChange(d ? format(d, 'yyyy-MM-dd') : '');
              }}
              onClick={(e) => {
                if (busy) return;
                openNativeDatePicker(e.currentTarget);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-medium">
              {t('proposals:clarifications.attachments', {
                defaultValue: 'Attachments',
              })}
            </Label>
            <CategorizedFileUploadField
              value={files}
              onChange={onFilesChange}
              hideCategory
              fieldId="evaluator-clarification-docs"
              folder="RFPClarifications"
              accept={PDF_DOC_ACCEPT}
              multiple
              disabled={busy}
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-brand-border px-4 py-3">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-9 min-w-[5.5rem]"
            disabled={busy}
            onClick={onClose}
          >
            {t('rfp:sim.actions.cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="success"
            className="h-9 min-w-[5.5rem]"
            disabled={!canSubmit}
            onClick={onSubmit}
          >
            {busy
              ? t('common:saving', { defaultValue: 'Saving…' })
              : t('rfp:sim.actions.submit', { defaultValue: 'Submit' })}
          </Button>
        </div>
      </div>
    </div>
  );
}
