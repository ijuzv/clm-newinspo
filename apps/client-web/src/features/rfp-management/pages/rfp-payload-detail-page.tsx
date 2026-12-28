import { useMemo, useState } from 'react';
import {
  Link,
  useNavigate,
  useParams,
  useRouteContext,
  useSearch,
} from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { RFP_STATUS } from '@clm/workflow';
import {
  ApprovalActionModal,
  approvalActionNeedsModal,
  type ApprovalAction,
} from '../../contract-management/components/approval-action-modal.js';
import { toFormActionApiType } from '../../contract-management/api/form-actions-api.js';
import type { FormSubmissionActions } from '../../contract-management/types.js';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../../form-builder/ui/alert-dialog.js';
import { Input } from '../../form-builder/ui/input.js';
import { useFormTemplate } from '../../form-builder/api/queries.js';
import { toast } from '../../form-builder/lib/toast.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';
import {
  rfpKeys,
  useEvaluationComparison,
  useExtendRfpDeadline,
  useProposalEvaluationAction,
  useRfpFormDetail,
  useStartEvaluation,
  useInviteVendors,
} from '../api/queries.js';
import { PROPOSAL_EVALUATION_ACTION } from '../api/proposal-evaluation-api.js';
import { rfpFormApi } from '../api/rfp-form-api.js';
import type {
  RfpDetailActions,
  RfpDetailProposal,
} from '../api/rfp-form-api.js';
import { RfpApiWorkflowPreview } from '../components/rfp-api-workflow-preview.js';
import { RfpAwardProposalModal } from '../components/rfp-award-proposal-modal.js';
import { RfpAwardComparisonModal } from '../components/rfp-award-comparison-modal.js';
import { RfpCancelModal } from '../components/rfp-cancel-modal.js';
import { RfpEscalateFinalAwardModal } from '../components/rfp-escalate-final-award-modal.js';
import { RfpInviteVendorsModal } from '../components/rfp-invite-vendors-modal.js';
import { RfpDetailHeader } from '../components/rfp-detail-header.js';
import { RfpEvaluateProposalDrawer } from '../components/rfp-evaluate-proposal-drawer.js';
import { RfpEvaluationComparisonTable } from '../components/rfp-evaluation-comparison-table.js';
import { ContractQuestionnaireCards } from '../../contract-management/components/contract-questionnaire-cards.js';
import { RfpDetailsCard } from '../components/rfp-overview-card.js';
import { RfpEvaluationCriteriaTable } from '../components/rfp-evaluation-criteria-table.js';
import { RfpInvitationsTable } from '../components/rfp-invitations-table.js';
import { RfpOverviewTab } from '../components/rfp-overview-tab.js';
import {
  RfpProposalsTable,
  type ProposalDrawerMode,
} from '../components/rfp-proposals-table.js';
import { RfpLinkedContractCard } from '../components/rfp-linked-contract-card.js';
import { RfpDetailAttachmentsTab } from '../components/rfp-detail-attachments-tab.js';
import { RfpDetailClarificationsTab } from '../components/rfp-detail-clarifications-tab.js';
import { FeatureScrollPageSimple } from '../components/procurement-ui.js';
import { leftoverPayloadRows } from '../lib/rfp-overview-fields.js';
import { buildPayloadFromRfpDetail } from '../lib/rfp-detail-payload.js';
import { formatFieldValue } from '../lib/format-field-value.js';
import { isRfpEditableStatus } from '../lib/invitation-status-date.js';
import {
  canShowRfpApprovalActions,
  canShowRfpEditAction,
  isRfpAwardedViewOnlyTab,
  type RfpListTab,
} from '../lib/rfp-list-tabs.js';

type BulkEvalModal = 'complete' | 'skip' | null;
type CancelModalType = 'requestor' | 'finalApprover' | null;
type RfpDetailContentTab = 'details' | 'attachments' | 'clarifications';

function addUtcDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function minExtendDate(oldDeadline: string | null | undefined): string {
  const today = new Date().toISOString().slice(0, 10);
  const floor =
    oldDeadline && oldDeadline.slice(0, 10) > today
      ? oldDeadline.slice(0, 10)
      : today;
  return addUtcDays(floor, 1);
}

/** Map RFP detail actions onto ApprovalActionModal flags. */
function toModalActions(actions: RfpDetailActions): FormSubmissionActions {
  return {
    isApprover: actions.isApprover,
    isRejection: actions.isRejection,
    isReferBack: actions.isReferBack,
    isEsignRequired: false,
    isWitnessRequired: false,
    isApproveComments: actions.isApproveComments === true,
    isApproveQuestionnaire: actions.isApproveQuestionnaire === true,
    approveQuestionnaireId: actions.approveQuestionnaireId ?? null,
    isRejectComments: actions.isRejectComments === true,
    isRejectQuestionnaire: actions.isRejectQuestionnaire === true,
    rejectQuestionnaireId: actions.rejectQuestionnaireId ?? null,
    isReferBackComments: actions.isReferBackComments === true,
    isEdit: actions.isEdit,
  };
}

export function RfpPayloadDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session } = useRouteContext({ from: '/protected' });
  const { rfpId } = useParams({ strict: false }) as { rfpId: string };
  const { tabType: urlTab, page, pageSize } = useSearch({
    from: '/protected/rfp-management/$rfpId',
  });
  const tabType: RfpListTab = urlTab ?? 'myRequest';
  const listBackSearch = {
    tabType,
    ...(page != null ? { page } : {}),
    ...(pageSize != null ? { pageSize } : {}),
  };
  const detailQuery = useRfpFormDetail(rfpId, tabType);
  const rfp = detailQuery.data;
  const extendDeadline = useExtendRfpDeadline(rfpId);
  const templateQuery = useFormTemplate(rfp?.formTemplateId ?? '');
  const schema = templateQuery.data?.schema;
  const evalAction = useProposalEvaluationAction(rfpId);
  const startEvaluation = useStartEvaluation(rfpId);
  const inviteVendors = useInviteVendors(rfpId);
  const [awardComparisonOpen, setAwardComparisonOpen] = useState(false);
  const [contentTab, setContentTab] =
    useState<RfpDetailContentTab>('details');
  const comparisonEnabled =
    awardComparisonOpen ||
    (tabType === 'myApprovals' &&
      rfp?.actions.isFinalApprover === true &&
      rfp?.actions.canAwardProposal === true);
  const comparisonQuery = useEvaluationComparison(
    rfpId,
    tabType,
    comparisonEnabled,
  );

  const [action, setAction] = useState<ApprovalAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [evaluateProposalId, setEvaluateProposalId] = useState<string | null>(
    null,
  );
  const [evaluateMode, setEvaluateMode] =
    useState<ProposalDrawerMode>('evaluate');
  const [bulkModal, setBulkModal] = useState<BulkEvalModal>(null);
  const [awardProposal, setAwardProposal] = useState<RfpDetailProposal | null>(
    null,
  );
  const [cancelModal, setCancelModal] = useState<CancelModalType>(null);
  const [startEvaluationOpen, setStartEvaluationOpen] = useState(false);
  const [inviteVendorsOpen, setInviteVendorsOpen] = useState(false);
  const [escalateOpen, setEscalateOpen] = useState(false);
  const [extendOpen, setExtendOpen] = useState(false);
  const [newDeadline, setNewDeadline] = useState('');
  const [extendError, setExtendError] = useState<string | null>(null);

  function startContractFromRfp(): void {
    void navigate({
      to: '/contracts/new/rfp/$rfpId',
      params: { rfpId },
    });
  }

  function openProposalDrawer(
    proposalId: string,
    mode: ProposalDrawerMode,
  ): void {
    setEvaluateMode(mode);
    setEvaluateProposalId(proposalId);
  }

  const payload = useMemo(
    () => (rfp ? buildPayloadFromRfpDetail(rfp) : {}),
    [rfp],
  );

  const extraRows = useMemo(
    () => leftoverPayloadRows(payload, schema),
    [payload, schema],
  );

  if (detailQuery.isLoading) {
    return (
      <FeatureScrollPageSimple>
        <Card>
          <div className="space-y-3 p-4">
            <div className="h-8 w-2/3 max-w-md animate-pulse rounded-lg bg-brand-hover" />
            <div className="h-32 animate-pulse rounded-xl bg-brand-hover" />
            <div className="h-48 animate-pulse rounded-xl bg-brand-hover" />
          </div>
        </Card>
      </FeatureScrollPageSimple>
    );
  }

  if (!rfp) {
    return (
      <FeatureScrollPageSimple>
        <Card>
          <p className="p-4 text-sm text-brand-muted">
            {t('rfp:errors.notFound')}
          </p>
          <div className="px-4 pb-4">
            <Link
              to="/rfp-management"
              search={{ tabType }}
              className="text-sm text-primary underline"
            >
              {t('rfp:title')}
            </Link>
          </div>
        </Card>
      </FeatureScrollPageSimple>
    );
  }

  const title =
    rfp.summary.rfpName ??
    rfp.name ??
    (formatFieldValue(payload.rfp_name) ||
      t('rfp:list.untitled', { defaultValue: 'Untitled RFP' }));

  const showEdit =
    canShowRfpEditAction(tabType) &&
    (rfp.actions.isEdit === true || isRfpEditableStatus(rfp.status));

  const showApprovalActions =
    canShowRfpApprovalActions(tabType) && rfp.actions.isApprover === true;
  const showCompleteStep = rfp.actions.isCompleteStep === true;

  const showMyApprovalsActions = canShowRfpApprovalActions(tabType);
  const isUnderEvaluation = rfp.status === RFP_STATUS.UNDER_EVALUATION;
  const isNoProposalsReceived =
    rfp.status === RFP_STATUS.NO_PROPOSALS_RECEIVED;
  const isFinalApprover = rfp.actions.isFinalApprover === true;
  const isAwarded =
    rfp.status === RFP_STATUS.AWARDED || rfp.status === 'AWARDED';
  const isAwardedViewOnly =
    isAwarded && isRfpAwardedViewOnlyTab(tabType);
  const canAwardProposal = rfp.actions.canAwardProposal === true;
  /** Evaluators: proposals table. Final awarder: comparison table instead. */
  const showProposalsTable =
    isAwardedViewOnly || (isUnderEvaluation && !canAwardProposal);
  /** Pre-evaluation vendor list (published / open / etc.). */
  const showInvitationsPrimary =
    !showProposalsTable && !isUnderEvaluation && !isAwardedViewOnly;
  const showCreateContract =
    isAwarded &&
    tabType === 'myRequest' &&
    !rfp.actions.hasContractSubmission;
  const showLinkedContract =
    isAwarded && rfp.contractSubmission != null;
  const showCompleteEvaluation =
    showMyApprovalsActions &&
    isUnderEvaluation &&
    rfp.actions.canCompleteEvaluation === true;
  const showSkip =
    showMyApprovalsActions &&
    isUnderEvaluation &&
    rfp.actions.canSkipEvaluation === true;
  const showEscalateFinalAward = rfp.actions.canEscalate === true;

  const showAwardButton =
    tabType === 'myApprovals' &&
    isFinalApprover &&
    canAwardProposal;

  const showEvaluatorColumns =
    isUnderEvaluation && !canAwardProposal;
  const showEvaluationBanner = isUnderEvaluation && tabType === 'myApprovals';
  const isEvaluationCriteriaEnabled =
    rfp.summary.isEvaluationCriteriaEnabled === true;
  const showCancelRequestor =
    tabType === 'myRequest' && rfp.actions.canCancelRfp === true;
  const showCancelFinalApprover =
    tabType === 'myApprovals' &&
    rfp.actions.canCancelRfp === true &&
    isFinalApprover &&
    canAwardProposal;
  const showExtendSubmission =
    tabType === 'myRequest' && rfp.actions.canExtendDeadline === true;
  const showStartEvaluation =
    tabType === 'myRequest' &&
    rfp.canStartEvaluationWorkflow === true &&
    (rfp.status === RFP_STATUS.OPEN || rfp.status === 'open');

  const isBeforeSubmissionStartDate =
    rfp.timeline.submissionStartDate &&
    new Date(rfp.timeline.submissionStartDate) > new Date();
  const showInviteVendors =
    tabType === 'myRequest' &&
    rfp.canInviteVendor === true &&
    (rfp.status === RFP_STATUS.PUBLISHED || rfp.status === 'published');

  async function handleStartEvaluationProceed(): Promise<void> {
    setStartEvaluationOpen(false);
    try {
      const result = await startEvaluation.mutateAsync();
      toastSuccess(
        result.message ||
        t('rfp:actions.startEvaluationSuccess', {
          defaultValue: 'Evaluation started successfully',
        }),
      );
      await refreshAfterAction();
    } catch (err) {
      toastError(
        err instanceof Error
          ? err.message
          : t('rfp:errors.startEvaluationFailed', {
            defaultValue: 'Failed to start evaluation',
          }),
      );
    }
  }

  async function handleInviteVendorsDone(
    type: string,
    extendedDeadline: string | null,
  ): Promise<void> {
    setInviteVendorsOpen(false);
    try {
      const body: { type: string; submissionDeadline?: string } = { type };
      if (extendedDeadline) {
        body.submissionDeadline = extendedDeadline;
      }
      const result = await inviteVendors.mutateAsync(body);
      toastSuccess(
        result.message ||
        t('rfp:actions.inviteVendorsSuccess', {
          defaultValue: 'Vendors invited successfully',
        }),
      );
      await refreshAfterAction();
    } catch (err) {
      toastError(
        err instanceof Error
          ? err.message
          : t('rfp:errors.inviteVendorsFailed', {
            defaultValue: 'Failed to invite vendors',
          }),
      );
    }
  }

  function openExtendDialog(): void {
    if (!rfp) return;
    setNewDeadline(minExtendDate(rfp.timeline.submissionDeadline));
    setExtendError(null);
    setExtendOpen(true);
  }

  function saveExtend(): void {
    if (!rfp) return;
    const min = minExtendDate(rfp.timeline.submissionDeadline);
    if (!newDeadline || newDeadline < min) {
      setExtendError(t('rfp:actions.extendDeadlineHint'));
      return;
    }
    setExtendError(null);
    extendDeadline.mutate(newDeadline, {
      onSuccess: () => {
        setExtendOpen(false);
        setNewDeadline('');
        void refreshAfterAction();
        toastSuccess(t('rfp:actions.extendDeadlineConfirm'));
      },
      onError: () => {
        setExtendError(t('rfp:errors.extendFailed'));
      },
    });
  }

  const modalActions = toModalActions(rfp.actions);

  function navigateAfterAction(): void {
    void navigate({
      to: '/rfp-management',
      search: listBackSearch,
    });
  }

  async function refreshAfterAction(): Promise<void> {
    await queryClient.invalidateQueries({
      queryKey: rfpKeys.all,
      refetchType: 'all',
    });
  }

  async function handleApprovalClick(next: ApprovalAction): Promise<void> {
    if (actionBusy) return;
    if (approvalActionNeedsModal(next, modalActions)) {
      setAction(next);
      return;
    }
    setActionBusy(true);
    try {
      const result = await rfpFormApi.performAction({
        action: toFormActionApiType(next),
        formId: rfpId,
        comments: null,
      });
      await refreshAfterAction();
      toastSuccess(
        result.message ||
        t('contracts:actionModal.submit', { defaultValue: 'Done' }),
      );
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

  async function handleCompleteStep(): Promise<void> {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const result = await rfpFormApi.performAction({
        action: 'completeStep',
        formId: rfpId,
        comments: null,
      });
      await refreshAfterAction();
      toastSuccess(
        result.message ||
        t('contracts:actionModal.completeStepSuccess', {
          defaultValue: 'Step completed',
        }),
      );
      navigateAfterAction();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : t('contracts:actionModal.completeStepFailed', {
            defaultValue: 'Complete step failed',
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

  async function submitBulkEval(): Promise<void> {
    if (!bulkModal) return;
    try {
      const result = await evalAction.mutateAsync({
        action:
          bulkModal === 'complete'
            ? PROPOSAL_EVALUATION_ACTION.COMPLETE_ALL
            : PROPOSAL_EVALUATION_ACTION.SKIP,
      });
      toast.success(
        result.message ||
        t('contracts:actionModal.submit', { defaultValue: 'Done' }),
      );
      setBulkModal(null);
      await refreshAfterAction();
      if (result.rfpStatus === RFP_STATUS.AWARDED || bulkModal === 'complete') {
        navigateAfterAction();
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t('contracts:actionModal.submitFailed', {
            defaultValue: 'Action failed',
          }),
      );
    }
  }

  const headerActions = (
    <>
      {showCompleteStep ? (
        <Button
          type="button"
          size="sm"
          variant="success"
          className="w-full cursor-pointer sm:w-auto"
          disabled={actionBusy}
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
            className="w-full cursor-pointer sm:w-auto"
            disabled={actionBusy}
            onClick={() => void handleApprovalClick('approve')}
          >
            {t('contracts:approve')}
          </Button>
          {rfp.actions.isRejection ? (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              className="w-full cursor-pointer sm:w-auto"
              disabled={actionBusy}
              onClick={() => void handleApprovalClick('reject')}
            >
              {t('contracts:reject')}
            </Button>
          ) : null}
          {rfp.actions.isReferBack ? (
            <Button
              type="button"
              size="sm"
              variant="warning"
              className="w-full cursor-pointer sm:w-auto"
              disabled={actionBusy}
              onClick={() => void handleApprovalClick('refer_back')}
            >
              {t('contracts:referBack')}
            </Button>
          ) : null}
        </>
      ) : null}
      {showCompleteEvaluation ? (
        <Button
          type="button"
          size="sm"
          variant="success"
          className="w-full cursor-pointer sm:w-auto"
          disabled={actionBusy || evalAction.isPending}
          onClick={() => setBulkModal('complete')}
        >
          {t('rfp:sim.actions.completeEvaluation')}
        </Button>
      ) : null}
      {showSkip ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-full cursor-pointer sm:w-auto"
          disabled={actionBusy || evalAction.isPending}
          onClick={() => setBulkModal('skip')}
        >
          {t('rfp:sim.actions.skip', { defaultValue: 'Skip' })}
        </Button>
      ) : null}
      {showEscalateFinalAward ? (
        <Button
          type="button"
          size="sm"
          variant="warning"
          className="w-full cursor-pointer sm:w-auto"
          disabled={actionBusy}
          onClick={() => setEscalateOpen(true)}
        >
          {t('rfp:actions.escalateFinalAward', {
            defaultValue: 'Escalate final award',
          })}
        </Button>
      ) : null}
      {showEdit ? (
        <Button
          size="sm"
          variant="outline"
          className="w-full cursor-pointer sm:w-auto"
          onClick={() =>
            void navigate({
              to: '/rfp-management/$rfpId/edit',
              params: { rfpId },
              search: listBackSearch,
            })
          }
        >
          {t('rfp:actions.edit', { defaultValue: 'Edit' })}
        </Button>
      ) : null}
      {showInviteVendors ? (
        <Button
          type="button"
          size="sm"
          variant="warning"
          className="w-full cursor-pointer sm:w-auto"
          onClick={() => setInviteVendorsOpen(true)}
        >
          {t('rfp:actions.inviteVendors', {
            defaultValue: 'Invite Vendors',
          })}
        </Button>
      ) : null}
      {showStartEvaluation ? (
        <Button
          type="button"
          size="sm"
          variant="success"
          className="w-full cursor-pointer sm:w-auto"
          title={t('rfp:actions.startEvaluationHint', {
            defaultValue: 'You can start evaluation at any time',
          })}
          onClick={() => setStartEvaluationOpen(true)}
        >
          {t('rfp:actions.startEvaluation', {
            defaultValue: 'Start Evaluation',
          })}
        </Button>
      ) : null}
      {showExtendSubmission ? (
        <Button
          type="button"
          size="sm"
          variant="warning"
          className="w-full cursor-pointer sm:w-auto"
          onClick={openExtendDialog}
        >
          {t('rfp:actions.extendSubmissionDate', {
            defaultValue: 'Extend Submission Date',
          })}
        </Button>
      ) : null}
      {showCreateContract ? (
        <Button
          type="button"
          size="sm"
          className="w-full cursor-pointer sm:w-auto"
          onClick={startContractFromRfp}
        >
          {t('rfp:actions.createContract', {
            defaultValue: 'Create Contract',
          })}
        </Button>
      ) : null}
      {showCancelRequestor ? (
        <Button
          type="button"
          size="sm"
          variant="destructive"
          className="w-full cursor-pointer sm:w-auto"
          onClick={() => setCancelModal('requestor')}
        >
          {t('rfp:actions.cancelRfp', { defaultValue: 'Cancel' })}
        </Button>
      ) : null}
      {showCancelFinalApprover ? (
        <Button
          type="button"
          size="sm"
          variant="destructive"
          className="w-full cursor-pointer sm:w-auto"
          onClick={() => setCancelModal('finalApprover')}
        >
          {t('rfp:actions.cancelRfp', { defaultValue: 'Cancel' })}
        </Button>
      ) : null}
      {showAwardButton ? (
        <Button
          type="button"
          size="sm"
          variant="success"
          className="w-full cursor-pointer sm:w-auto"
          onClick={() => setAwardComparisonOpen(true)}
        >
          {t('rfp:actions.award', { defaultValue: 'Award' })}
        </Button>
      ) : null}
    </>
  );

  return (
    <FeatureScrollPageSimple>
      <div className="space-y-2">
        <RfpDetailHeader
          title={
            title === '—'
              ? t('rfp:list.untitled', { defaultValue: 'Untitled RFP' })
              : title
          }
          subtitle={rfp.rfpNumber ?? undefined}
          status={rfp.status}
          backTo="/rfp-management"
          backSearch={listBackSearch}
          actions={headerActions}
        />

        {showEvaluationBanner ? (
          <div
            className={
              isFinalApprover
                ? 'rounded-lg border border-brand-border border-l-4 border-amber-400 bg-amber-100 px-3 py-2 text-sm leading-snug text-amber-950 shadow-sm'
                : 'rounded-lg border border-brand-border border-l-4 border-sky-400 bg-sky-100 px-3 py-2 text-sm leading-snug text-sky-950 shadow-sm'
            }
            role="status"
          >
            {isFinalApprover && canAwardProposal
              ? t(
                  isEvaluationCriteriaEnabled
                    ? 'rfp:detail.banner.selectVendor'
                    : 'rfp:detail.banner.selectVendorWithoutScores',
                  {
                    defaultValue: isEvaluationCriteriaEnabled
                      ? 'Review the vendor comparison, evaluator scores, and recommendations, then select one proposal to award.'
                      : 'Review the vendor comparison and recommendations, then select one proposal to award.',
                  },
                )
              : t(
                  isEvaluationCriteriaEnabled
                    ? 'rfp:detail.banner.evaluateProposals'
                    : 'rfp:detail.banner.evaluateProposalsWithoutScores',
                  {
                    defaultValue: isEvaluationCriteriaEnabled
                      ? 'Click Evaluate to review each proposal, provide a score and recommendation, or choose Do Not Recommend. All proposals must be evaluated before completing the evaluation. Skip can be used at any time.'
                      : 'Click Evaluate to review each proposal and provide a recommendation, or choose Do Not Recommend. All proposals must be evaluated before completing the evaluation. Skip can be used at any time.',
                  },
                )}
          </div>
        ) : null}

        {isNoProposalsReceived ? (
          <div
            className="rounded-lg border border-brand-border border-l-4 border-amber-400 bg-amber-100 px-3 py-2 text-sm leading-snug text-amber-950 shadow-sm"
            role="status"
          >
            {t('rfp:detail.banner.noProposalsReceived', {
              defaultValue:
                'No proposals were received by the deadline. Extend the submission date to reopen this RFP and resend invitations to all vendors.',
            })}
          </div>
        ) : null}

        <RfpApiWorkflowPreview
          rfpId={rfpId}
          steps={rfp.workflow.steps}
          activity={rfp.activity}
          createdAt={rfp.createdAt}
          appendAwardedPending={isUnderEvaluation || isAwarded}
          awardedCompleted={isAwarded}
        />

        {showProposalsTable ? (
          showLinkedContract ? (
            <Card className="overflow-hidden border-brand-border shadow-md">
              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:divide-x lg:divide-brand-border">
                <RfpProposalsTable
                  rfpId={rfpId}
                  proposals={rfp.proposals}
                  invitations={rfp.invitations}
                  summary={rfp.vendorSummary}
                  currency={rfp.summary.currency}
                  showMyApprovalsActions={showMyApprovalsActions}
                  showEvaluatorColumns={showEvaluatorColumns}
                  showAiScore={isEvaluationCriteriaEnabled}
                  viewOnly={isAwardedViewOnly}
                  compact
                  embedded
                  onOpenProposal={openProposalDrawer}
                  onSelectProposal={setAwardProposal}
                />
                <RfpLinkedContractCard
                  embedded
                  contract={rfp.contractSubmission!}
                />
              </div>
            </Card>
          ) : (
            <RfpProposalsTable
              rfpId={rfpId}
              proposals={rfp.proposals}
              invitations={rfp.invitations}
              summary={rfp.vendorSummary}
              currency={rfp.summary.currency}
              showMyApprovalsActions={showMyApprovalsActions}
              showEvaluatorColumns={showEvaluatorColumns}
              showAiScore={isEvaluationCriteriaEnabled}
              viewOnly={isAwardedViewOnly}
              compact={isAwardedViewOnly}
              onOpenProposal={openProposalDrawer}
              onSelectProposal={setAwardProposal}
            />
          )
        ) : showInvitationsPrimary && contentTab === 'details' ? (
          <RfpInvitationsTable
            rfpId={rfpId}
            rfpStatus={rfp.status}
            invitations={rfp.invitations}
            proposals={rfp.proposals}
            summary={rfp.vendorSummary}
            currency={rfp.summary.currency}
            canRespondClarification={
              rfp.actions.canRespondClarification === true
            }
          />
        ) : null}

        {showAwardButton ? (
          <RfpEvaluationComparisonTable
            proposals={comparisonQuery.data?.proposals}
            isLoading={comparisonQuery.isLoading}
            isEvaluationCriteriaEnabled={isEvaluationCriteriaEnabled}
            onOpenProposal={openProposalDrawer}
          />
        ) : null}

        <SegmentTabs
          aria-label={t('rfp:detail.contentTabs', {
            defaultValue: 'RFP content',
          })}
          value={contentTab}
          onChange={setContentTab}
          items={[
            {
              id: 'details',
              label: t('rfp:detail.tabs.details', {
                defaultValue: 'Details',
              }),
            },
            {
              id: 'attachments',
              label: t('rfp:detail.tabs.attachments', {
                defaultValue: 'Attachments',
              }),
            },
            {
              id: 'clarifications',
              label: t('rfp:detail.tabs.clarifications', {
                defaultValue: 'Clarifications',
              }),
            },
          ]}
        />

        {contentTab === 'details' ? (
          <div className="space-y-2">
            <RfpOverviewTab
              payload={payload}
              schema={schema}
              attachments={rfp.attachments}
              details={rfp.details}
              fallback={false}
              hideCriteriaSection
              hideAttachmentsSection
            />

            <RfpEvaluationCriteriaTable rows={rfp.evaluationCriteria} />

            {extraRows.length ? (
              <RfpDetailsCard
                title={t('rfp:detail.allFields', {
                  defaultValue: 'All other fields',
                })}
                rows={extraRows}
                columns={2}
              />
            ) : null}

            <ContractQuestionnaireCards questionnaires={rfp.questionnaires} />
          </div>
        ) : null}

        {contentTab === 'attachments' ? (
          <RfpDetailAttachmentsTab
            rfpId={rfpId}
            tabType={tabType}
            attachments={rfp.attachments}
            details={rfp.details}
            proposals={rfp.proposals}
            invitations={rfp.invitations}
            enabled
          />
        ) : null}

        {contentTab === 'clarifications' ? (
          <RfpDetailClarificationsTab
            rfpId={rfpId}
            canRespond={rfp.actions.canRespondClarification === true}
            enabled
          />
        ) : null}

        {(showProposalsTable || showAwardButton) &&
        contentTab === 'details' ? (
          <RfpInvitationsTable
            rfpId={rfpId}
            rfpStatus={rfp.status}
            invitations={rfp.invitations}
            proposals={rfp.proposals}
            summary={rfp.vendorSummary}
            currency={rfp.summary.currency}
            canRespondClarification={
              rfp.actions.canRespondClarification === true
            }
          />
        ) : null}

        <RfpEvaluateProposalDrawer
          open={Boolean(evaluateProposalId)}
          proposalId={evaluateProposalId}
          rfpId={rfpId}
          tabType={tabType}
          mode={evaluateMode}
          workflowSteps={rfp.workflow.steps}
          criteria={rfp.evaluationCriteria}
          isEvaluationCriteriaEnabled={isEvaluationCriteriaEnabled}
          isFinalApprover={rfp.actions.isFinalApprover === true}
          canAwardProposal={rfp.actions.canAwardProposal === true}
          canRespondClarification={rfp.actions.canRespondClarification === true}
          readOnly={isAwardedViewOnly}
          currency={rfp.summary.currency}
          onClose={() => setEvaluateProposalId(null)}
          onActionSuccess={() => void refreshAfterAction()}
          onAward={() => {
            const proposal =
              rfp.proposals.find((p) => p.id === evaluateProposalId) ?? null;
            if (!proposal) return;
            setEvaluateProposalId(null);
            setAwardProposal(proposal);
          }}
        />

        <RfpAwardProposalModal
          open={Boolean(awardProposal)}
          rfpId={rfpId}
          proposalId={awardProposal?.id ?? null}
          vendorName={awardProposal?.name ?? '—'}
          vendorEmail={awardProposal?.email}
          vendorLogoUrl={awardProposal?.logoUrl}
          proposalNumber={
            awardProposal?.proposalNumber ??
            awardProposal?.id?.slice(0, 8) ??
            '—'
          }
          onClose={() => setAwardProposal(null)}
          onSuccess={() => {
            void refreshAfterAction();
            navigateAfterAction();
          }}
        />

        <ConfirmDialog
          open={startEvaluationOpen}
          onOpenChange={setStartEvaluationOpen}
          title={t('rfp:actions.startEvaluation', {
            defaultValue: 'Start Evaluation',
          })}
          description={
            isBeforeSubmissionStartDate
              ? t('rfp:actions.startEvaluationBodyBeforeDate', {
                defaultValue:
                  'Are you sure you want to start the evaluation workflow before the deadline? Otherwise, the evaluation workflow will start automatically when the submission period ends.',
              })
              : t('rfp:actions.startEvaluationBodyReachedDate', {
                defaultValue:
                  'The submission deadline has passed. Please start the evaluation workflow manually to allow evaluators to begin the evaluation. Are you sure you want to proceed?',
              })
          }
          confirmLabel={t('rfp:actions.startEvaluationProceed', {
            defaultValue: 'Proceed',
          })}
          cancelLabel={t('rfp:sim.actions.cancel', { defaultValue: 'Cancel' })}
          variant="success"
          onConfirm={() => void handleStartEvaluationProceed()}
        >
          {rfp.isEvaluationWorkflowWarning === true &&
            rfp.evaluationWorkflowWarningMessage != null ? (
            <div
              className="rounded-lg border border-brand-border border-l-4 border-amber-400 bg-amber-100 px-3 py-2 text-sm leading-snug text-amber-950 shadow-sm dark:bg-amber-950 dark:text-amber-100"
              role="alert"
            >
              {rfp.evaluationWorkflowWarningMessage}
            </div>
          ) : null}
        </ConfirmDialog>

        <ConfirmDialog
          open={bulkModal === 'complete'}
          onOpenChange={(isOpen) => {
            if (!isOpen) setBulkModal(null);
          }}
          title={t('rfp:sim.workflow.completeTitle', {
            defaultValue: 'Complete Evaluation',
          })}
          description={t('rfp:sim.workflow.completeBody', {
            defaultValue:
              'Mark this evaluation level complete for all proposals?',
          })}
          confirmLabel={t('rfp:sim.actions.complete', {
            defaultValue: 'Complete',
          })}
          cancelLabel={t('rfp:sim.actions.cancel')}
          variant="success"
          confirmDisabled={evalAction.isPending}
          onConfirm={() => void submitBulkEval()}
        >
          {rfp.isWarning === true && rfp.warningMessage ? (
            <div
              className="rounded-lg border border-brand-border border-l-4 border-amber-400 bg-amber-100 px-3 py-2 text-sm leading-snug text-amber-950"
              role="status"
            >
              {rfp.warningMessage}
            </div>
          ) : null}
        </ConfirmDialog>

        <ConfirmDialog
          open={bulkModal === 'skip'}
          onOpenChange={(isOpen) => {
            if (!isOpen) setBulkModal(null);
          }}
          title={t('rfp:sim.actions.skip', { defaultValue: 'Skip' })}
          description={t('rfp:sim.workflow.skipBody', {
            defaultValue: 'Skip this evaluation level for all proposals?',
          })}
          confirmLabel={t('rfp:sim.actions.complete', {
            defaultValue: 'Complete',
          })}
          cancelLabel={t('rfp:sim.actions.cancel')}
          variant="success"
          confirmDisabled={evalAction.isPending}
          onConfirm={() => void submitBulkEval()}
        />

        <ApprovalActionModal
          action={action}
          actions={modalActions}
          submissionId={rfpId}
          workflowPreview={null}
          sessionUser={{
            name: session.user.name ?? '',
            email: session.user.email,
          }}
          contractTitle={title === '—' ? null : title}
          perform={(body) => rfpFormApi.performAction(body)}
          onClose={() => setAction(null)}
          onSuccess={navigateAfterAction}
        />

        {cancelModal ? (
          <RfpCancelModal
            open
            rfpId={rfpId}
            cancelType={cancelModal}
            onClose={() => setCancelModal(null)}
            onSuccess={navigateAfterAction}
          />
        ) : null}

        <RfpEscalateFinalAwardModal
          open={escalateOpen}
          rfpId={rfpId}
          onClose={() => setEscalateOpen(false)}
          onSuccess={() => void refreshAfterAction()}
        />

        <RfpInviteVendorsModal
          open={inviteVendorsOpen}
          onClose={() => setInviteVendorsOpen(false)}
          onDone={(type, deadline) => void handleInviteVendorsDone(type, deadline)}
          minDeadline={
            rfp.timeline.submissionStartDate?.slice(0, 10) ??
            minExtendDate(rfp.timeline.submissionDeadline)
          }
          initialDeadline={
            rfp.timeline.submissionDeadline?.slice(0, 10) ??
            rfp.timeline.submissionStartDate?.slice(0, 10) ??
            minExtendDate(rfp.timeline.submissionDeadline)
          }
          isInviteVendorWarning={rfp.isInviteVendorWarning}
          inviteVendorWarningMessage={rfp.inviteVendorWarningMessage}
          isBeforeSubmissionStart={Boolean(isBeforeSubmissionStartDate)}
        />

        <AlertDialog open={extendOpen} onOpenChange={setExtendOpen}>
          <AlertDialogContent className="max-w-md">
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t('rfp:actions.extendSubmissionDate', {
                  defaultValue: 'Extend Submission Date',
                })}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t('rfp:actions.extendDeadlineHint')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <Input
              type="date"
              className="w-full"
              min={minExtendDate(rfp.timeline.submissionDeadline)}
              value={newDeadline}
              onChange={(e) => {
                setNewDeadline(e.target.value);
                setExtendError(null);
              }}
            />
            {extendError ? (
              <p className="text-sm text-destructive">{extendError}</p>
            ) : null}
            <AlertDialogFooter className="flex-col gap-2 sm:flex-row">
              <Button
                size="sm"
                variant="secondary"
                className="w-full sm:w-auto"
                onClick={() => setExtendOpen(false)}
                disabled={extendDeadline.isPending}
              >
                {t('rfp:sim.actions.cancel')}
              </Button>
              <Button
                size="sm"
                variant="success"
                className="w-full sm:w-auto"
                onClick={saveExtend}
                disabled={extendDeadline.isPending}
              >
                {t('rfp:actions.extendDeadlineConfirm', {
                  defaultValue: 'Submit',
                })}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <RfpAwardComparisonModal
        open={awardComparisonOpen}
        onClose={() => setAwardComparisonOpen(false)}
        data={comparisonQuery.data}
        isLoading={comparisonQuery.isLoading}
        onSelectProposal={(proposalId) => {
          const proposal =
            rfp.proposals.find((p) => p.id === proposalId) ?? null;
          if (proposal) setAwardProposal(proposal);
        }}
      />
    </FeatureScrollPageSimple>
  );
}
