import { useEffect, useMemo, useState } from 'react';
import { Modal } from '@heroui/react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { useFormTemplate } from '../../form-builder/api/queries.js';
import { FormPagedRenderer } from '../../form-builder/components/FormPagedRenderer.js';
import { handleConditionalFormChange } from '../../form-builder/lib/form-conditions.js';
import {
  isFieldFilled,
  isFieldVisible,
  parseSchema,
} from '../../form-builder/lib/form-types.js';
import { Button } from '../../form-builder/ui/button.js';
import {
  umInputClass,
  umTextareaClass,
} from '../../user-management/components/shared/um-styles.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';
import type {
  FormSubmissionActions,
  FormSubmissionWorkflowPreview,
} from '../types.js';
import {
  formActionsApi,
  toFormActionApiType,
  type PerformFormActionBody,
  type PerformFormActionResult,
} from '../api/form-actions-api.js';
import { formSubmissionKeys } from '../../form-builder/api/queries.js';
import { formDetailKeys } from '../use-form-submission.js';

export type ApprovalAction = 'approve' | 'reject' | 'refer_back';

/** Open modal only when the action needs user input; otherwise submit immediately. */
export function approvalActionNeedsModal(
  action: ApprovalAction,
  actions: FormSubmissionActions,
): boolean {
  if (action === 'approve') {
    return (
      actions.isApproveComments === true ||
      actions.isApproveQuestionnaire === true ||
      actions.isWitnessRequired === true ||
      actions.isEsignRequired === true
    );
  }
  if (action === 'reject') {
    return (
      actions.isRejectComments === true ||
      actions.isRejectQuestionnaire === true
    );
  }
  return actions.isReferBackComments === true;
}

type Props = {
  action: ApprovalAction | null;
  actions: FormSubmissionActions;
  submissionId: string;
  workflowPreview: FormSubmissionWorkflowPreview | null;
  sessionUser: { name: string; email: string };
  contractTitle?: string | null;
  onClose: () => void;
  onSuccess?: () => void;
  perform?: (body: PerformFormActionBody) => Promise<PerformFormActionResult>;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseApiError(err: unknown): string {
  if (!(err instanceof Error)) return 'Request failed';
  try {
    const parsed = JSON.parse(err.message) as { message?: string };
    if (parsed?.message) return parsed.message;
  } catch {
    /* raw text */
  }
  return err.message || 'Request failed';
}

export function ApprovalActionModal({
  action,
  actions,
  submissionId,
  workflowPreview: _workflowPreview,
  sessionUser: _sessionUser,
  contractTitle: _contractTitle,
  onClose,
  onSuccess,
  perform,
}: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [comments, setComments] = useState('');
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [commentsError, setCommentsError] = useState('');
  const [witnessName, setWitnessName] = useState('');
  const [witnessEmail, setWitnessEmail] = useState('');
  const [witnessNameError, setWitnessNameError] = useState('');
  const [witnessEmailError, setWitnessEmailError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const questionnaireId =
    action === 'approve'
      ? actions.approveQuestionnaireId
      : action === 'reject'
        ? actions.rejectQuestionnaireId
        : null;
  const questionnaireRequired =
    (action === 'approve' && actions.isApproveQuestionnaire) ||
    (action === 'reject' && actions.isRejectQuestionnaire);
  const commentsRequired =
    (action === 'approve' && actions.isApproveComments) ||
    (action === 'reject' && actions.isRejectComments) ||
    (action === 'refer_back' && actions.isReferBackComments);
  const witnessRequired = action === 'approve' && actions.isWitnessRequired;
  const showEsignNotice =
    action === 'approve' && actions.isEsignRequired && !witnessRequired;

  const questionnaire = useFormTemplate(questionnaireId ?? '');
  const schema = useMemo(
    () => parseSchema(questionnaire.data?.schema),
    [questionnaire.data?.schema],
  );
  /** Dialog always stacks Q→A rows (ignore freeform canvas positions). */
  const questionnaireSettings = useMemo(
    () => ({
      ...schema.settings,
      layoutMode: 'grid' as const,
      columnCount: 1 as const,
    }),
    [schema.settings],
  );
  const questionnaireFields = useMemo(
    () =>
      schema.fields
        .filter((field) => field.type !== 'button')
        .sort((a, b) => {
          const byY = (a.y ?? 0) - (b.y ?? 0);
          if (byY !== 0) return byY;
          return (a.x ?? 0) - (b.x ?? 0);
        }),
    [schema.fields],
  );

  useEffect(() => {
    setComments('');
    setValues({});
    setFieldErrors({});
    setCommentsError('');
    setWitnessName('');
    setWitnessEmail('');
    setWitnessNameError('');
    setWitnessEmailError('');
    setSubmitting(false);
  }, [action]);

  if (!action) return null;

  const title = t(`contracts:actionModal.${action}.title`);
  const questionnaireUnavailable =
    questionnaireRequired && (!questionnaireId || Boolean(questionnaire.error));

  function validate(): boolean {
    let valid = true;

    const nextFieldErrors: Record<string, string> = {};
    if (questionnaireRequired) {
      for (const field of questionnaireFields) {
        if (!isFieldVisible(field, questionnaireFields, values)) continue;
        if (field.required && !isFieldFilled(field, values[field.id])) {
          nextFieldErrors[field.id] = t('contracts:fieldRequired');
          valid = false;
        }
      }
      if (questionnaireUnavailable || questionnaireFields.length === 0) {
        valid = false;
      }
    }
    setFieldErrors(nextFieldErrors);

    const nextCommentsError =
      commentsRequired && !comments.trim()
        ? t('contracts:actionModal.commentsRequired')
        : '';
    setCommentsError(nextCommentsError);
    valid = valid && !nextCommentsError;

    if (witnessRequired) {
      const nextNameError = witnessName.trim()
        ? ''
        : t('contracts:actionModal.witnessNameRequired');
      const nextEmailError = !witnessEmail.trim()
        ? t('contracts:actionModal.witnessEmailRequired')
        : EMAIL_PATTERN.test(witnessEmail.trim())
          ? ''
          : t('contracts:actionModal.witnessEmailInvalid');
      setWitnessNameError(nextNameError);
      setWitnessEmailError(nextEmailError);
      valid = valid && !nextNameError && !nextEmailError;
    }

    return valid;
  }

  /** Detail/list only after form-actions finishes — avoids stale-flag UI glitches. */
  async function refreshDetailAfterAction(): Promise<void> {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: formDetailKeys.all,
        refetchType: 'all',
      }),
      queryClient.invalidateQueries({
        queryKey: formSubmissionKeys.all,
        refetchType: 'all',
      }),
    ]);
  }

  async function finishSuccess(message: string): Promise<void> {
    await refreshDetailAfterAction();
    toastSuccess(message);
    onClose();
    onSuccess?.();
  }

  async function submit(): Promise<void> {
    if (!validate() || submitting) return;

    // ponytail: must open synchronously on click — no noopener or we lose the Window ref
    const needsEsign = action === 'approve' && actions.isEsignRequired;
    const signTab = needsEsign ? window.open('', '_blank') : null;

    setSubmitting(true);
    try {
      const result = await (perform ?? formActionsApi.perform)({
        action: toFormActionApiType(action!),
        formId: submissionId,
        comments: comments.trim() || null,
        questionnaire:
          questionnaireRequired && questionnaireId
            ? questionnaireFields.map((field) => ({
              formTemplateId: questionnaireId,
              fieldId: field.id,
              value: values[field.id] ?? null,
            }))
            : undefined,
        witnessName: witnessRequired ? witnessName.trim() : null,
        witnessEmail: witnessRequired ? witnessEmail.trim() : null,
      });

      if (action === 'approve' && actions.isEsignRequired) {
        const signUrl = result.signUrl?.trim();
        if (signUrl && signTab) {
          signTab.location.href = signUrl;
          signTab.opener = null;
        } else if (signUrl) {
          toastError(t('contracts:actionModal.esignPopupBlocked'));
        } else {
          signTab?.close();
          toastError(t('contracts:actionModal.esignInitiatedNoToken'));
        }
        await finishSuccess(
          result.message || t('contracts:actionModal.esignOpeningSign'),
        );
        return;
      }

      await finishSuccess(
        result.message || t('contracts:actionModal.submit'),
      );
    } catch (e) {
      signTab?.close();
      toastError(
        parseApiError(e) ||
        t('contracts:actionModal.submitFailed', {
          defaultValue: 'Action failed',
        }),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal isOpen onOpenChange={(open) => !open && !submitting && onClose()}>
      <Modal.Backdrop isDismissable={false}>
        <Modal.Container size="lg" className="mx-3 w-full sm:mx-auto">
          <Modal.Dialog className="flex max-h-[80vh] w-full max-w-full flex-col overflow-hidden sm:max-w-2xl md:max-w-3xl">
            <Modal.Header className="sticky top-0 z-10 bg-clm-surface">
              <Modal.Heading>{title}</Modal.Heading>
            </Modal.Header>

            <Modal.Body className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-clm-surface">
              {commentsRequired ? (
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium">
                    {t('contracts:actionModal.comments')} <span className="text-danger">*</span>
                  </span>
                  <textarea
                    value={comments}
                    onChange={(event) => {
                      setComments(event.target.value);
                      setCommentsError('');
                    }}
                    placeholder={t(
                      `contracts:actionModal.${action}.commentsPlaceholder`,
                    )}
                    rows={4}
                    disabled={submitting}
                    aria-invalid={Boolean(commentsError)}
                    className={umTextareaClass}
                  />
                  {commentsError ? (
                    <span className="text-sm text-danger">{commentsError}</span>
                  ) : null}
                </label>
              ) : null}

              {questionnaireRequired ? (
                <section
                  className="space-y-3"
                  aria-busy={questionnaire.isLoading}
                >
                  <h3 className="font-semibold">
                    {t('contracts:actionModal.questionnaire')}
                  </h3>
                  {questionnaire.isLoading ? (
                    <p className="text-sm text-brand-muted">
                      {t('contracts:actionModal.questionnaireLoading')}
                    </p>
                  ) : questionnaireUnavailable ||
                    questionnaireFields.length === 0 ? (
                    <p role="alert" className="text-sm text-danger">
                      {t('contracts:actionModal.questionnaireUnavailable')}
                    </p>
                  ) : (
                    <div className="rounded-xl border border-brand-border bg-brand-hover/40 p-3 sm:p-4">
                      <FormPagedRenderer
                        className="space-y-4 [&_.grid]:!grid-cols-1"
                        fields={questionnaireFields}
                        settings={questionnaireSettings}
                        values={values}
                        onChange={(fieldId, value) => {
                          const field = questionnaireFields.find(
                            (f) => f.id === fieldId,
                          );
                          setFieldErrors((current) => {
                            if (!current[fieldId]) return current;
                            if (field && !isFieldFilled(field, value)) {
                              return current;
                            }
                            const next = { ...current };
                            delete next[fieldId];
                            return next;
                          });
                          setValues((current) =>
                            handleConditionalFormChange(
                              questionnaireFields,
                              current,
                              fieldId,
                              value,
                            ),
                          );
                        }}
                        fieldErrors={fieldErrors}
                      />
                    </div>
                  )}
                </section>
              ) : null}

              {showEsignNotice ? (
                <p className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm">
                  {t('contracts:actionModal.esignNotice')}
                </p>
              ) : null}

              {witnessRequired ? (
                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="space-y-1.5">
                    <span className="text-sm font-medium">
                      {t('contracts:actionModal.witnessName')} *
                    </span>
                    <input
                      value={witnessName}
                      disabled={submitting}
                      onChange={(event) => {
                        setWitnessName(event.target.value);
                        setWitnessNameError('');
                      }}
                      aria-invalid={Boolean(witnessNameError)}
                      className={`${umInputClass} h-10`}
                    />
                    {witnessNameError ? (
                      <span className="text-sm text-danger">
                        {witnessNameError}
                      </span>
                    ) : null}
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-sm font-medium">
                      {t('contracts:actionModal.witnessEmail')} *
                    </span>
                    <input
                      type="email"
                      value={witnessEmail}
                      disabled={submitting}
                      onChange={(event) => {
                        setWitnessEmail(event.target.value);
                        setWitnessEmailError('');
                      }}
                      aria-invalid={Boolean(witnessEmailError)}
                      className={`${umInputClass} h-10`}
                    />
                    {witnessEmailError ? (
                      <span className="text-sm text-danger">
                        {witnessEmailError}
                      </span>
                    ) : null}
                  </label>
                </section>
              ) : null}
            </Modal.Body>

            <Modal.Footer className="sticky bottom-0 z-10 bg-clm-surface">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={submitting}
              >
                {t('contracts:actionModal.cancel')}
              </Button>
              <Button
                type="button"
                onClick={() => void submit()}
                disabled={
                  submitting ||
                  questionnaire.isLoading ||
                  questionnaireUnavailable
                }
              >
                {submitting
                  ? t('common:saving', { defaultValue: 'Saving…' })
                  : t('contracts:actionModal.submit')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
