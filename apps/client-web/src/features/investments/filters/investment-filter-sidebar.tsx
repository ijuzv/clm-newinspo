import { useEffect, useState, type TransitionEvent } from 'react';
import { useTranslation } from '@clm/language';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { Button } from '../../form-builder/ui/button.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import { umInputClass } from '../../user-management/components/shared/um-styles.js';
import {
  INVESTMENT_CURRENCIES,
  INVESTMENT_STATUSES,
  INVESTMENT_TYPES,
} from '../lib/types.js';
import {
  EMPTY_INVESTMENT_FILTERS,
  validateInvestmentFilters,
  type InvestmentListFilters,
} from './investment-list-filters.js';

type Props = {
  open: boolean;
  onClose: () => void;
  value: InvestmentListFilters;
  providers: string[];
  onApply: (next: InvestmentListFilters) => void;
  onClear: () => void;
};

export function InvestmentFilterSidebar({
  open,
  onClose,
  value,
  providers,
  onApply,
  onClear,
}: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<InvestmentListFilters>(value);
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

  function patch(partial: Partial<InvestmentListFilters>) {
    setDraft((prev) => ({ ...prev, ...partial }));
    setErrorKey(null);
  }

  function handleApply() {
    const err = validateInvestmentFilters(draft);
    if (err) {
      setErrorKey(err);
      return;
    }
    onApply(draft);
    onClose();
  }

  function handleClear() {
    setDraft(EMPTY_INVESTMENT_FILTERS);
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
        aria-label={t('investments:filters.close')}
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
            {t('investments:filters.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md p-1.5 text-brand-muted hover:bg-brand-hover hover:text-foreground"
            aria-label={t('investments:filters.close')}
          >
            <XMarkIcon className="h-5 w-5" aria-hidden />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 scrollbar-none">
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-brand-ink/70">
              {t('investments:fields.type')}
            </span>
            <UmSelect
              value={draft.type}
              onChange={(type) => patch({ type })}
              options={[
                { id: '', label: t('investments:filters.allTypes') },
                ...INVESTMENT_TYPES.map((id) => ({
                  id,
                  label: t(`investments:types.${id}`),
                })),
              ]}
              placeholder={t('investments:filters.allTypes')}
              aria-label={t('investments:fields.type')}
              className="w-full"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-brand-ink/70">
              {t('investments:fields.status')}
            </span>
            <UmSelect
              value={draft.status}
              onChange={(status) => patch({ status })}
              options={[
                { id: '', label: t('investments:filters.allStatuses') },
                ...INVESTMENT_STATUSES.map((id) => ({
                  id,
                  label: t(`investments:status.${id}`),
                })),
              ]}
              placeholder={t('investments:filters.allStatuses')}
              aria-label={t('investments:fields.status')}
              className="w-full"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-brand-ink/70">
              {t('investments:fields.provider')}
            </span>
            <UmSelect
              value={draft.provider}
              onChange={(provider) => patch({ provider })}
              options={[
                { id: '', label: t('investments:filters.allProviders') },
                ...providers.map((name) => ({ id: name, label: name })),
              ]}
              placeholder={t('investments:filters.allProviders')}
              aria-label={t('investments:fields.provider')}
              className="w-full"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-brand-ink/70">
              {t('investments:fields.currency')}
            </span>
            <UmSelect
              value={draft.currency}
              onChange={(currency) => patch({ currency })}
              options={[
                { id: '', label: t('investments:filters.allCurrencies') },
                ...INVESTMENT_CURRENCIES.map((id) => ({
                  id,
                  label: id,
                })),
              ]}
              placeholder={t('investments:filters.allCurrencies')}
              aria-label={t('investments:fields.currency')}
              className="w-full"
            />
          </label>

          <div className="grid grid-cols-1 gap-3">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-brand-ink/70">
                {t('investments:fields.investmentDate')}
              </span>
              <input
                type="date"
                value={draft.investmentDate}
                max={draft.maturityDate || undefined}
                onChange={(e) => {
                  const next = e.target.value;
                  if (
                    draft.maturityDate &&
                    next &&
                    next > draft.maturityDate
                  ) {
                    return;
                  }
                  patch({ investmentDate: next });
                }}
                className={`${umInputClass} cursor-pointer rounded-lg`}
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-brand-ink/70">
                {t('investments:fields.maturityDate')}
              </span>
              <input
                type="date"
                value={draft.maturityDate}
                min={draft.investmentDate || undefined}
                onChange={(e) => {
                  const next = e.target.value;
                  if (
                    draft.investmentDate &&
                    next &&
                    next < draft.investmentDate
                  ) {
                    return;
                  }
                  patch({ maturityDate: next });
                }}
                className={`${umInputClass} cursor-pointer rounded-lg`}
              />
            </label>
          </div>

          {errorKey === 'dateRange' ? (
            <p className="text-xs text-danger" role="alert">
              {t('investments:filters.errors.dateRange')}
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
            {t('investments:filters.clearAll')}
          </Button>
          <Button
            type="button"
            variant="default"
            className="cursor-pointer"
            onClick={handleApply}
          >
            {t('investments:filters.apply')}
          </Button>
        </footer>
      </aside>
    </div>
  );
}
