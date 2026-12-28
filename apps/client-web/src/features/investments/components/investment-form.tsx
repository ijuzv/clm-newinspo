import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Input, Label } from '@heroui/react';
import { DocumentIcon, TrashIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { RequiredLabel } from '../../user-management/components/shared/entity-ui.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';
import {
  umFieldErrorClass,
  umFormGridClass,
  umFormSectionClass,
  umInputClass,
  umInputErrorClass,
  umTextareaClass,
} from '../../user-management/components/shared/um-styles.js';
import { formatDate, formatFileSize } from '../lib/format.js';
import {
  createInvestment,
  updateInvestment,
} from '../lib/store.js';
import {
  INVESTMENT_CURRENCIES,
  INVESTMENT_TYPES,
  type Investment,
  type InvestmentDocument,
  type InvestmentFormValues,
} from '../lib/types.js';

function emptyValues(): InvestmentFormValues {
  return {
    name: '',
    type: '',
    provider: '',
    referenceNumber: '',
    description: '',
    amount: '',
    currency: 'INR',
    interestRate: '',
    expectedReturn: '',
    investmentDate: '',
    maturityDate: '',
    documents: [],
  };
}

function fromInvestment(row: Investment): InvestmentFormValues {
  return {
    name: row.name,
    type: row.type,
    provider: row.provider,
    referenceNumber: row.referenceNumber,
    description: row.description,
    amount: String(row.amount),
    currency: row.currency,
    interestRate: row.interestRate == null ? '' : String(row.interestRate),
    expectedReturn:
      row.expectedReturn == null ? '' : String(row.expectedReturn),
    investmentDate: row.investmentDate,
    maturityDate: row.maturityDate ?? '',
    documents: row.documents,
  };
}

function validate(
  values: InvestmentFormValues,
  t: (key: string) => string,
): string | null {
  if (!values.name.trim()) return t('investments:validation.nameRequired');
  if (!values.type) return t('investments:validation.typeRequired');
  if (!values.provider.trim())
    return t('investments:validation.providerRequired');
  if (!values.amount.trim()) return t('investments:validation.amountRequired');
  const amount = Number(values.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return t('investments:validation.amountPositive');
  }
  if (!values.currency) return t('investments:validation.currencyRequired');
  if (!values.investmentDate)
    return t('investments:validation.investmentDateRequired');
  if (
    values.maturityDate &&
    values.maturityDate < values.investmentDate
  ) {
    return t('investments:validation.maturityBeforeInvestment');
  }
  if (values.interestRate.trim() !== '') {
    const rate = Number(values.interestRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      return t('investments:validation.interestRange');
    }
  }
  if (values.expectedReturn.trim() !== '') {
    const er = Number(values.expectedReturn);
    if (!Number.isFinite(er) || er < 0) {
      return t('investments:validation.expectedReturnInvalid');
    }
  }
  return null;
}

export function InvestmentForm({
  investment,
  onCancel,
  onSaved,
}: {
  investment?: Investment;
  onCancel: () => void;
  onSaved: (id: string) => void;
}) {
  const { t } = useTranslation();
  const isEdit = Boolean(investment);
  const [values, setValues] = useState<InvestmentFormValues>(() =>
    investment ? fromInvestment(investment) : emptyValues(),
  );
  const [errors, setErrors] = useState<Partial<Record<keyof InvestmentFormValues, boolean>>>({});
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const typeOptions = useMemo(
    () =>
      INVESTMENT_TYPES.map((id) => ({
        id,
        label: t(`investments:types.${id}`),
      })),
    [t],
  );

  const currencyOptions = useMemo(
    () =>
      INVESTMENT_CURRENCIES.map((id) => ({
        id,
        label: id,
      })),
    [],
  );

  function setField<K extends keyof InvestmentFormValues>(
    key: K,
    value: InvestmentFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: false }));
  }

  function onPickFiles(files: FileList | null) {
    if (!files?.length) return;
    const uploadedAt = new Date().toISOString().slice(0, 10);
    const next: InvestmentDocument[] = Array.from(files).map((f) => ({
      id: `doc_${crypto.randomUUID()}`,
      name: f.name,
      type: f.type || 'application/octet-stream',
      sizeBytes: f.size,
      uploadedAt,
    }));
    setValues((prev) => ({
      ...prev,
      documents: [...prev.documents, ...next],
    }));
    if (fileRef.current) fileRef.current.value = '';
  }

  function removeDoc(id: string) {
    setValues((prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => d.id !== id),
    }));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const msg = validate(values, t);
    if (msg) {
      toastError(msg);
      setErrors({
        name: !values.name.trim(),
        type: !values.type,
        provider: !values.provider.trim(),
        amount:
          !values.amount.trim() ||
          !Number.isFinite(Number(values.amount)) ||
          Number(values.amount) <= 0,
        currency: !values.currency,
        investmentDate: !values.investmentDate,
        maturityDate: Boolean(
          values.maturityDate &&
            values.maturityDate < values.investmentDate,
        ),
        interestRate:
          values.interestRate.trim() !== '' &&
          (!Number.isFinite(Number(values.interestRate)) ||
            Number(values.interestRate) < 0 ||
            Number(values.interestRate) > 100),
      });
      return;
    }

    setSaving(true);
    try {
      if (isEdit && investment) {
        const updated = updateInvestment(investment.id, values);
        if (!updated) {
          toastError(t('investments:errors.notFound'));
          return;
        }
        toastSuccess(t('investments:toasts.updated'));
        onSaved(updated.id);
      } else {
        const created = createInvestment(values);
        toastSuccess(t('investments:toasts.created'));
        onSaved(created.id);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
      <section className={umFormSectionClass}>
        <h2 className="clm-section-title text-base text-brand-ink">
          {t('investments:form.sections.info')}
        </h2>
        <div className={`${umFormGridClass} mt-4`}>
          <div className="sm:col-span-2">
            <RequiredLabel>{t('investments:fields.name')}</RequiredLabel>
            <Input
              value={values.name}
              onChange={(e) => setField('name', e.target.value)}
              className={errors.name ? umInputErrorClass : umInputClass}
              aria-invalid={errors.name}
            />
          </div>
          <div>
            <RequiredLabel>{t('investments:fields.type')}</RequiredLabel>
            <UmSelect
              value={values.type}
              onChange={(v) => setField('type', v as InvestmentFormValues['type'])}
              options={typeOptions}
              placeholder={t('investments:form.selectType')}
              error={errors.type}
              aria-label={t('investments:fields.type')}
            />
          </div>
          <div>
            <RequiredLabel>{t('investments:fields.provider')}</RequiredLabel>
            <Input
              value={values.provider}
              onChange={(e) => setField('provider', e.target.value)}
              className={errors.provider ? umInputErrorClass : umInputClass}
              aria-invalid={errors.provider}
            />
          </div>
          <div>
            <Label>{t('investments:fields.referenceNumber')}</Label>
            <Input
              value={values.referenceNumber}
              onChange={(e) => setField('referenceNumber', e.target.value)}
              className={umInputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <Label>{t('investments:fields.description')}</Label>
            <textarea
              value={values.description}
              onChange={(e) => setField('description', e.target.value)}
              className={`mt-1 ${umTextareaClass}`}
              rows={3}
            />
          </div>
        </div>
      </section>

      <section className={umFormSectionClass}>
        <h2 className="clm-section-title text-base text-brand-ink">
          {t('investments:form.sections.financial')}
        </h2>
        <div className={`${umFormGridClass} mt-4`}>
          <div>
            <RequiredLabel>{t('investments:fields.amount')}</RequiredLabel>
            <Input
              type="number"
              min={0}
              step="any"
              value={values.amount}
              onChange={(e) => setField('amount', e.target.value)}
              className={errors.amount ? umInputErrorClass : umInputClass}
              aria-invalid={errors.amount}
            />
          </div>
          <div>
            <RequiredLabel>{t('investments:fields.currency')}</RequiredLabel>
            <UmSelect
              value={values.currency}
              onChange={(v) =>
                setField('currency', v as InvestmentFormValues['currency'])
              }
              options={currencyOptions}
              placeholder={t('investments:form.selectCurrency')}
              error={errors.currency}
              aria-label={t('investments:fields.currency')}
            />
          </div>
          <div>
            <Label>{t('investments:fields.interestRate')}</Label>
            <Input
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={values.interestRate}
              onChange={(e) => setField('interestRate', e.target.value)}
              className={
                errors.interestRate ? umInputErrorClass : umInputClass
              }
              aria-invalid={errors.interestRate}
            />
            {errors.interestRate ? (
              <p className={umFieldErrorClass}>
                {t('investments:validation.interestRange')}
              </p>
            ) : null}
          </div>
          <div>
            <Label>{t('investments:fields.expectedReturn')}</Label>
            <Input
              type="number"
              min={0}
              step="any"
              value={values.expectedReturn}
              onChange={(e) => setField('expectedReturn', e.target.value)}
              className={umInputClass}
            />
          </div>
        </div>
      </section>

      <section className={umFormSectionClass}>
        <h2 className="clm-section-title text-base text-brand-ink">
          {t('investments:form.sections.period')}
        </h2>
        <div className={`${umFormGridClass} mt-4`}>
          <div>
            <RequiredLabel>
              {t('investments:fields.investmentDate')}
            </RequiredLabel>
            <Input
              type="date"
              value={values.investmentDate}
              onChange={(e) => setField('investmentDate', e.target.value)}
              className={
                errors.investmentDate ? umInputErrorClass : umInputClass
              }
              aria-invalid={errors.investmentDate}
            />
          </div>
          <div>
            <Label>{t('investments:fields.maturityDate')}</Label>
            <Input
              type="date"
              value={values.maturityDate}
              onChange={(e) => setField('maturityDate', e.target.value)}
              className={
                errors.maturityDate ? umInputErrorClass : umInputClass
              }
              aria-invalid={errors.maturityDate}
            />
            {errors.maturityDate ? (
              <p className={umFieldErrorClass}>
                {t('investments:validation.maturityBeforeInvestment')}
              </p>
            ) : (
              <p className="mt-1 text-xs text-brand-ink/50">
                {t('investments:form.maturityHint')}
              </p>
            )}
          </div>
        </div>
      </section>

      <section className={umFormSectionClass}>
        <h2 className="clm-section-title text-base text-brand-ink">
          {t('investments:form.sections.documents')}
        </h2>
        <p className="mt-1 text-sm text-brand-ink/55">
          {t('investments:form.documentsHint')}
        </p>
        <div className="mt-4 flex flex-col gap-3">
          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => onPickFiles(e.target.files)}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => fileRef.current?.click()}
          >
            {t('investments:form.uploadDocuments')}
          </Button>
          {values.documents.length === 0 ? (
            <p className="text-sm text-brand-ink/50">
              {t('investments:documents.empty')}
            </p>
          ) : (
            <ul className="divide-y divide-brand-border rounded-xl border border-brand-border">
              {values.documents.map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center gap-3 px-3 py-2.5 text-sm"
                >
                  <DocumentIcon
                    className="h-4 w-4 shrink-0 text-brand-ink/45"
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-brand-ink">
                      {doc.name}
                    </p>
                    <p className="text-xs text-brand-ink/50">
                      {doc.type || 'file'}
                      {doc.sizeBytes
                        ? ` · ${formatFileSize(doc.sizeBytes)}`
                        : ''}
                      {` · ${formatDate(doc.uploadedAt)}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="rounded-lg p-1.5 text-brand-ink/45 hover:bg-brand-hover hover:text-danger"
                    onClick={() => removeDoc(doc.id)}
                    aria-label={t('investments:form.removeDocument')}
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          className="w-full sm:w-auto"
          onClick={onCancel}
          disabled={saving}
        >
          {t('common:cancel')}
        </Button>
        <Button
          type="submit"
          className="w-full sm:w-auto"
          disabled={saving}
        >
          {isEdit
            ? t('investments:actions.saveChanges')
            : t('investments:actions.saveInvestment')}
        </Button>
      </div>
    </form>
  );
}
