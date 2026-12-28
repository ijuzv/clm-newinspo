import React, { useState } from 'react';
import {
  Link,
  useNavigate,
  useParams,
  useRouteContext,
  useSearch,
} from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { FORM_SUBMISSION_STATUS } from '@clm/workflow';
import { useQueryClient } from '@tanstack/react-query';
import { Page, PageBody, PageHeader } from '../../../components/layout/page.js';
import { Card } from '../../form-builder/ui/card.js';
import { Button } from '../../form-builder/ui/button.js';
import {
  CONTRACT_DETAIL_TAB_TYPES,
  canShowContractApprovalActions,
  canShowContractEditAction,
  parseContractListTabType,
} from '../../../lib/common/constants.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';
import {
  ApprovalActionModal,
  approvalActionNeedsModal,
  type ApprovalAction,
} from '../components/approval-action-modal.js';
import { ContractAttachmentsCard } from '../components/contract-attachments-card.js';
import { ContractRfpOverviewCard } from '../components/contract-rfp-overview-card.js';
import { ContractDetailHeader } from '../components/contract-detail-header.js';
import { ContractDetailsCard } from '../components/contract-details-card.js';
import { ContractOverviewCard } from '../components/contract-overview-card.js';
import { ContractQuestionnaireCards } from '../components/contract-questionnaire-cards.js';
import { ContractWorkflowPreview } from '../components/contract-workflow-preview.js';
import { formActionsApi, toFormActionApiType } from '../api/form-actions-api.js';
import {
  downloadFromUrl,
  fileNameFromDownloadUrl,
} from '../lib/download-from-url.js';
import { UploadSignedDocumentModal } from '../components/upload-signed-document-modal.js';
import { useFormSubmission, formDetailKeys } from '../use-form-submission.js';
import { formSubmissionKeys } from '../../form-builder/api/queries.js';

export function ContractDetailPage(): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session } = useRouteContext({ from: '/protected' });
  const [action, setAction] = useState<ApprovalAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [retriggeringCp, setRetriggeringCp] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [uploadSignedOpen, setUploadSignedOpen] = useState(false);
  const { submissionId } = useParams({
    from: '/protected/contracts/$submissionId',
  });
  const { tabType, page, pageSize } = useSearch({
    from: '/protected/contracts/$submissionId',
  });
  const listBackSearch = {
    tabType: parseContractListTabType(tabType),
    ...(page != null ? { page } : {}),
    ...(pageSize != null ? { pageSize } : {}),
  };
  const { data, isLoading, isFetching, error } = useFormSubmission(submissionId, tabType);

  if (isLoading) {
    return (
      <Page width="wide">
        <PageHeader
          title={t('contracts:detailLoading')}
          backTo="/contracts"
          backSearch={listBackSearch}
        />
        <PageBody>
          <Card>
            <div className="clm-card-pad space-y-3">
              <div className="h-8 w-2/3 max-w-md animate-pulse rounded-lg bg-brand-hover" />
              <div className="h-32 animate-pulse rounded-xl bg-brand-hover" />
              <div className="h-48 animate-pulse rounded-xl bg-brand-hover" />
            </div>
          </Card>
        </PageBody>
      </Page>
    );
  }

  if (error || !data) {
    return (
      <Page width="wide">
        <PageHeader
          title={t('contracts:detailNotFound')}
          backTo="/contracts"
          backSearch={listBackSearch}
        />
        <PageBody>
          <Card>
            <p className="clm-card-pad text-sm text-brand-muted">
              {t('contracts:detailNotFound')}
            </p>
            <div className="px-4 pb-4">
              <Link
                to="/contracts"
                search={listBackSearch}
                className="text-sm text-primary underline"
              >
                {t('contracts:title')}
              </Link>
            </div>
          </Card>
        </PageBody>
      </Page>
    );
  }

  const showApprovalActions =
    canShowContractApprovalActions(tabType) && data.actions.isApprover;
  const showEdit =
    canShowContractEditAction(tabType) &&
    (data.actions.isEdit === true ||
      data.isEditable === true ||
      data.status === FORM_SUBMISSION_STATUS.DRAFT);

  const showResendEsign =
    tabType === CONTRACT_DETAIL_TAB_TYPES.ESIGN_APPROVALS &&
    data.actions.isResendEsign === true;
  const showRestartWorkflow =
    tabType === CONTRACT_DETAIL_TAB_TYPES.ESIGN_APPROVALS &&
    data.actions.isRestartWorkflow === true;
  const showCompleteStep = data.actions.isCompleteStep === true;
  const showCounterPartyRetrigger = data.actions.counterPartyRetrigger === true;

  // Flags from GET /form-detail actions (after load).
  const showDownloadContract = data.actions.msaDocument === true;
  const showUploadContract = data.actions.msaUpload === true;
  const msaDownloadUrl = data.attachments.msaDocumentUrl;

  const sessionUser = {
    name: session.user.name ?? '',
    email: session.user.email,
  };

  function navigateAfterAction(): void {
    void navigate({
      to: '/contracts',
      search: listBackSearch,
    });
  }

  async function refreshAfterAction(): Promise<void> {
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

  async function handleApprovalClick(next: ApprovalAction): Promise<void> {
    if (!data || actionBusy) return;
    if (approvalActionNeedsModal(next, data.actions)) {
      setAction(next);
      return;
    }
    setActionBusy(true);
    try {
      const result = await formActionsApi.perform({
        action: toFormActionApiType(next),
        formId: data.id,
        comments: null,
      });
      await refreshAfterAction();
      toastSuccess(result.message || t('contracts:actionModal.submit'));
      navigateAfterAction();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : t('contracts:actionModal.submitFailed', {
              defaultValue: 'Action failed',
            });
      try {
        const parsed = JSON.parse(message) as { message?: string };
        toastError(parsed.message || message);
      } catch {
        toastError(message);
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleResendSigningLink(): Promise<void> {
    if (resending || restarting || retriggeringCp || !data) return;
    setResending(true);
    try {
      const result = await formActionsApi.resendEsign(data.id);
      toastSuccess(
        result.message || t('contracts:actionModal.resendSigningSuccess'),
      );
      await refreshAfterAction();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : t('contracts:actionModal.resendSigningFailed');
      toastError(message);
    } finally {
      setResending(false);
    }
  }

  async function handleCompleteStep(): Promise<void> {
    if (!data || actionBusy) return;
    setActionBusy(true);
    try {
      const result = await formActionsApi.perform({
        action: 'completeStep',
        formId: data.id,
        comments: null,
      });
      await refreshAfterAction();
      toastSuccess(
        result.message || t('contracts:actionModal.completeStepSuccess'),
      );
      navigateAfterAction();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : t('contracts:actionModal.completeStepFailed');
      try {
        const parsed = JSON.parse(message) as { message?: string };
        toastError(parsed.message || message);
      } catch {
        toastError(message);
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleRestartWorkflow(): Promise<void> {
    if (restarting || resending || retriggeringCp || !data) return;
    setRestarting(true);
    try {
      const result = await formActionsApi.restartWorkflow(data.id);
      toastSuccess(
        result.message || t('contracts:actionModal.restartWorkflowSuccess'),
      );
      await refreshAfterAction();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : t('contracts:actionModal.restartWorkflowFailed');
      toastError(message);
    } finally {
      setRestarting(false);
    }
  }

  async function handleRetriggerCounterparty(): Promise<void> {
    if (retriggeringCp || resending || restarting || !data) return;
    setRetriggeringCp(true);
    try {
      const result = await formActionsApi.retriggerCounterpartySign(data.id);
      toastSuccess(
        result.message || t('contracts:retriggerCounterpartySuccess'),
      );
      await refreshAfterAction();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : t('contracts:retriggerCounterpartyFailed');
      toastError(message);
    } finally {
      setRetriggeringCp(false);
    }
  }

  async function handleDownloadContract(): Promise<void> {
    if (!msaDownloadUrl || downloading) return;
    setDownloading(true);
    try {
      await downloadFromUrl(
        msaDownloadUrl,
        fileNameFromDownloadUrl(msaDownloadUrl),
      );
    } catch (err) {
      toastError(
        err instanceof Error
          ? err.message
          : t('contracts:downloadContractUnavailable'),
      );
    } finally {
      setDownloading(false);
    }
  }

  const actions = (
    <>
      {showDownloadContract ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!msaDownloadUrl || downloading}
          title={
            msaDownloadUrl
              ? undefined
              : t('contracts:downloadContractUnavailable')
          }
          onClick={() => void handleDownloadContract()}
        >
          {downloading
            ? t('common:saving', { defaultValue: 'Saving…' })
            : t('contracts:downloadContract')}
        </Button>
      ) : null}
      {showUploadContract ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setUploadSignedOpen(true)}
        >
          {t('contracts:uploadContract')}
        </Button>
      ) : null}
      {showResendEsign ? (
        <Button
          type="button"
          size="sm"
          variant="info"
          disabled={resending || restarting || retriggeringCp}
          onClick={() => void handleResendSigningLink()}
        >
          {resending
            ? t('common:saving', { defaultValue: 'Saving…' })
            : t('contracts:resendSigningLink')}
        </Button>
      ) : null}
      {showCounterPartyRetrigger ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={retriggeringCp || resending || restarting}
          onClick={() => void handleRetriggerCounterparty()}
        >
          {retriggeringCp
            ? t('common:saving', { defaultValue: 'Saving…' })
            : t('contracts:retriggerCounterpartySign')}
        </Button>
      ) : null}
      {showRestartWorkflow ? (
        <Button
          type="button"
          size="sm"
          variant="warning"
          disabled={restarting || resending || retriggeringCp}
          onClick={() => void handleRestartWorkflow()}
        >
          {restarting
            ? t('common:saving', { defaultValue: 'Saving…' })
            : t('contracts:restartWorkflow')}
        </Button>
      ) : null}
      {showCompleteStep ? (
        <Button
          type="button"
          size="sm"
          variant="success"
          disabled={actionBusy || resending || restarting}
          onClick={() => void handleCompleteStep()}
        >
          {actionBusy
            ? t('common:saving', { defaultValue: 'Saving…' })
            : t('contracts:completeStep')}
        </Button>
      ) : null}
      {showApprovalActions ? (
        <>
          <Button
            type="button"
            size="sm"
            variant="success"
            disabled={actionBusy}
            onClick={() => void handleApprovalClick('approve')}
          >
            {t('contracts:approve')}
          </Button>
          {data.actions.isRejection ? (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={actionBusy}
              onClick={() => void handleApprovalClick('reject')}
            >
              {t('contracts:reject')}
            </Button>
          ) : null}
          {data.actions.isReferBack ? (
            <Button
              type="button"
              size="sm"
              variant="warning"
              disabled={actionBusy}
              onClick={() => void handleApprovalClick('refer_back')}
            >
              {t('contracts:referBack')}
            </Button>
          ) : null}
        </>
      ) : null}
      {showEdit ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() =>
            void navigate({
              to: '/contracts/$submissionId/edit',
              params: { submissionId },
            })
          }
        >
          {t('contracts:edit')}
        </Button>
      ) : null}
    </>
  );

  return (
    <Page width="wide">
      <PageBody className="space-y-2">
        <ContractDetailHeader
          submission={data}
          backTo="/contracts"
          backSearch={listBackSearch}
          actions={actions}
        />
        <ContractWorkflowPreview
          workflow={data.workflowPreview}
          currentLevelOrder={data.actions.currentLevelOrder}
          activity={data.activity}
          title={data.title}
          summary={data.summary}
          aiSummary={data.aiSummary}
          isDetailFetching={isFetching}
        />
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
          <ContractOverviewCard submission={data} />
          <div className="flex min-h-0 flex-col gap-2">
            {data.rfpOverview ? (
              <ContractRfpOverviewCard overview={data.rfpOverview} />
            ) : null}
            <ContractAttachmentsCard submission={data} />
          </div>
        </div>
        <ContractDetailsCard submission={data} />
        <ContractQuestionnaireCards questionnaires={data.questionnaires} />
        <ApprovalActionModal
          action={action}
          actions={data.actions}
          submissionId={data.id}
          workflowPreview={data.workflowPreview}
          sessionUser={sessionUser}
          contractTitle={data.title}
          onClose={() => setAction(null)}
          onSuccess={navigateAfterAction}
        />
        <UploadSignedDocumentModal
          open={uploadSignedOpen}
          submissionId={data.id}
          onClose={() => setUploadSignedOpen(false)}
        />
      </PageBody>
    </Page>
  );
}
