import React, { useEffect, useState } from 'react';
import { useTranslation } from '@clm/language';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { CURRENCY_CODES } from '../../../form-builder/lib/currency-codes.js';
import { Button } from '../../../form-builder/ui/button.js';
import { UmSelect } from '../../../user-management/components/shared/um-select.js';
import {
  umInputClass,
} from '../../../user-management/components/shared/um-styles.js';
import {
  EMPTY_CONTRACT_FILTERS,
  type ContractFilterOption,
  type ContractListFilters,
  validateContractFilters,
} from './contract-list-filters.js';
import { MultiSelectField } from './multi-select-field.js';

type ContractFilterSidebarProps = {
  open: boolean;
  onClose: () => void;
  value: ContractListFilters;
  onApply: (next: ContractListFilters) => void;
  onClear: () => void;
  departments: ContractFilterOption[];
  vendors: ContractFilterOption[];
};

export function ContractFilterSidebar({
  open,
  onClose,
  value,
  onApply,
  onClear,
  departments,
  vendors,
}: ContractFilterSidebarProps): React.ReactElement {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<ContractListFilters>(value);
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

  function handlePanelTransitionEnd(
    event: React.TransitionEvent<HTMLElement>,
  ) {
    if (event.target !== event.currentTarget) return;
    if (!open) setRendered(false);
  }

  if (!rendered) return <></>;

  function patch(partial: Partial<ContractListFilters>) {
    setDraft((prev) => ({ ...prev, ...partial }));
    setErrorKey(null);
  }

  function handleApply() {
    const err = validateContractFilters(draft);
    if (err) {
      setErrorKey(err);
      return;
    }
    onApply(draft);
    onClose();
  }

  function handleClear() {
    setDraft(EMPTY_CONTRACT_FILTERS);
    setErrorKey(null);
    onClear();
  }

  const errorMessage =
    errorKey === 'dateRange'
      ? t('contracts:filters.errors.dateRange')
      : errorKey === 'budgetMinMax'
        ? t('contracts:filters.errors.budgetMinMax')
        : errorKey === 'invalidBudgetMin' || errorKey === 'invalidBudgetMax'
          ? t('contracts:filters.errors.invalidBudget')
          : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal
      aria-hidden={!visible}
    >
      <button
        type="button"
        className={`absolute inset-0 bg-black/40 transition-opacity duration-300 ease-out ${visible ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        aria-label={t('contracts:filters.close')}
        onClick={onClose}
        tabIndex={visible ? 0 : -1}
      />
      <aside
        onTransitionEnd={handlePanelTransitionEnd}
        className={`relative flex h-full w-full max-w-[360px] flex-col border-l border-brand-border bg-clm-surface dark:bg-clm-surface shadow-xl transition-transform duration-300 ease-out ${visible ? 'translate-x-0' : 'translate-x-full'
          }`}
      >
        <header className="border-brand-border flex shrink-0 items-center justify-between border-b px-4 py-3">
          <h2 className="text-foreground text-base font-semibold">
            {t('contracts:filters.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-brand-muted hover:bg-brand-hover hover:text-foreground cursor-pointer rounded-md p-1.5"
            aria-label={t('contracts:filters.close')}
          >
            <XMarkIcon className="h-5 w-5" aria-hidden />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto scrollbar-none px-4 py-4">
          <MultiSelectField
            label={t('contracts:department')}
            options={departments}
            selectedIds={draft.departmentIds}
            onChange={(departmentIds) => patch({ departmentIds })}
            placeholder={t('contracts:selectDepartment')}
          />

          <MultiSelectField
            label={t('contracts:vendor')}
            options={vendors}
            selectedIds={draft.vendorIds}
            onChange={(vendorIds) => patch({ vendorIds })}
            searchable
            searchPlaceholder={t('contracts:filters.searchVendor')}
            placeholder={t('contracts:selectVendor')}
          />

          <div className="space-y-1.5">
            <span className="text-brand-ink/70 text-xs font-medium">
              {t('contracts:filters.budget')}
            </span>
            <div className="grid grid-cols-[1fr_1fr] gap-2">
              <label className="space-y-1">
                <span className="text-brand-muted text-[11px]">
                  {t('contracts:filters.budgetMin')}
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={draft.budgetMin}
                  onChange={(e) => patch({ budgetMin: e.target.value })}
                  className={`${umInputClass} cursor-text rounded-lg`}
                />
              </label>
              <label className="space-y-1">
                <span className="text-brand-muted text-[11px]">
                  {t('contracts:filters.budgetMax')}
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={draft.budgetMax}
                  onChange={(e) => patch({ budgetMax: e.target.value })}
                  className={`${umInputClass} cursor-text rounded-lg`}
                />
              </label>
            </div>
            <div className="mt-1 space-y-1">
              <span className="text-brand-muted text-[11px]">
                {t('contracts:filters.currency')}
              </span>
              <UmSelect
                value={draft.budgetCurrency}
                onChange={(budgetCurrency) => patch({ budgetCurrency })}
                aria-label={t('contracts:filters.currency')}
                options={CURRENCY_CODES.map((c) => ({
                  id: c.code,
                  label: `${c.symbol} ${c.code} — ${c.name}`,
                }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <label className="space-y-1.5">
              <span className="text-brand-ink/70 text-xs font-medium">
                {t('contracts:contractStartDate')}
              </span>
              <input
                type="date"
                value={draft.contractStartDate}
                max={draft.contractEndDate || undefined}
                onChange={(e) => {
                  const next = e.target.value;
                  if (
                    draft.contractEndDate &&
                    next &&
                    next > draft.contractEndDate
                  ) {
                    return;
                  }
                  patch({ contractStartDate: next });
                }}
                className={`${umInputClass} cursor-pointer rounded-lg`}
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-brand-ink/70 text-xs font-medium">
                {t('contracts:contractEndDate')}
              </span>
              <input
                type="date"
                value={draft.contractEndDate}
                min={draft.contractStartDate || undefined}
                onChange={(e) => {
                  const next = e.target.value;
                  if (
                    draft.contractStartDate &&
                    next &&
                    next < draft.contractStartDate
                  ) {
                    return;
                  }
                  patch({ contractEndDate: next });
                }}
                className={`${umInputClass} cursor-pointer rounded-lg`}
              />
            </label>
          </div>

          {errorMessage ? (
            <p className="text-danger text-xs" role="alert">
              {errorMessage}
            </p>
          ) : null}
        </div>

        <footer className="border-brand-border flex shrink-0 gap-2 border-t px-4 py-3">
          <Button
            type="button"
            variant="outline"
            className="flex-1 cursor-pointer"
            onClick={handleClear}
          >
            {t('contracts:filters.clearAll')}
          </Button>
          <Button
            type="button"
            variant="default"
            className="cursor-pointer"
            onClick={handleApply}
          >
            {t('contracts:filters.apply')}
          </Button>
        </footer>
      </aside>
    </div>
  );
}
