import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Input, Label } from '@heroui/react';
import {
  DocumentIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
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
  umTextareaClass,
} from '../../user-management/components/shared/um-styles.js';
import { formatDate, formatFileSize, money, sumExpenseAmounts } from '../lib/format.js';
import {
  saveDraft,
  submitReimbursement,
  updateDraft,
} from '../lib/store.js';
import {
  MOCK_DEPARTMENTS,
  MOCK_REQUESTORS,
  PAYMENT_METHODS,
  REIMBURSEMENT_CURRENCIES,
  REIMBURSEMENT_TYPES,
  type ExpenseItemForm,
  type Reimbursement,
  type ReimbursementDocument,
  type ReimbursementFormValues,
} from '../lib/types.js';

function emptyExpense(): ExpenseItemForm {
  return {
    id: `exp_${crypto.randomUUID()}`,
    date: '',
    category: '',
    description: '',
    amount: '',
  };
}

function emptyValues(): ReimbursementFormValues {
  return {
    type: '',
    requestorId: '',
    requestorName: '',
    department: '',
    expenseDate: '',
    description: '',
    currency: 'INR',
    paymentMethod: '',
    businessPurpose: '',
    expenseItems: [emptyExpense()],
    documents: [],
  };
}

function fromRow(row: Reimbursement): ReimbursementFormValues {
  return {
    type: row.type,
    requestorId: row.requestorId,
    requestorName: row.requestorName,
    department: row.department,
    expenseDate: row.expenseDate,
    description: row.description,
    currency: row.currency,
    paymentMethod: row.paymentMethod,
    businessPurpose: row.businessPurpose,
    expenseItems: row.expenseItems.map((i) => ({
      id: i.id,
      date: i.date,
      category: i.category,
      description: i.description,
      amount: String(i.amount),
    })),
    documents: row.documents,
  };
}

function validate(
  values: ReimbursementFormValues,
  t: (key: string) => string,
): string | null {
  if (!values.type) return t('reimbursement:validation.typeRequired');
  if (!values.requestorId && !values.requestorName.trim()) {
    return t('reimbursement:validation.requestorRequired');
  }
  if (!values.department) return t('reimbursement:validation.departmentRequired');
  if (!values.expenseDate) {
    return t('reimbursement:validation.expenseDateRequired');
  }
  if (!values.description.trim()) {
    return t('reimbursement:validation.descriptionRequired');
  }
  if (!values.currency) return t('reimbursement:validation.currencyRequired');
  if (!values.paymentMethod) {
    return t('reimbursement:validation.paymentMethodRequired');
  }
  if (!values.businessPurpose.trim()) {
    return t('reimbursement:validation.businessPurposeRequired');
  }
  if (values.expenseItems.length === 0) {
    return t('reimbursement:validation.expenseItemsRequired');
  }
  for (const item of values.expenseItems) {
    if (!item.date || !item.category.trim() || !item.description.trim()) {
      return t('reimbursement:validation.expenseItemIncomplete');
    }
    const amt = Number(item.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      return t('reimbursement:validation.expenseAmountPositive');
    }
  }
  return null;
}

export function ReimbursementForm({
  reimbursement,
  onCancel,
  onSaved,
}: {
  reimbursement?: Reimbursement;
  onCancel: () => void;
  onSaved: (id: string) => void;
}) {
  const { t } = useTranslation();
  const isEdit = Boolean(reimbursement);
  const [values, setValues] = useState<ReimbursementFormValues>(() =>
    reimbursement ? fromRow(reimbursement) : emptyValues(),
  );
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const total = useMemo(
    () => sumExpenseAmounts(values.expenseItems),
    [values.expenseItems],
  );

  const typeOptions = useMemo(
    () =>
      REIMBURSEMENT_TYPES.map((id) => ({
        id,
        label: t(`reimbursement:types.${id}`),
      })),
    [t],
  );

  const requestorOptions = useMemo(
    () =>
      MOCK_REQUESTORS.map((r) => ({
        id: r.id,
        label: `${r.name} (${r.department})`,
      })),
    [],
  );

  const departmentOptions = useMemo(
    () => MOCK_DEPARTMENTS.map((d) => ({ id: d, label: d })),
    [],
  );

  const currencyOptions = useMemo(
    () => REIMBURSEMENT_CURRENCIES.map((id) => ({ id, label: id })),
    [],
  );

  const paymentOptions = useMemo(
    () =>
      PAYMENT_METHODS.map((id) => ({
        id,
        label: t(`reimbursement:paymentMethods.${id}`),
      })),
    [t],
  );

  function setField<K extends keyof ReimbursementFormValues>(
    key: K,
    value: ReimbursementFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  function setRequestor(id: string) {
    const found = MOCK_REQUESTORS.find((r) => r.id === id);
    setValues((prev) => ({
      ...prev,
      requestorId: id,
      requestorName: found?.name ?? '',
      department: found?.department ?? prev.department,
    }));
  }

  function updateExpense(
    id: string,
    patch: Partial<ExpenseItemForm>,
  ) {
    setValues((prev) => ({
      ...prev,
      expenseItems: prev.expenseItems.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    }));
  }

  function addExpense() {
    setValues((prev) => ({
      ...prev,
      expenseItems: [...prev.expenseItems, emptyExpense()],
    }));
  }

  function removeExpense(id: string) {
    setValues((prev) => ({
      ...prev,
      expenseItems:
        prev.expenseItems.length <= 1
          ? prev.expenseItems
          : prev.expenseItems.filter((i) => i.id !== id),
    }));
  }

  function onPickFiles(files: FileList | null) {
    if (!files?.length) return;
    const uploadedAt = new Date().toISOString().slice(0, 10);
    const next: ReimbursementDocument[] = Array.from(files).map((f) => ({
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

  function runSave(mode: 'draft' | 'submit') {
    const msg = validate(values, t);
    if (msg) {
      toastError(msg);
      return;
    }
    setSaving(true);
    try {
      if (mode === 'draft') {
        if (isEdit && reimbursement) {
          const updated = updateDraft(reimbursement.id, values);
          if (!updated) {
            const created = saveDraft(values);
            toastSuccess(t('reimbursement:toasts.draftSaved'));
            onSaved(created.id);
            return;
          }
          toastSuccess(t('reimbursement:toasts.draftSaved'));
          onSaved(updated.id);
        } else {
          const created = saveDraft(values);
          toastSuccess(t('reimbursement:toasts.draftSaved'));
          onSaved(created.id);
        }
        return;
      }

      const submitted = submitReimbursement(
        values,
        reimbursement?.id,
      );
      toastSuccess(
        reimbursement?.status === 'REFER_BACK'
          ? t('reimbursement:toasts.resubmitted')
          : t('reimbursement:toasts.submitted'),
      );
      onSaved(submitted.id);
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    runSave('submit');
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
      <section className={umFormSectionClass}>
        <h2 className="clm-section-title text-base text-brand-ink">
          {t('reimbursement:form.sections.request')}
        </h2>
        <div className={`${umFormGridClass} mt-4`}>
          <div>
            <RequiredLabel>{t('reimbursement:fields.type')}</RequiredLabel>
            <UmSelect
              value={values.type}
              onChange={(v) =>
                setField('type', v as ReimbursementFormValues['type'])
              }
              options={typeOptions}
              placeholder={t('reimbursement:form.selectType')}
              aria-label={t('reimbursement:fields.type')}
            />
          </div>
          <div>
            <RequiredLabel>{t('reimbursement:fields.requestor')}</RequiredLabel>
            <UmSelect
              value={values.requestorId}
              onChange={setRequestor}
              options={requestorOptions}
              placeholder={t('reimbursement:form.selectRequestor')}
              aria-label={t('reimbursement:fields.requestor')}
            />
          </div>
          <div>
            <RequiredLabel>
              {t('reimbursement:fields.department')}
            </RequiredLabel>
            <UmSelect
              value={values.department}
              onChange={(v) => setField('department', v)}
              options={departmentOptions}
              placeholder={t('reimbursement:form.selectDepartment')}
              aria-label={t('reimbursement:fields.department')}
            />
          </div>
          <div>
            <RequiredLabel>
              {t('reimbursement:fields.expenseDate')}
            </RequiredLabel>
            <Input
              type="date"
              value={values.expenseDate}
              onChange={(e) => setField('expenseDate', e.target.value)}
              className={umInputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <RequiredLabel>
              {t('reimbursement:fields.description')}
            </RequiredLabel>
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
          {t('reimbursement:form.sections.expense')}
        </h2>
        <div className={`${umFormGridClass} mt-4`}>
          <div>
            <RequiredLabel>{t('reimbursement:fields.currency')}</RequiredLabel>
            <UmSelect
              value={values.currency}
              onChange={(v) =>
                setField('currency', v as ReimbursementFormValues['currency'])
              }
              options={currencyOptions}
              aria-label={t('reimbursement:fields.currency')}
            />
          </div>
          <div>
            <RequiredLabel>
              {t('reimbursement:fields.paymentMethod')}
            </RequiredLabel>
            <UmSelect
              value={values.paymentMethod}
              onChange={(v) =>
                setField(
                  'paymentMethod',
                  v as ReimbursementFormValues['paymentMethod'],
                )
              }
              options={paymentOptions}
              placeholder={t('reimbursement:form.selectPayment')}
              aria-label={t('reimbursement:fields.paymentMethod')}
            />
          </div>
          <div className="sm:col-span-2">
            <RequiredLabel>
              {t('reimbursement:fields.businessPurpose')}
            </RequiredLabel>
            <Input
              value={values.businessPurpose}
              onChange={(e) => setField('businessPurpose', e.target.value)}
              className={umInputClass}
            />
          </div>
        </div>
      </section>

      <section className={umFormSectionClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="clm-section-title text-base text-brand-ink">
            {t('reimbursement:form.sections.items')}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addExpense}
          >
            <PlusIcon className="me-1.5 h-4 w-4" />
            {t('reimbursement:actions.addExpense')}
          </Button>
        </div>
        <div className="mt-4 space-y-3">
          {values.expenseItems.map((item, index) => (
            <div
              key={item.id}
              className="grid gap-3 rounded-lg border border-brand-border p-3 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div>
                <Label>
                  {t('reimbursement:fields.itemDate')} #{index + 1}
                </Label>
                <Input
                  type="date"
                  value={item.date}
                  onChange={(e) =>
                    updateExpense(item.id, { date: e.target.value })
                  }
                  className={umInputClass}
                />
              </div>
              <div>
                <Label>{t('reimbursement:fields.category')}</Label>
                <Input
                  value={item.category}
                  onChange={(e) =>
                    updateExpense(item.id, { category: e.target.value })
                  }
                  className={umInputClass}
                />
              </div>
              <div className="lg:col-span-1 sm:col-span-2">
                <Label>{t('reimbursement:fields.itemDescription')}</Label>
                <Input
                  value={item.description}
                  onChange={(e) =>
                    updateExpense(item.id, { description: e.target.value })
                  }
                  className={umInputClass}
                />
              </div>
              <div>
                <Label>{t('reimbursement:fields.itemAmount')}</Label>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    value={item.amount}
                    onChange={(e) =>
                      updateExpense(item.id, { amount: e.target.value })
                    }
                    className={umInputClass}
                  />
                  {values.expenseItems.length > 1 ? (
                    <button
                      type="button"
                      className="rounded-lg p-2 text-brand-ink/45 hover:bg-brand-hover hover:text-danger"
                      onClick={() => removeExpense(item.id)}
                      aria-label={t('reimbursement:actions.removeExpense')}
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm font-semibold text-brand-ink">
          {t('reimbursement:fields.total')}:{' '}
          <span className="tabular-nums">
            {money(total, values.currency || 'INR')}
          </span>
        </p>
        <p className={`mt-1 ${umFieldErrorClass}`}>
          {t('reimbursement:form.amountHint')}
        </p>
      </section>

      <section className={umFormSectionClass}>
        <h2 className="clm-section-title text-base text-brand-ink">
          {t('reimbursement:form.sections.documents')}
        </h2>
        <p className="mt-1 text-sm text-brand-ink/55">
          {t('reimbursement:form.documentsHint')}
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
            {t('reimbursement:form.uploadDocuments')}
          </Button>
          {values.documents.length === 0 ? (
            <p className="text-sm text-brand-ink/50">
              {t('reimbursement:documents.empty')}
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
                    aria-label={t('reimbursement:form.removeDocument')}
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
          type="button"
          variant="outline"
          className="w-full sm:w-auto"
          disabled={saving}
          onClick={() => runSave('draft')}
        >
          {t('reimbursement:actions.saveDraft')}
        </Button>
        <Button type="submit" className="w-full sm:w-auto" disabled={saving}>
          {reimbursement?.status === 'REFER_BACK'
            ? t('reimbursement:actions.resubmit')
            : t('reimbursement:actions.submit')}
        </Button>
      </div>
    </form>
  );
}
