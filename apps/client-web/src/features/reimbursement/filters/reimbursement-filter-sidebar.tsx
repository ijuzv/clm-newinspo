import { useEffect, useState, type TransitionEvent } from 'react';
import { useTranslation } from '@clm/language';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { Button } from '../../form-builder/ui/button.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import { umInputClass } from '../../user-management/components/shared/um-styles.js';
import {
  REIMBURSEMENT_STATUSES,
  REIMBURSEMENT_TYPES,
} from '../lib/types.js';
import {
  EMPTY_REIMBURSEMENT_FILTERS,
  validateReimbursementFilters,
  type ReimbursementListFilters,
} from './reimbursement-list-filters.js';

type Props = {
  open: boolean;
  onClose: () => void;
  value: ReimbursementListFilters;
  requestors: string[];
  onApply: (next: ReimbursementListFilters) => void;
  onClear: () => void;
};

export function ReimbursementFilterSidebar({
  open,
  onClose,
  value,
  requestors,
  onApply,
  onClear,
}: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<ReimbursementListFilters>(value);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!open) {
      setVisible(false);
      return;
    }
    setDraft(value);
    setErrorKey(null);
    setRendered(true);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setVisible(true));
    });
    return () => cancelAnimationFrame(id);
  }, [open, value]);

  function handlePanelTransitionEnd(event: TransitionEvent<HTMLElement>) {
    if (event.target !== event.currentTarget) return;
    if (!open) setRendered(false);
  }

  if (!rendered) return null;

  function patch(partial: Partial<ReimbursementListFilters>) {
    setDraft((prev) => ({ ...prev, ...partial }));
    setErrorKey(null);
  }

  function handleApply() {
    const err = validateReimbursementFilters(draft);
    if (err) {
      setErrorKey(err);
      return;
    }
    onApply(draft);
    onClose();
  }

  function handleClear() {
    setDraft(EMPTY_REIMBURSEMENT_FILTERS);
    setErrorKey(null);
    onClear();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal
      aria-hidden={!visible}
    >
      <button
        type="button"
        className={`absolute inset-0 bg-black/40 transition-opacity duration-300 ease-out ${
          visible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        aria-label={t('reimbursement:filters.close')}
        onClick={onClose}
        tabIndex={visible ? 0 : -1}
      />
      <aside
        onTransitionEnd={handlePanelTransitionEnd}
        className={`relative flex h-full w-full max-w-[360px] flex-col border-l border-brand-border bg-clm-surface shadow-xl transition-transform duration-300 ease-out dark:bg-clm-surface ${
          visible ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <header className="flex shrink-0 items-center justify-between border-b border-brand-border px-4 py-3">
          <h2 className="text-base font-semibold text-foreground">
            {t('reimbursement:filters.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md p-1.5 text-brand-muted hover:bg-brand-hover hover:text-foreground"
            aria-label={t('reimbursement:filters.close')}
          >
            <XMarkIcon className="h-5 w-5" aria-hidden />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 scrollbar-none">
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-brand-ink/70">
              {t('reimbursement:fields.type')}
            </span>
            <UmSelect
              value={draft.type}
              onChange={(type) => patch({ type })}
              options={[
                { id: '', label: t('reimbursement:filters.allTypes') },
                ...REIMBURSEMENT_TYPES.map((id) => ({
                  id,
                  label: t(`reimbursement:types.${id}`),
                })),
              ]}
              placeholder={t('reimbursement:filters.allTypes')}
              aria-label={t('reimbursement:fields.type')}
              className="w-full"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-brand-ink/70">
              {t('reimbursement:fields.status')}
            </span>
            <UmSelect
              value={draft.status}
              onChange={(status) => patch({ status })}
              options={[
                { id: '', label: t('reimbursement:filters.allStatuses') },
                ...REIMBURSEMENT_STATUSES.map((id) => ({
                  id,
                  label: t(`reimbursement:status.${id}`),
                })),
              ]}
              placeholder={t('reimbursement:filters.allStatuses')}
              aria-label={t('reimbursement:fields.status')}
              className="w-full"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-brand-ink/70">
              {t('reimbursement:fields.requestor')}
            </span>
            <UmSelect
              value={draft.requestor}
              onChange={(requestor) => patch({ requestor })}
              options={[
                { id: '', label: t('reimbursement:filters.allRequestors') },
                ...requestors.map((name) => ({ id: name, label: name })),
              ]}
              placeholder={t('reimbursement:filters.allRequestors')}
              aria-label={t('reimbursement:fields.requestor')}
              className="w-full"
            />
          </label>

          <div className="grid grid-cols-1 gap-3">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-brand-ink/70">
                {t('reimbursement:filters.dateFrom')}
              </span>
              <input
                type="date"
                value={draft.dateFrom}
                max={draft.dateTo || undefined}
                onChange={(e) => {
                  const next = e.target.value;
                  if (draft.dateTo && next && next > draft.dateTo) return;
                  patch({ dateFrom: next });
                }}
                className={`${umInputClass} cursor-pointer rounded-lg`}
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-brand-ink/70">
                {t('reimbursement:filters.dateTo')}
              </span>
              <input
                type="date"
                value={draft.dateTo}
                min={draft.dateFrom || undefined}
                onChange={(e) => {
                  const next = e.target.value;
                  if (draft.dateFrom && next && next < draft.dateFrom) return;
                  patch({ dateTo: next });
                }}
                className={`${umInputClass} cursor-pointer rounded-lg`}
              />
            </label>
          </div>

          {errorKey === 'dateRange' ? (
            <p className="text-xs text-danger" role="alert">
              {t('reimbursement:filters.errors.dateRange')}
            </p>
          ) : null}
        </div>

        <footer className="flex shrink-0 gap-2 border-t border-brand-border px-4 py-3">
          <Button
            type="button"
            variant="outline"
            className="flex-1 cursor-pointer"
            onClick={handleClear}
          >
            {t('reimbursement:filters.clearAll')}
          </Button>
          <Button
            type="button"
            variant="default"
            className="cursor-pointer"
            onClick={handleApply}
          >
            {t('reimbursement:filters.apply')}
          </Button>
        </footer>
      </aside>
    </div>
  );
}
