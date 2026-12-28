import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  useNavigate,
  useParams,
  useRouteContext,
  useSearch,
} from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { FORM_SUBMISSION_STATUS } from '@clm/workflow';
import {
  clampFileRefs,
  normalizeFileRefs,
} from '../../../components/normalize-file-refs.js';
import { PageHeader } from '../../../components/layout/page.js';
import { formSubmissionsApi } from '../../form-builder/api/form-submissions-api.js';
import { esignApi } from '../api/esign-api.js';
import {
  formSubmissionKeys,
  useFormSubmission,
  useFormTemplate,
  usePublishedContractTemplate,
  useRfpContractContext,
} from '../../form-builder/api/queries.js';
import { FormPagedRenderer } from '../../form-builder/components/FormPagedRenderer.js';
import { handleConditionalFormChange } from '../../form-builder/lib/form-conditions.js';
import { buildSaveSubmissionMeta } from '../../form-builder/lib/build-save-submission-meta.js';
import {
  buildSubmissionPayload,
  payloadToFormValues,
} from '../../form-builder/lib/form-field-utils.js';
import { CONTRACT_DETAIL_TAB_TYPES } from '../../../lib/common/constants.js';
import { formDetailKeys } from '../use-form-submission.js';
import {
  parseSchema,
  isFormValid,
  isFieldFilled,
  isFieldVisible,
  currencyAmountMustBePositive,
} from '../../form-builder/lib/form-types.js';
import { toast } from '../../form-builder/lib/toast.js';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import { FeatureScrollPage } from '../../rfp-management/components/procurement-ui.js';
import {
  isRfpBudgetField,
  isRfpPrefillField,
  rfpBudgetExceeded,
  seedValuesFromRfpContext,
} from '../lib/rfp-contract-prefill.js';
import {
  applyVendorToCounterpartyFields,
  isDigitalCounterpartySignature,
  isPrimaryCounterpartyField,
  vendorIdFromFormValue,
} from '../lib/vendor-counterparty-autofill.js';
import { useVendorDetail } from '../../vendor-management/api/queries.js';

function isMsaFileField(fieldKey: string, fieldId: string): boolean {
  return fieldKey === 'msa_document' || fieldId === 'def-msa-document';
}

function isVendorField(field: {
  type?: string;
  fieldKey?: string;
  id?: string;
}): boolean {
  return (
    field.type === 'vendor' ||
    field.fieldKey === 'vendor' ||
    field.id === 'def-vendor'
  );
}

export function ContractFormPage(): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session } = useRouteContext({ from: '/protected' });
  const params = useParams({ strict: false });
  const search = useSearch({ strict: false }) as {
    parentId?: string;
    mode?: string;
  };
  const submissionId =
    typeof params.submissionId === 'string' ? params.submissionId : undefined;
  const routeTemplateId =
    typeof params.templateId === 'string' ? params.templateId : undefined;
  const rfpId = typeof params.rfpId === 'string' ? params.rfpId : undefined;
  const parentContractId =
    typeof search.parentId === 'string' && search.parentId.trim()
      ? search.parentId.trim()
      : undefined;
  const isAmendMode = search.mode === 'amend';
  const isEditMode = Boolean(submissionId);
  const isFromRfp = Boolean(rfpId) && !isEditMode;

  const formRef = useRef<HTMLFormElement>(null);
  const hydratedRef = useRef(false);
  const resubmittingRef = useRef(false);
  /** Stops RFP context error redirect after a successful save while still on create URL. */
  const leavingFromRfpCreateRef = useRef(false);
  /** Skip re-applying vendor contacts for the same vendor (keeps secondary edits). */
  const lastAutofillVendorIdRef = useRef<string | null>(null);

  const {
    data: submission,
    isLoading: isSubmissionLoading,
    error: submissionError,
  } = useFormSubmission(submissionId ?? '', isEditMode);

  const publishedTemplateQuery = usePublishedContractTemplate(isFromRfp);
  const publishedTemplateId = publishedTemplateQuery.data ?? null;

  const templateId = isFromRfp
    ? (publishedTemplateId ?? '')
    : (routeTemplateId ?? submission?.formTemplateId ?? '');

  const { data, isLoading, error } = useFormTemplate(templateId);
  const rfpContextQuery = useRfpContractContext(rfpId ?? '', isFromRfp);
  const rfpContext = rfpContextQuery.data;

  const linkedRfpId =
    rfpId ??
    rfpContext?.rfpSubmissionId ??
    submission?.rfpSubmissionId ??
    undefined;
  const isRfpLinked = Boolean(linkedRfpId);

  const [values, setValues] = useState<Record<string, unknown>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  /** Keeps referback footer/UI even after API sets status to pending. */
  const [referbackUiLocked, setReferbackUiLocked] = useState(false);

  const { fields, settings } = useMemo(
    () => parseSchema(data?.schema),
    [data?.schema],
  );

  const isReferbackMode =
    referbackUiLocked ||
    submission?.status === FORM_SUBMISSION_STATUS.REFERBACK;

  useEffect(() => {
    if (submission?.status === FORM_SUBMISSION_STATUS.REFERBACK) {
      setReferbackUiLocked(true);
    }
  }, [submission?.status]);

  const vendorField = useMemo(() => fields.find(isVendorField), [fields]);
  const selectedVendorId = vendorIdFromFormValue(
    vendorField ? values[vendorField.id] : undefined,
  );
  const digitalCpSignature = isDigitalCounterpartySignature(fields, values);
  const shouldAutofillVendorContacts = Boolean(
    selectedVendorId && digitalCpSignature,
  );

  // Fetch whenever a vendor is selected so Manual → Digital has data ready.
  const { data: vendorDetail, refetch: refetchVendorDetail } = useVendorDetail(
    selectedVendorId ?? '',
  );

  const primaryEmpty = useMemo(() => {
    const primaryId = fields.find(isPrimaryCounterpartyField)?.id;
    return !primaryId || !String(values[primaryId] ?? '').trim();
  }, [fields, values]);

  const displayFields = useMemo(() => {
    let next = fields;
    if (isReferbackMode) {
      next = next.map((f) => (f.businessLogic ? { ...f, readOnly: true } : f));
    }
    if (isRfpLinked) {
      next = next.map((f) =>
        isRfpPrefillField(f)
          ? { ...f, readOnly: true }
          : isRfpBudgetField(f)
            ? { ...f, lockCurrency: true }
            : f,
      );
    }
    if (shouldAutofillVendorContacts) {
      next = next.map((f) =>
        isPrimaryCounterpartyField(f) ? { ...f, readOnly: true } : f,
      );
    }
    return next;
  }, [
    fields,
    isReferbackMode,
    isRfpLinked,
    shouldAutofillVendorContacts,
  ]);

  const budgetField = isRfpLinked ? fields.find(isRfpBudgetField) : undefined;
  const budgetExceeded = Boolean(
    rfpContext && budgetField && rfpBudgetExceeded(values[budgetField.id], rfpContext),
  );

  useEffect(() => {
    // Manual/No (or cleared vendor) strips hidden CP values — allow refill
    // when Digital returns for the same vendor.
    if (!shouldAutofillVendorContacts || !selectedVendorId) {
      lastAutofillVendorIdRef.current = null;
      return;
    }

    // Capture before setValues — do not mutate the ref inside the updater
    // (Strict Mode double-invokes updaters and would skip vendor-change refill).
    const alreadyForVendor =
      lastAutofillVendorIdRef.current === selectedVendorId;

    // Already applied for this vendor (edit open, or Manual→Digital refill done).
    // Ref is cleared when leaving Digital so Manual→Digital can run again.
    if (alreadyForVendor) return;

    let cancelled = false;
    void (async () => {
      // Primary empty (e.g. Manual → Digital) → hit API again; else use cache.
      const result = primaryEmpty ? await refetchVendorDetail() : null;
      if (cancelled) return;
      const detail =
        result?.data ??
        (vendorDetail?.id === selectedVendorId ? vendorDetail : undefined);
      if (!detail || detail.id !== selectedVendorId) return;

      setValues((current) =>
        applyVendorToCounterpartyFields(fields, current, detail),
      );
      lastAutofillVendorIdRef.current = selectedVendorId;
    })();

    return () => {
      cancelled = true;
    };
  }, [
    fields,
    selectedVendorId,
    shouldAutofillVendorContacts,
    vendorDetail,
    primaryEmpty,
    refetchVendorDetail,
  ]);

  useEffect(() => {
    if (!isFromRfp || !rfpContext?.existingContractSubmissionId) return;
    void navigate({
      to: '/contracts/$submissionId/edit',
      params: { submissionId: rfpContext.existingContractSubmissionId },
      replace: true,
    });
  }, [isFromRfp, rfpContext?.existingContractSubmissionId, navigate]);

  useEffect(() => {
    if (
      !isFromRfp ||
      !rfpContextQuery.isError ||
      leavingFromRfpCreateRef.current
    ) {
      return;
    }
    toast.error(t('contracts:formNotFound'));
    void navigate({
      to: '/rfp-management/$rfpId',
      params: { rfpId: rfpId! },
      search: { tabType: 'myRequest' },
    });
  }, [isFromRfp, rfpContextQuery.isError, navigate, rfpId, t]);

  useEffect(() => {
    if (!fields.length || hydratedRef.current) return;
    if (isFromRfp && (rfpContextQuery.isLoading || !rfpContext)) return;

    if (isEditMode) {
      if (!submission) return;
      hydratedRef.current = true;
      const hydrated = payloadToFormValues(fields, submission.payload ?? {});
      setValues(hydrated);
      // Keep saved CP contacts until the user changes vendor.
      const hydratedVendorId = vendorIdFromFormValue(
        hydrated[fields.find(isVendorField)?.id ?? ''],
      );
      if (hydratedVendorId) {
        lastAutofillVendorIdRef.current = hydratedVendorId;
      }
      return;
    }

    hydratedRef.current = true;
    const seeded: Record<string, unknown> = {};
    for (const f of fields) {
      if (f.fieldKey === 'requestor_name' || f.id === 'def-requestor-name') {
        seeded[f.id] = session.user.name ?? '';
      }
      if (f.fieldKey === 'requestor_email' || f.id === 'def-requestor-email') {
        seeded[f.id] = session.user.email;
      }
    }
    if (rfpContext) {
      Object.assign(seeded, seedValuesFromRfpContext(fields, rfpContext));
    }
    setValues(seeded);
  }, [
    submission,
    fields,
    isEditMode,
    isFromRfp,
    rfpContext,
    rfpContextQuery.isLoading,
    session.user.email,
    session.user.name,
  ]);

  const isValid = useMemo(
    () => isFormValid(displayFields, values),
    [displayFields, values],
  );
  const canSubmit = isValid;

  function collectAttachments() {
    const attachments: Array<{
      fileKey: string;
      kind: string;
      fieldKey?: string;
      originalFileName?: string;
      contentType?: string;
      sizeBytes?: number;
    }> = [];

    for (const field of fields) {
      if (field.type !== 'file') continue;
      const key = field.fieldKey?.trim() || field.id;
      const raw = values[key] ?? values[field.id];
      const isMsa = isMsaFileField(key, field.id);
      const refs = clampFileRefs(normalizeFileRefs(raw), {
        multiple: isMsa ? false : !!field.multiple,
        maxFiles: 10,
      });
      for (const ref of refs) {
        const path = String(ref.path ?? '').trim();
        if (!path) continue;
        attachments.push({
          fileKey: path,
          kind: isMsa ? 'msa' : 'field',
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
    const attachments = collectAttachments();
    return {
      formTemplateId: templateId,
      payload: buildSubmissionPayload(fields, values),
      requestorName: session.user.name ?? '',
      requestorEmail: session.user.email,
      ...buildSaveSubmissionMeta(fields, values),
      ...(attachments.length ? { attachments } : {}),
      ...(parentContractId ? { parentContractId } : {}),
      ...(linkedRfpId ? { rfpSubmissionId: linkedRfpId } : {}),
    };
  }

  async function invalidateContractQueries() {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: formSubmissionKeys.all,
        refetchType: 'all',
      }),
      queryClient.invalidateQueries({
        queryKey: formDetailKeys.all,
        refetchType: 'all',
      }),
    ]);
  }

  async function navigateAfterContractSave(submissionId: string) {
    if (isFromRfp) {
      leavingFromRfpCreateRef.current = true;
      await navigate({
        to: '/contracts/$submissionId',
        params: { submissionId },
        search: { tabType: CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST },
      });
      await invalidateContractQueries();
      return;
    }

    await navigate({
      to: '/contracts',
      search: { tabType: CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST },
    });
    await invalidateContractQueries();
  }

  async function saveDraft() {
    if (
      isAmendMode ||
      isReferbackMode ||
      !fields.length ||
      isSubmitting ||
      !templateId
    )
      return;

    setIsSubmitting(true);
    toast.loading(t('contracts:formSavingDraft'), { id: 'contract-draft' });
    try {
      const result =
        isEditMode && submissionId
          ? await formSubmissionsApi.updateDraft(submissionId, buildBody())
          : await formSubmissionsApi.createDraft(buildBody());
      toast.success(t('contracts:formDraftSaved'), { id: 'contract-draft' });
      await navigateAfterContractSave(result.id);
    } catch {
      toast.error(t('contracts:formSaveFailed'), { id: 'contract-draft' });
    } finally {
      setIsSubmitting(false);
    }
  }

  function collectFieldErrors(): Record<string, string> {
    const next: Record<string, string> = {};
    const requiredMsg = t('contracts:fieldRequired');
    const currencyMsg = t('formBuilder:validation.currencyMustBePositive', {
      defaultValue: 'Please provide a valid budget value greater than 0.',
    });
    for (const f of displayFields) {
      if (!isFieldVisible(f, displayFields, values)) continue;
      if (isReferbackMode && f.businessLogic) continue;
      if (f.required && !isFieldFilled(f, values[f.id])) {
        next[f.id] = requiredMsg;
        continue;
      }
      if (!currencyAmountMustBePositive(f, values[f.id])) {
        next[f.id] = currencyMsg;
      }
    }
    return next;
  }

  async function resubmit() {
    if (
      !isReferbackMode ||
      !submissionId ||
      !templateId ||
      resubmittingRef.current
    ) {
      return;
    }

    const nextFieldErrors = collectFieldErrors();
    setFieldErrors(nextFieldErrors);

    if (Object.keys(nextFieldErrors).length > 0) {
      toast.error(t('contracts:formValidationError'));
      return;
    }

    resubmittingRef.current = true;
    setReferbackUiLocked(true);
    setIsSubmitting(true);
    toast.loading(t('contracts:formResubmitting'), { id: 'contract-resubmit' });
    try {
      await formSubmissionsApi.updateReferback(submissionId, buildBody());
      let hasEsignRun = false;
      try {
        await esignApi.getRunState(submissionId);
        hasEsignRun = true;
      } catch {
        // No e-sign run for this contract yet — skip restart.
      }
      if (hasEsignRun) {
        await esignApi.restart(submissionId);
      }
      toast.success(t('contracts:formResubmitted'), {
        id: 'contract-resubmit',
      });
      await navigate({
        to: '/contracts',
        search: { tabType: CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST },
      });
      await invalidateContractQueries();
    } catch {
      resubmittingRef.current = false;
      setIsSubmitting(false);
      toast.error(t('contracts:formResubmitFailed'), {
        id: 'contract-resubmit',
      });
    }
  }

  async function submitForm() {
    if (isSubmitting || isReferbackMode) return;

    const nextFieldErrors = collectFieldErrors();
    setFieldErrors(nextFieldErrors);

    if (Object.keys(nextFieldErrors).length > 0) {
      toast.error(t('contracts:formValidationError'));
      return;
    }

    const body = buildBody();
    setIsSubmitting(true);
    toast.loading(t('contracts:formSubmitting'), { id: 'contract-submit' });
    try {
      const result =
        isAmendMode && submissionId
          ? await formSubmissionsApi.submitAmend(submissionId, body)
          : isEditMode && submissionId
            ? await formSubmissionsApi.submitDraft(submissionId, body)
            : await formSubmissionsApi.submit(body);
      toast.success(t('contracts:formSubmitted'), { id: 'contract-submit' });
      if (isAmendMode) {
        await navigate({ to: '/contract-repository' });
      } else {
        await navigateAfterContractSave(result.id);
      }
    } catch {
      toast.error(t('contracts:formSubmitFailed'), { id: 'contract-submit' });
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isReferbackMode) {
      void resubmit();
      return;
    }
    void submitForm();
  }

  const pageLoading =
    (isEditMode && isSubmissionLoading) ||
    (isFromRfp && publishedTemplateQuery.isLoading) ||
    (Boolean(templateId) && isLoading) ||
    (isFromRfp && rfpContextQuery.isLoading);

  const noPublishedContractForm =
    isFromRfp &&
    !publishedTemplateQuery.isLoading &&
    !publishedTemplateId;

  if (pageLoading) {
    return (
      <FeatureScrollPage
        width="wide"
        formSurface
        header={
          <PageHeader title={t('contracts:contractForm')} backTo="/contracts" />
        }
      >
        <p className="text-sm text-brand-muted">
          {t('contracts:loadingFormTypes')}
        </p>
      </FeatureScrollPage>
    );
  }

  if (
    noPublishedContractForm ||
    (isEditMode && (submissionError || !submission)) ||
    error ||
    !data ||
    (!isEditMode && data?.status !== 'published')
  ) {
    return (
      <FeatureScrollPage
        width="wide"
        formSurface
        header={
          <PageHeader title={t('contracts:contractForm')} backTo="/contracts" />
        }
      >
        <p className="text-sm text-danger">
          {noPublishedContractForm
            ? t('contracts:noPublishedContractForm')
            : t('contracts:formNotFound')}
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
          description={data.description ?? t('contracts:contractFormDescription')}
          backTo="/contracts"
        />
      }
    >
      <Card className="mx-auto w-full min-w-0 max-w-5xl overflow-x-clip">
        <div className="border-b border-brand-border bg-brand-hover rounded-t-xl px-3 py-3 sm:px-6 sm:py-4">
          <p className="truncate text-sm font-medium text-brand-ink/70">
            {t('contracts:contractForm')}
          </p>
        </div>
        <form
          ref={formRef}
          className="min-w-0 p-3 sm:p-6 md:p-8"
          onSubmit={handleFormSubmit}
        >
          {budgetExceeded && rfpContext ? (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-warning/50 bg-warning/10 px-3 py-2 text-sm text-warning-800 dark:text-warning-400"
            >
              {t('contracts:rfpBudgetExceeded', {
                amount: rfpContext.budgetValue.amount,
                currency: rfpContext.budgetValue.currency,
              })}
            </p>
          ) : null}
          {displayFields.length ? (
            <FormPagedRenderer
              fields={displayFields}
              settings={settings}
              values={values}
              fieldErrors={fieldErrors}
              responsiveCanvas
              onChange={(fieldId, rawValue) => {
                const field = displayFields.find((f) => f.id === fieldId);
                if (isReferbackMode && field?.businessLogic) return;
                if (isRfpLinked && field && isRfpPrefillField(field)) return;
                if (
                  shouldAutofillVendorContacts &&
                  field &&
                  isPrimaryCounterpartyField(field)
                ) {
                  return;
                }
                const lockedCurrency =
                  rfpContext?.budgetValue.currency ??
                  (values[fieldId] as { currency?: string } | undefined)?.currency;
                const value =
                  isRfpLinked &&
                    field &&
                    isRfpBudgetField(field) &&
                    lockedCurrency &&
                    rawValue &&
                    typeof rawValue === 'object'
                    ? { ...rawValue, currency: lockedCurrency }
                    : rawValue;
                setFieldErrors((current) => {
                  if (!current[fieldId]) return current;
                  if (field && !isFieldFilled(field, value)) return current;
                  if (field && !currencyAmountMustBePositive(field, value)) {
                    return current;
                  }
                  const { [fieldId]: _, ...rest } = current;
                  return rest;
                });
                setValues((currentValues) =>
                  handleConditionalFormChange(
                    displayFields,
                    currentValues,
                    fieldId,
                    value,
                  ),
                );
              }}
              onAction={(action) => {
                if (action === 'submit') formRef.current?.requestSubmit();
              }}
              submitting={isSubmitting}
              valid={canSubmit}
            />
          ) : (
            <p className="text-sm text-brand-muted">
              {t('contracts:formNotFound')}
            </p>
          )}

          <div className="relative z-0 mt-8 flex flex-col-reverse gap-3 border-t border-brand-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <Button
              size="sm"
              variant="outline"
              type="button"
              className="w-full cursor-pointer sm:w-auto"
              onClick={() =>
                void navigate({
                  to: '/contracts',
                  search: { tabType: CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST },
                })
              }
            >
              {t('common:cancel')}
            </Button>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:justify-end">
              {isReferbackMode ? (
                <Button
                  variant="success"
                  size="sm"
                  type="button"
                  className="w-full cursor-pointer sm:w-auto"
                  disabled={!displayFields.length || isSubmitting}
                  onClick={() => void resubmit()}
                >
                  {t('contracts:resubmit')}
                </Button>
              ) : (
                <>
                  {!isAmendMode ? (
                    <Button
                      variant="warning"
                      size="sm"
                      className="w-full cursor-pointer sm:w-auto"
                      type="button"
                      disabled={!fields.length || isSubmitting}
                      onClick={() => void saveDraft()}
                    >
                      {t('common:saveDraft')}
                    </Button>
                  ) : null}
                  <Button
                    variant="success"
                    size="sm"
                    type="submit"
                    className="w-full cursor-pointer sm:w-auto"
                    disabled={!fields.length || isSubmitting}
                  >
                    {t('contracts:submit')}
                  </Button>
                </>
              )}
            </div>
          </div>
        </form>
      </Card>
    </FeatureScrollPage>
  );
}
