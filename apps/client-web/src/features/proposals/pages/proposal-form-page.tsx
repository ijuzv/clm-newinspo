import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { DocumentPlusIcon } from '@heroicons/react/24/outline';
import { PageHeader } from '../../../components/layout/page.js';
import { useFormTemplate, useTemplatesDropdown } from '../../form-builder/api/queries.js';
import { FormPagedRenderer } from '../../form-builder/components/FormPagedRenderer.js';
import { handleConditionalFormChange } from '../../form-builder/lib/form-conditions.js';
import {
  buildSubmissionPayload,
  payloadToFormValues,
} from '../../form-builder/lib/form-field-utils.js';
import { applyProposalFieldDefaults } from '../../form-builder/lib/default-proposal-fields.js';
import {
  applyPricingAmountFromCriteria,
  isPricingCriteriaEnabled,
} from '../../form-builder/lib/pricing-criteria-total.js';
import { isProposalsFormType, PROPOSALS_FORM_TYPE } from '../../form-builder/lib/form-catalog.js';
import {
  currencyAmountMustBePositive,
  isFieldFilled,
  isFieldVisible,
  isFormValid,
  parseSchema,
} from '../../form-builder/lib/form-types.js';
import { toast } from '../../form-builder/lib/toast.js';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import { FeatureScrollPage } from '../../rfp-management/components/procurement-ui.js';
import { usePermissions } from '../../../lib/permissions/index.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import {
  useCreateProposal,
  useOpenVendorRfp,
  useProposalDetail,
  useSaveProposal,
} from '../api/queries.js';
import { PROPOSAL_STATUS } from '@clm/workflow';
import { isProposalSubmissionWindowOpen } from '../lib/proposal-display.js';

const PROPOSAL_FORM_ID = 'proposal-form';

type SaveIntent = 'draft' | 'submit';

export function ProposalFormPage(): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const invited =
    can(PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST) &&
    !can(PERMISSIONS.VIEW_PROPOSAL_INTERNAL_INSIGHTS);
  const params = useParams({ strict: false });
  const proposalId =
    typeof params.proposalId === 'string' ? params.proposalId : '';
  const rfpId = typeof params.rfpId === 'string' ? params.rfpId : '';
  const isNew = Boolean(rfpId) && !proposalId;
  const formRef = useRef<HTMLFormElement>(null);
  const hydratedRef = useRef(false);
  const proposalQuery = useProposalDetail(proposalId);
  const openRfpQuery = useOpenVendorRfp(rfpId, isNew && invited);
  const selectedRfp = isNew && openRfpQuery.data
    ? {
        id: openRfpQuery.data.rfpSubmissionId,
        rfpName: openRfpQuery.data.rfpName,
        rfpNumber: openRfpQuery.data.rfpNumber,
        rfpStatus: openRfpQuery.data.rfpStatus,
        submissionStartDate: openRfpQuery.data.submissionStartDate,
        submissionDeadline: openRfpQuery.data.submissionDeadline,
        proposalTemplateId: openRfpQuery.data.proposalTemplateId,
      }
    : undefined;
  const publishedTemplates = useTemplatesDropdown(PROPOSALS_FORM_TYPE, isNew);
  const templateId = isNew
    ? (selectedRfp?.proposalTemplateId ||
      publishedTemplates.data?.[0]?.id ||
      '')
    : (proposalQuery.data?.proposalTemplateId ?? '');
  const { data, isLoading, error } = useFormTemplate(templateId);
  const createProposal = useCreateProposal();
  const saveProposal = useSaveProposal();
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const windowOpen = selectedRfp
    ? isProposalSubmissionWindowOpen(selectedRfp)
    : false;
  const readOnly = isNew
    ? Boolean(selectedRfp) && !windowOpen
    : !(
      proposalQuery.data?.editable === true ||
      proposalQuery.data?.canEdit === true
    );
  // Draft only before first submit; submitted+ edits re-submit only.
  const proposalStatus =
    proposalQuery.data?.status?.trim().toLowerCase() ?? '';
  const showSaveDraft =
    isNew ||
    !proposalStatus ||
    proposalStatus === PROPOSAL_STATUS.DRAFT ||
    proposalStatus === PROPOSAL_STATUS.OPEN;

  useEffect(() => {
    if (!isNew || !openRfpQuery.data) return;
    if (
      openRfpQuery.data.invitationStatus === 'declined' ||
      openRfpQuery.data.invitationStatus === 'expired'
    ) {
      void navigate({ to: '/proposals', replace: true });
      return;
    }
    if (openRfpQuery.data.existingProposalId) {
      void navigate({
        to: '/proposals/form/$proposalId',
        params: { proposalId: openRfpQuery.data.existingProposalId },
        replace: true,
      });
    }
  }, [isNew, navigate, openRfpQuery.data]);

  useEffect(() => {
    if (isNew) {
      if (!selectedRfp || windowOpen) return;
      void navigate({ to: '/proposals', replace: true });
      return;
    }
    if (
      !proposalQuery.data ||
      proposalQuery.data.editable ||
      proposalQuery.data.canEdit
    ) {
      return;
    }
    void navigate({
      to: '/proposals/view/$proposalId',
      params: { proposalId },
      replace: true,
    });
  }, [isNew, navigate, proposalId, proposalQuery.data, selectedRfp, windowOpen]);
  const { fields: schemaFields, settings } = useMemo(
    () => parseSchema(data?.schema),
    [data?.schema],
  );
  const fields = useMemo(
    () => applyProposalFieldDefaults(schemaFields),
    [schemaFields],
  );
  const pricingOn = isPricingCriteriaEnabled(fields, values);
  const displayFields = useMemo(
    () =>
      fields.map((field) => ({
        ...field,
        ...((readOnly ||
          (pricingOn && field.fieldKey === 'total_proposal_amount')) && {
          readOnly: true,
        }),
      })),
    [fields, pricingOn, readOnly],
  );

  useEffect(() => {
    if (!fields.length || hydratedRef.current) return;
    if (!isNew && !proposalQuery.data) return;
    hydratedRef.current = true;
    if (isNew) return;
    const next = payloadToFormValues(
      fields,
      proposalQuery.data?.payload ?? {},
    );
    const toggle = fields.find(
      (field) => field.fieldKey === 'include_pricing_criteria',
    );
    if (
      toggle &&
      (next[toggle.id] === undefined ||
        next[toggle.id] === null ||
        next[toggle.id] === '')
    ) {
      next[toggle.id] =
        proposalQuery.data?.showPricingCriteria === false ? 'false' : 'true';
    }
    setValues(applyPricingAmountFromCriteria(fields, next));
  }, [fields, isNew, proposalQuery.data]);

  const valid = useMemo(
    () => isFormValid(displayFields, values),
    [displayFields, values],
  );

  function collectFieldErrors(): Record<string, string> {
    const next: Record<string, string> = {};
    const requiredMsg = t('proposals:form.fieldRequired', {
      defaultValue: 'This field is required.',
    });
    const currencyMsg = t('formBuilder:validation.currencyMustBePositive', {
      defaultValue: 'Please provide a valid budget value greater than 0.',
    });
    for (const field of fields) {
      if (!isFieldVisible(field, fields, values)) continue;
      if (field.required && !isFieldFilled(field, values[field.id])) {
        next[field.id] = requiredMsg;
        continue;
      }
      if (!currencyAmountMustBePositive(field, values[field.id])) {
        next[field.id] = currencyMsg;
      }
    }
    return next;
  }

  async function save(intent: SaveIntent): Promise<void> {
    if (!fields.length || !data || isSaving || readOnly) return;
    if (intent === 'draft' && !showSaveDraft) return;
    if (intent === 'submit') {
      const nextErrors = collectFieldErrors();
      setFieldErrors(nextErrors);
      if (Object.keys(nextErrors).length > 0) {
        toast.error(
          t('proposals:form.validationIncomplete', {
            defaultValue: 'Complete all required fields before submitting.',
          }),
        );
        return;
      }
    }

    const body = {
      status: intent,
      payload: buildSubmissionPayload(fields, values),
    };
    const toastId = intent === 'draft' ? 'proposal-draft' : 'proposal-submit';
    setIsSaving(true);
    toast.loading(
      intent === 'draft'
        ? t('proposals:form.savingDraft', { defaultValue: 'Saving draft...' })
        : t('proposals:form.submitting', { defaultValue: 'Submitting...' }),
      { id: toastId },
    );

    try {
      if (isNew) {
        await createProposal.mutateAsync({
          rfpSubmissionId: rfpId,
          status: intent,
          payload: body.payload,
        });
      } else {
        await saveProposal.mutateAsync({ id: proposalId, body });
      }
      toast.success(
        intent === 'draft'
          ? t('proposals:response.saved')
          : t('proposals:response.submitted'),
        { id: toastId },
      );
      await navigate({ to: '/proposals' });
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t('proposals:response.errors.saveFailed'),
        { id: toastId },
      );
    } finally {
      setIsSaving(false);
    }
  }

  const loading =
    isLoading ||
    (isNew
      ? (invited ? openRfpQuery.isLoading : listQuery.isLoading) ||
      publishedTemplates.isLoading
      : proposalQuery.isLoading);
  const loadError =
    error ||
    (isNew
      ? (invited ? openRfpQuery.error : listQuery.error) || publishedTemplates.error
      : proposalQuery.error);
  // Bound id may be inactive after a newer proposal form is published.
  const missingTemplate =
    !loading && (!data || !isProposalsFormType(data.form_type));

  if (loading) {
    return (
      <FeatureScrollPage
        width="wide"
        formSurface
        header={
          <PageHeader
            title={t('proposals:form.title')}
            icon={DocumentPlusIcon}
            backTo="/proposals"
          />
        }
      >
        <p className="text-sm text-brand-muted">{t('common:loading')}</p>
      </FeatureScrollPage>
    );
  }

  if (loadError || missingTemplate || !data || (!isNew && !proposalQuery.data)) {
    return (
      <FeatureScrollPage
        width="wide"
        formSurface
        header={
          <PageHeader
            title={t('proposals:form.title')}
            icon={DocumentPlusIcon}
            backTo="/proposals"
          />
        }
      >
        <p className="text-sm text-danger">
          {t('proposals:form.publishedFormNotFound', {
            defaultValue: 'A published proposal form could not be found.',
          })}
        </p>
      </FeatureScrollPage>
    );
  }

  const rfpLabel =
    selectedRfp?.rfpNumber ??
    selectedRfp?.rfpName ??
    proposalQuery.data?.rfpSubmissions?.rfpNumber ??
    proposalQuery.data?.rfpSubmissions?.rfpName ??
    t('proposals:list.rfp');

  return (
    <FeatureScrollPage
      width="wide"
      formSurface
      header={
        <PageHeader
          title={data.title}
          description={rfpLabel}
          icon={DocumentPlusIcon}
          backTo="/proposals"
          actions={
            readOnly ? undefined : (
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:justify-end">
                {showSaveDraft ? (
                  <Button
                    variant="warning"
                    size="sm"
                    type="button"
                    className="w-full cursor-pointer sm:w-auto"
                    disabled={!fields.length || isSaving}
                    onClick={() => void save('draft')}
                  >
                    {t('proposals:response.saveDraft')}
                  </Button>
                ) : null}
                <Button
                  variant="success"
                  size="sm"
                  type="submit"
                  form={PROPOSAL_FORM_ID}
                  className="w-full cursor-pointer sm:w-auto"
                  disabled={!fields.length || isSaving}
                >
                  {t('proposals:response.submit')}
                </Button>
              </div>
            )
          }
        />
      }
    >
      <Card className="mx-auto w-full min-w-0 max-w-5xl">
        <div className="border-b border-brand-border bg-brand-hover rounded-t-xl px-3 py-3 sm:px-6 sm:py-4">
          <p className="truncate text-sm font-medium text-brand-ink/70">
            {t('proposals:form.formLabel', { defaultValue: 'Proposal form' })}
          </p>
        </div>
        <form
          id={PROPOSAL_FORM_ID}
          ref={formRef}
          className="min-w-0 p-3 sm:p-6 md:p-8"
          onSubmit={(event) => {
            event.preventDefault();
            if (!readOnly) void save('submit');
          }}
        >
          {fields.length ? (
            <FormPagedRenderer
              fields={displayFields}
              settings={settings}
              values={values}
              fieldErrors={fieldErrors}
              responsiveCanvas
              submitting={isSaving}
              onChange={(fieldId, value) => {
                if (readOnly) return;
                const field = fields.find((f) => f.id === fieldId);
                setFieldErrors((current) => {
                  if (!current[fieldId]) return current;
                  if (field && !isFieldFilled(field, value)) return current;
                  if (field && !currencyAmountMustBePositive(field, value)) {
                    return current;
                  }
                  const next = { ...current };
                  delete next[fieldId];
                  return next;
                });
                setValues((current) =>
                  handleConditionalFormChange(
                    fields,
                    current,
                    fieldId,
                    value,
                  ),
                );
              }}
              onAction={(action) => {
                if (readOnly) return;
                if (action === 'submit') {
                  formRef.current?.requestSubmit();
                }
                if (
                  showSaveDraft &&
                  (action === 'draft' || action === 'save')
                ) {
                  void save('draft');
                }
              }}
              valid={valid}
            />
          ) : (
            <p className="text-sm text-brand-muted">
              {t('proposals:form.publishedFormNotFound', {
                defaultValue: 'A published proposal form could not be found.',
              })}
            </p>
          )}
        </form>
      </Card>
    </FeatureScrollPage>
  );
}
