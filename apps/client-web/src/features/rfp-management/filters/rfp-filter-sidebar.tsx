import React, { useEffect, useState } from 'react';
import { useTranslation } from '@clm/language';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { Button } from '../../form-builder/ui/button.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import { umInputClass } from '../../user-management/components/shared/um-styles.js';
import {
  EMPTY_RFP_FILTERS,
  type RfpListFilters,
  validateRfpFilters,
} from './rfp-list-filters.js';

type Props = {
  open: boolean;
  value: RfpListFilters;
  departments: string[];
  statuses: string[];
  onClose: () => void;
  onApply: (filters: RfpListFilters) => void;
  onClear: () => void;
};

export function RfpFilterSidebar({
  open,
  value,
  departments,
  statuses,
  onClose,
  onApply,
  onClear,
}: Props): React.ReactElement {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value);
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) {
      setVisible(false);
      return;
    }
    setDraft(value);
    setError(false);
    setRendered(true);
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => setVisible(true)),
    );
    return () => cancelAnimationFrame(frame);
  }, [open, value]);

  if (!rendered) return <></>;

  const patch = (next: Partial<RfpListFilters>) => {
    setDraft((current) => ({ ...current, ...next }));
    setError(false);
  };

  const apply = () => {
    if (validateRfpFilters(draft)) {
      setError(true);
      return;
    }
    onApply(draft);
    onClose();
  };

  const clear = () => {
    setDraft(EMPTY_RFP_FILTERS);
    setError(false);
    onClear();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal
      aria-hidden={!visible}
    >
      <button
        type="button"
        className={`absolute inset-0 bg-black/40 transition-opacity duration-300 ${
          visible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        aria-label={t('rfp:filters.close', { defaultValue: 'Close filters' })}
        onClick={onClose}
      />
      <aside
        className={`relative flex h-full w-full max-w-[360px] flex-col border-l border-brand-border bg-clm-surface dark:bg-clm-surface shadow-xl transition-transform duration-300 ${
          visible ? 'translate-x-0' : 'translate-x-full'
        }`}
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget && !open) setRendered(false);
        }}
      >
        <header className="flex shrink-0 items-center justify-between border-b border-brand-border px-4 py-3">
          <h2 className="text-base font-semibold text-foreground">
            {t('rfp:filters.title', { defaultValue: 'RFP filters' })}
          </h2>
          <button
            type="button"
            className="cursor-pointer rounded-md p-1.5 text-brand-muted hover:bg-brand-hover hover:text-foreground"
            aria-label={t('rfp:filters.close', {
              defaultValue: 'Close filters',
            })}
            onClick={onClose}
          >
            <XMarkIcon className="h-5 w-5" aria-hidden />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 scrollbar-none">
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-brand-ink/70">
              {t('rfp:fields.status', { defaultValue: 'Status' })}
            </span>
            <UmSelect
              value={draft.status}
              onChange={(status) =>
                patch({ status: status as RfpListFilters['status'] })
              }
              options={[
                {
                  id: '',
                  label: t('rfp:list.filterAll', {
                    defaultValue: 'All statuses',
                  }),
                },
                ...statuses.map((status) => ({
                  id: status,
                  label: t(`rfp:status.${status.replace(/ /g, '_')}`),
                })),
              ]}
              aria-label={t('rfp:fields.status', { defaultValue: 'Status' })}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-brand-ink/70">
              {t('rfp:fields.department')}
            </span>
            <UmSelect
              value={draft.department}
              onChange={(department) => patch({ department })}
              options={[
                {
                  id: '',
                  label: t('rfp:filters.allDepartments', {
                    defaultValue: 'All departments',
                  }),
                },
                ...departments.map((department) => ({
                  id: department,
                  label: department,
                })),
              ]}
              aria-label={t('rfp:fields.department')}
            />
          </label>

          <div className="grid gap-3">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-brand-ink/70">
                {t('rfp:filters.deadlineFrom', {
                  defaultValue: 'Deadline from',
                })}
              </span>
              <input
                type="date"
                value={draft.deadlineFrom}
                max={draft.deadlineTo || undefined}
                onChange={(event) =>
                  patch({ deadlineFrom: event.target.value })
                }
                className={`${umInputClass} cursor-pointer rounded-lg`}
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-brand-ink/70">
                {t('rfp:filters.deadlineTo', {
                  defaultValue: 'Deadline to',
                })}
              </span>
              <input
                type="date"
                value={draft.deadlineTo}
                min={draft.deadlineFrom || undefined}
                onChange={(event) => patch({ deadlineTo: event.target.value })}
                className={`${umInputClass} cursor-pointer rounded-lg`}
              />
            </label>
          </div>

          {error ? (
            <p className="text-xs text-danger" role="alert">
              {t('rfp:filters.invalidDeadlineRange', {
                defaultValue:
                  'The end date must be on or after the start date.',
              })}
            </p>
          ) : null}
        </div>

        <footer className="flex shrink-0 gap-2 border-t border-brand-border px-4 py-3">
          <Button
            type="button"
            variant="outline"
            className="flex-1 cursor-pointer"
            onClick={clear}
          >
            {t('rfp:filters.clearAll', { defaultValue: 'Clear all' })}
          </Button>
          <Button type="button" className="cursor-pointer" onClick={apply}>
            {t('rfp:filters.apply', { defaultValue: 'Apply filters' })}
          </Button>
        </footer>
      </aside>
    </div>
  );
}
