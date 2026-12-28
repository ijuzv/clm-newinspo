import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  useNavigate,
  useParams,
  useRouteContext,
  useSearch,
} from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { RFP_SAVE_INTENT, type RfpSaveIntent } from '@clm/workflow';
import { DocumentPlusIcon } from '@heroicons/react/24/outline';
import { PageHeader } from '../../../components/layout/page.js';
import {
  clampFileRefs,
  normalizeFileRefs,
} from '../../../components/normalize-file-refs.js';
import {
  useFormTemplate,
  useRfpCategoriesDropdown,
} from '../../form-builder/api/queries.js';
import { FormPagedRenderer } from '../../form-builder/components/FormPagedRenderer.js';
import { handleConditionalFormChange } from '../../form-builder/lib/form-conditions.js';
import {
  buildSubmissionPayload,
  payloadToFormValues,
} from '../../form-builder/lib/form-field-utils.js';
import {
  currencyAmountMustBePositive,
  isFieldFilled,
  isFieldVisible,
  isFormValid,
  isMaximumBudgetField,
  isMinimumBudgetField,
  maximumBudgetRangeErrorFieldId,
  parseSchema,
} from '../../form-builder/lib/form-types.js';
import {
  applyRfpVendorFieldDefaults,
  isRfpPrimaryVendorField,
} from '../../form-builder/lib/default-rfp-fields.js';
import { toast } from '../../form-builder/lib/toast.js';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import { rfpKeys, useRfpDetail } from '../api/queries.js';
import { rfpFormApi } from '../api/rfp-form-api.js';
import { FeatureScrollPage } from '../components/procurement-ui.js';
import { isRfpDraft, isRfpReferBack } from '../lib/invitation-status-date.js';
import { parseRfpListTab } from '../lib/rfp-list-tabs.js';

const RFP_FORM_ID = 'rfp-form';

export function RfpCreatePage(): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session } = useRouteContext({ from: '/protected' });
  const params = useParams({ strict: false });
  const search = useSearch({ strict: false }) as { tabType?: unknown };
  const listTab = parseRfpListTab(search.tabType);
  const routeTemplateId =
    typeof params.templateId === 'string' ? params.templateId : '';
  const editRfpId = typeof params.rfpId === 'string' ? params.rfpId : '';
  const isEditMode = Boolean(editRfpId);

  const formRef = useRef<HTMLFormElement>(null);
  const hydratedRef = useRef(false);
  const resubmittingRef = useRef(false);
  const savingRef = useRef(false);

  const detailQuery = useRfpDetail(editRfpId);
  const submission = detailQuery.data;
  const templateId = routeTemplateId || submission?.formTemplateId || '';
  const { data, isLoading, error } = useFormTemplate(templateId);
  const categoriesQuery = useRfpCategoriesDropdown();
  const categories = categoriesQuery.data ?? [];

  const [values, setValues] = useState<Record<string, unknown>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [rfpId, setRfpId] = useState<string | null>(editRfpId || null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  /** Keeps refer-back footer/UI even after API sets status to pending. */
  const [referbackUiLocked, setReferbackUiLocked] = useState(false);

  const { fields, settings } = useMemo(() => {
    const parsed = parseSchema(data?.schema);
    return {
      ...parsed,
      fields: applyRfpVendorFieldDefaults(parsed.fields).map((field) =>
        field.fieldKey === 'rfp_category'
          ? {
              ...field,
              options: [],
              optionItems: categories.map((category) => ({
                label: category.label,
                value: category.value,
              })),
            }
          : field,
      ),
    };
  }, [data?.schema, categoriesQuery.data]);

  const categoryField = fields.find(
    (field) => field.fieldKey === 'rfp_category',
  );
  const selectedCategory = categories.find(
    (category) => category.value === values[categoryField?.id ?? ''],
  );

  const isReferbackMode =
    referbackUiLocked || isRfpReferBack(submission?.status);

  useEffect(() => {
    if (isRfpReferBack(submission?.status)) {
      setReferbackUiLocked(true);
    }
  }, [submission?.status]);

  /** Refer-back: businessLogic fields locked; others stay editable. */
  const displayFields = useMemo(
    () =>
      fields.map((field) => {
        const withCategory =
          isRfpPrimaryVendorField(field) && selectedCategory
            ? { ...field, preferredCategoryId: selectedCategory.id }
            : field;
        return isReferbackMode && withCategory.businessLogic
          ? { ...withCategory, readOnly: true }
          : withCategory;
      }),
    [fields, isReferbackMode, selectedCategory?.id],
  );

  useEffect(() => {
    hydratedRef.current = false;
  }, [editRfpId]);

  useEffect(() => {
    if (!fields.length || !categoriesQuery.data || hydratedRef.current) return;

    if (isEditMode) {
      if (!submission) return;
      hydratedRef.current = true;
      setRfpId(submission.id);
      const hydrated = payloadToFormValues(fields, submission.payload ?? {});
      const savedCategory = categoryField ? hydrated[categoryField.id] : null;
      const matchingCategory = categories.find(
        (category) =>
          category.value === savedCategory ||
          category.label.toLowerCase() === String(savedCategory).toLowerCase(),
      );
      if (categoryField && matchingCategory)
        hydrated[categoryField.id] = matchingCategory.value;
      setValues(hydrated);
      return;
    }

    hydratedRef.current = true;
    const seeded: Record<string, unknown> = {};
    for (const field of fields) {
      if (field.defaultValue !== undefined)
        seeded[field.id] = field.defaultValue;
      if (field.fieldKey === 'rfp_category' && seeded[field.id]) {
        const category = categories.find(
          (item) =>
            item.value === seeded[field.id] ||
            item.label.toLowerCase() === String(seeded[field.id]).toLowerCase(),
        );
        seeded[field.id] = category?.value ?? '';
      }
      // CurrencyField displays currencyCode when empty; seed so validation/payload match UI.
      if (
        field.type === 'currency' &&
        field.currencyCodeOnly &&
        seeded[field.id] === undefined
      ) {
        seeded[field.id] = field.currencyCode ?? 'USD';
      }
      if (field.fieldKey === 'requestor_name') {
        seeded[field.id] = session.user.name ?? '';
      }
      if (field.fieldKey === 'requestor_email') {
        seeded[field.id] = session.user.email;
      }
    }
    setValues(seeded);
  }, [
    fields,
    isEditMode,
    session.user.email,
    session.user.name,
    submission,
    categoriesQuery.data,
  ]);

  const valid = useMemo(
    () => isFormValid(displayFields, values),
    [displayFields, values],
  );

  function collectFieldErrors(): Record<string, string> {
    const next: Record<string, string> = {};
    const requiredMsg = t('rfp:create.fieldRequired', {
      defaultValue: 'This field is required.',
    });
    const currencyMsg = t('formBuilder:validation.currencyMustBePositive', {
      defaultValue: 'Please provide a valid budget value greater than 0.',
    });
    const rangeMsg = t('formBuilder:validation.maxBudgetMustExceedMin', {
      defaultValue: 'Maximum budget must be greater than minimum budget.',
    });
    for (const field of displayFields) {
      if (!isFieldVisible(field, displayFields, values)) continue;
      if (isReferbackMode && field.businessLogic) continue;
      if (field.required && !isFieldFilled(field, values[field.id])) {
        next[field.id] = requiredMsg;
        continue;
      }
      if (!currencyAmountMustBePositive(field, values[field.id])) {
        next[field.id] = currencyMsg;
      }
    }
    const rangeFieldId = maximumBudgetRangeErrorFieldId(displayFields, values);
    if (rangeFieldId && !next[rangeFieldId]) {
      next[rangeFieldId] = rangeMsg;
    }
    return next;
  }

  function collectAttachments() {
    const attachments: Array<{
      fileKey: string;
      fieldKey?: string;
      originalFileName?: string;
      contentType?: string;
      sizeBytes?: number;
    }> = [];

    for (const field of fields) {
      if (field.type !== 'file') continue;
      const key = field.fieldKey?.trim() || field.id;
      const refs = clampFileRefs(
        normalizeFileRefs(values[key] ?? values[field.id]),
        { multiple: !!field.multiple, maxFiles: 10 },
      );
      for (const ref of refs) {
        const path = String(ref.path ?? '').trim();
        if (!path) continue;
        attachments.push({
          fileKey: path,
          fieldKey: key,
          originalFileName: String(ref.name ?? ''),
          contentType: String(ref.type ?? ''),
          sizeBytes: Number(ref.size ?? 0),
        });
      }
    }

    return attachments;
  }

  function buildBody() {
    if (!data) return null;
    const attachments = collectAttachments();
    return {
      formTemplateId: data.id,
      payload: buildSubmissionPayload(fields, values),
      ...(attachments.length ? { attachments } : {}),
    };
  }

  async function resubmit(): Promise<void> {
    if (
      !isReferbackMode ||
      !editRfpId ||
      !fields.length ||
      !data ||
      resubmittingRef.current
    ) {
      return;
    }

    const nextErrors = collectFieldErrors();
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error(
        t('rfp:create.validationIncomplete', {
          defaultValue: 'Complete all required fields before submitting.',
        }),
      );
      return;
    }

    const body = buildBody();
    if (!body) return;

    resubmittingRef.current = true;
    setReferbackUiLocked(true);
    setIsSubmitting(true);
    toast.loading(
      t('rfp:create.resubmitting', { defaultValue: 'Resubmitting...' }),
      { id: 'rfp-resubmit' },
    );

    try {
      await rfpFormApi.updateInReferback(editRfpId, body);
      await queryClient.invalidateQueries({ queryKey: rfpKeys.all });
      toast.success(
        t('rfp:create.resubmitted', { defaultValue: 'RFP resubmitted.' }),
        { id: 'rfp-resubmit' },
      );
      await navigate({
        to: '/rfp-management',
        search: { tabType: listTab ?? 'myRequest' },
      });
    } catch (err) {
      resubmittingRef.current = false;
      setIsSubmitting(false);
      toast.error(
        err instanceof Error
          ? err.message
          : t('rfp:create.saveFailed', {
              defaultValue: 'Could not save the RFP.',
            }),
        { id: 'rfp-resubmit' },
      );
    }
  }

  async function save(intent: RfpSaveIntent): Promise<void> {
    if (
      !fields.length ||
      !data ||
      isSubmitting ||
      isReferbackMode ||
      savingRef.current
    ) {
      return;
    }

    if (intent === RFP_SAVE_INTENT.SUBMIT) {
      const nextErrors = collectFieldErrors();
      setFieldErrors(nextErrors);
      if (Object.keys(nextErrors).length > 0) {
        toast.error(
          t('rfp:create.validationIncomplete', {
            defaultValue: 'Complete all required fields before submitting.',
          }),
        );
        return;
      }
    }

    const body = buildBody();
    if (!body) return;

    const toastId =
      intent === RFP_SAVE_INTENT.DRAFT ? 'rfp-draft' : 'rfp-submit';
    savingRef.current = true;
    setIsSubmitting(true);
    toast.loading(
      intent === RFP_SAVE_INTENT.DRAFT
        ? t('rfp:create.savingDraft', { defaultValue: 'Saving draft...' })
        : t('rfp:create.submitting', { defaultValue: 'Submitting...' }),
      { id: toastId },
    );

    try {
      const result =
        intent === RFP_SAVE_INTENT.DRAFT
          ? rfpId
            ? await rfpFormApi.updateDraft(rfpId, body)
            : await rfpFormApi.createDraft(body)
          : rfpId
            ? await rfpFormApi.submitDraft(rfpId, body)
            : await rfpFormApi.submit(body);

      setRfpId(result.id);
      await queryClient.invalidateQueries({ queryKey: rfpKeys.all });
      toast.success(
        intent === RFP_SAVE_INTENT.DRAFT
          ? t('rfp:create.draftSaved', { defaultValue: 'Draft saved.' })
          : t('rfp:create.submitted', { defaultValue: 'RFP submitted.' }),
        { id: toastId },
      );
      await navigate({
        to: '/rfp-management',
        search: { tabType: listTab ?? 'myRequest' },
      });
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t('rfp:create.saveFailed', {
              defaultValue: 'Could not save the RFP.',
            }),
        { id: toastId },
      );
    } finally {
      savingRef.current = false;
      setIsSubmitting(false);
    }
  }

  const pageLoading =
    categoriesQuery.isLoading ||
    (isEditMode && detailQuery.isLoading) ||
    (Boolean(templateId) && isLoading);

  if (pageLoading) {
    return (
      <FeatureScrollPage
        width="wide"
        formSurface
        header={
          <PageHeader
            title={t('rfp:create.title')}
            icon={DocumentPlusIcon}
            backTo="/rfp-management"
          />
        }
      >
        <p className="text-sm text-brand-muted">{t('common:loading')}</p>
      </FeatureScrollPage>
    );
  }

  if (
    (isEditMode && (detailQuery.error || !submission)) ||
    error ||
    categoriesQuery.error ||
    !data ||
    (!isEditMode &&
      (data.status !== 'published' || data.form_type !== 'rfp')) ||
    (isEditMode && data.form_type !== 'rfp')
  ) {
    return (
      <FeatureScrollPage
        width="wide"
        formSurface
        header={
          <PageHeader
            title={t('rfp:create.title')}
            icon={DocumentPlusIcon}
            backTo="/rfp-management"
          />
        }
      >
        <p className="text-sm text-danger">
          {categoriesQuery.error
            ? t('rfp:create.categoriesUnavailable', {
                defaultValue:
                  'Could not load RFP categories. Please try again.',
              })
            : isEditMode
              ? t('rfp:errors.notFound')
              : t('rfp:create.publishedFormNotFound', {
                  defaultValue: 'A published RFP form could not be found.',
                })}
        </p>
      </FeatureScrollPage>
    );
  }

  if (isEditMode && !isReferbackMode && !isRfpDraft(submission?.status)) {
    return (
      <FeatureScrollPage
        width="wide"
        formSurface
        header={
          <PageHeader
            title={data.title}
            icon={DocumentPlusIcon}
            backTo="/rfp-management"
          />
        }
      >
        <p className="text-sm text-danger">
          {t('rfp:create.notEditable', {
            defaultValue: 'This RFP cannot be edited in its current status.',
          })}
        </p>
      </FeatureScrollPage>
    );
  }

  return (
    <FeatureScrollPage
      width="wide"
      formSurface
      header={
        <PageHeader
          title={data.title}
          description={data.description ?? t('rfp:create.description')}
          icon={DocumentPlusIcon}
          backTo="/rfp-management"
          backSearch={{ tabType: listTab }}
          actions={
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:justify-end">
              {isReferbackMode ? (
                <Button
                  variant="success"
                  size="sm"
                  type="submit"
                  form={RFP_FORM_ID}
                  className="w-full cursor-pointer sm:w-auto"
                  disabled={!displayFields.length || isSubmitting}
                >
                  {t('rfp:create.resubmit', { defaultValue: 'Resubmit' })}
                </Button>
              ) : (
                <>
                  <Button
                    variant="warning"
                    size="sm"
                    type="button"
                    className="w-full cursor-pointer sm:w-auto"
                    disabled={!fields.length || isSubmitting}
                    onClick={() => void save(RFP_SAVE_INTENT.DRAFT)}
                  >
                    {t('rfp:create.saveDraft')}
                  </Button>
                  <Button
                    variant="success"
                    size="sm"
                    type="submit"
                    form={RFP_FORM_ID}
                    className="w-full cursor-pointer sm:w-auto"
                    disabled={!fields.length || isSubmitting}
                  >
                    {t('rfp:create.submit', { defaultValue: 'Submit' })}
                  </Button>
                </>
              )}
            </div>
          }
        />
      }
    >
      <Card className="mx-auto w-full min-w-0 max-w-5xl">
        <div className="border-b border-brand-border bg-brand-hover rounded-t-xl px-3 py-3 sm:px-6 sm:py-4">
          <p className="truncate text-sm font-medium text-brand-ink/70">
            {t('rfp:create.formLabel', { defaultValue: 'RFP form' })}
          </p>
        </div>
        <form
          id={RFP_FORM_ID}
          ref={formRef}
          className="min-w-0 p-3 sm:p-6 md:p-8"
          onSubmit={(event) => {
            event.preventDefault();
            if (isReferbackMode) {
              void resubmit();
              return;
            }
            void save(RFP_SAVE_INTENT.SUBMIT);
          }}
        >
          {displayFields.length ? (
            <FormPagedRenderer
              fields={displayFields}
              settings={settings}
              values={values}
              fieldErrors={fieldErrors}
              responsiveCanvas
              submitting={isSubmitting}
              onChange={(fieldId, value) => {
                const field = displayFields.find((f) => f.id === fieldId);
                if (isReferbackMode && field?.businessLogic) return;
                setValues((current) => {
                  const nextValues = handleConditionalFormChange(
                    displayFields,
                    current,
                    fieldId,
                    value,
                  );
                  setFieldErrors((errs) => {
                    if (!Object.keys(errs).length) return errs;
                    const next = { ...errs };
                    if (
                      field &&
                      next[fieldId] &&
                      (!field.required || isFieldFilled(field, value)) &&
                      currencyAmountMustBePositive(field, value)
                    ) {
                      const rangeBlocked =
                        isMaximumBudgetField(field) &&
                        maximumBudgetRangeErrorFieldId(
                          displayFields,
                          nextValues,
                        ) === fieldId;
                      if (!rangeBlocked) delete next[fieldId];
                    }
                    if (field && isMinimumBudgetField(field)) {
                      const maxId =
                        displayFields.find(isMaximumBudgetField)?.id;
                      if (
                        maxId &&
                        next[maxId] &&
                        !maximumBudgetRangeErrorFieldId(
                          displayFields,
                          nextValues,
                        )
                      ) {
                        const maxField = displayFields.find(
                          (f) => f.id === maxId,
                        );
                        const maxVal = nextValues[maxId];
                        if (
                          maxField &&
                          (!maxField.required ||
                            isFieldFilled(maxField, maxVal)) &&
                          currencyAmountMustBePositive(maxField, maxVal)
                        ) {
                          delete next[maxId];
                        }
                      }
                    }
                    return next;
                  });
                  return nextValues;
                });
              }}
              onAction={(action) => {
                if (action === 'submit') formRef.current?.requestSubmit();
                if (
                  !isReferbackMode &&
                  (action === RFP_SAVE_INTENT.DRAFT || action === 'save')
                ) {
                  void save(RFP_SAVE_INTENT.DRAFT);
                }
              }}
              valid={valid}
            />
          ) : (
            <p className="text-sm text-brand-muted">
              {t('rfp:create.publishedFormNotFound', {
                defaultValue: 'A published RFP form could not be found.',
              })}
            </p>
          )}
        </form>
      </Card>
    </FeatureScrollPage>
  );
}
