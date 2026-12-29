import { useState, type ReactNode } from 'react';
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
import { SparklesIcon } from '@heroicons/react/24/outline';
import {
  ApprovalActionModal,
  approvalActionNeedsModal,
  type ApprovalAction,
} from '../../contract-management/components/approval-action-modal.js';
import { toFormActionApiType } from '../../contract-management/api/form-actions-api.js';
import type { FormSubmissionActions } from '../../contract-management/types.js';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { EmptyState } from '../../../components/empty-state.js';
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
import { RFP_DESIGN_LIST, rfpDesignDetail } from '../lib/rfp-design-mock.js';
import type {
  GetRfpFormDetailResult,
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
import { RfpInvitationsTable } from '../components/rfp-invitations-table.js';
import {
  RfpProposalsTable,
  type ProposalDrawerMode,
} from '../components/rfp-proposals-table.js';
import { RfpLinkedContractCard } from '../components/rfp-linked-contract-card.js';
import { RfpDetailAttachmentsTab } from '../components/rfp-detail-attachments-tab.js';
import { RfpDetailClarificationsTab } from '../components/rfp-detail-clarifications-tab.js';
import { FeatureScrollPageSimple } from '../components/procurement-ui.js';
import { formatAppDate } from '../../../lib/datetime/format-app-date.js';
import { isRfpEditableStatus } from '../lib/invitation-status-date.js';
import { daysUntil, money } from '../components/design-preview/rfp-design-shared.js';
import {
  canShowRfpApprovalActions,
  canShowRfpEditAction,
  isRfpAwardedViewOnlyTab,
  type RfpListTab,
} from '../lib/rfp-list-tabs.js';
import {
  DetailItem,
  KpiStrip,
  ProcurementSegment,
} from '../components/procurement-ui.js';

function Block({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wide text-brand-ink/55">
        {label}
      </dt>
      <dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
        {value || '—'}
      </dd>
    </div>
  );
}

type BulkEvalModal = 'complete' | 'skip' | null;
type CancelModalType = 'requestor' | 'finalApprover' | null;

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
  const [mockData, setMockData] = useState(true);
  /** Design check only — swap the live detail for seeded mock rows. */
  const detailQuery = useRfpFormDetail(rfpId, tabType, !mockData);
  const rfp: GetRfpFormDetailResult | undefined = mockData
    ? rfpDesignDetail(rfpId ?? RFP_DESIGN_LIST.items[0]!.id)
    : detailQuery.data;
  const listBackSearch = {
    tabType,
    ...(page != null ? { page } : {}),
    ...(pageSize != null ? { pageSize } : {}),
  };
  const extendDeadline = useExtendRfpDeadline(rfpId);
  const evalAction = useProposalEvaluationAction(rfpId);
  const startEvaluation = useStartEvaluation(rfpId);
  const inviteVendors = useInviteVendors(rfpId);
  const [awardComparisonOpen, setAwardComparisonOpen] = useState(false);
  const [sectionTab, setSectionTab] =
    useState<
      | 'overview'
      | 'invitations'
      | 'vendors'
      | 'attachments'
      | 'clarifications'
      | 'activity'
    >('overview');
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
    t('rfp:list.untitled', { defaultValue: 'Untitled RFP' });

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
      <Button
        type="button"
        size="sm"
        variant={mockData ? 'outline' : 'ghost'}
        className="w-full cursor-pointer sm:w-auto text-brand-muted"
        onClick={() => setMockData((enabled) => !enabled)}
      >
        <SparklesIcon className="h-4 w-4" aria-hidden />{' '}
        {mockData
          ? t('rfp:list.mockDataOff', {
              defaultValue: 'Showing mock data — switch to live records',
            })
          : t('rfp:list.mockDataOn', {
              defaultValue: 'Use mock data to check layout',
            })}
      </Button>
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

        <SegmentTabs
          aria-label={t('rfp:detail.sections', { defaultValue: 'RFP sections' })}
          value={sectionTab}
          onChange={setSectionTab}
          items={[
            { id: 'overview', label: t('rfp:detail.sections.overview', { defaultValue: 'Overview' }) },
            {
              id: 'invitations',
              label: t('rfp:detail.sections.invitations', {
                defaultValue: 'Vendor Invitations',
              }),
            },
            { id: 'vendors', label: t('rfp:detail.sections.vendors', { defaultValue: 'Vendors' }) },
            { id: 'attachments', label: t('rfp:detail.sections.attachments', { defaultValue: 'Attachments' }) },
            { id: 'clarifications', label: t('rfp:detail.sections.clarifications', { defaultValue: 'Clarifications' }) },
            { id: 'activity', label: t('rfp:detail.sections.activity', { defaultValue: 'Activity' }) },
          ]}
        />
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

        {sectionTab === 'overview' && (
          <div className="space-y-3">
            <ProcurementSegment
              title={t('rfp:detail.sections.kpis', { defaultValue: 'At a glance' })}
              description={t('rfp:detail.sections.kpisHint', {
                defaultValue: 'Key figures and deadline for this RFP.',
              })}
              accent="sky"
            >
              <KpiStrip
                items={[
                  {
                    label: t('rfp:detail.sections.budget', {
                      defaultValue: 'Maximum budget',
                    }),
                    value: money(
                      rfp.summary.maximumBudget,
                      rfp.summary.currency,
                    ),
                    hint: `${t('rfp:detail.sections.currency', {
                      defaultValue: 'Currency',
                    })}: ${rfp.summary.currency}`,
                  },
                  {
                    label: t('rfp:detail.sections.deadline', {
                      defaultValue: 'Submission deadline',
                    }),
                    value: formatAppDate(rfp.timeline.submissionDeadline),
                    hint: daysUntil(rfp.timeline.submissionDeadline) != null
                      ? daysUntil(rfp.timeline.submissionDeadline)! < 0
                        ? t('rfp:designPreview.overdue', {
                            count: Math.abs(
                              daysUntil(rfp.timeline.submissionDeadline)!,
                            ),
                          })
                        : t('rfp:designPreview.daysLeft', {
                            count: daysUntil(rfp.timeline.submissionDeadline)!,
                          })
                      : undefined,
                    accent: 'amber',
                  },
                  {
                    label: t('rfp:detail.sections.status', {
                      defaultValue: 'Status',
                    }),
                    value: rfp.status,
                    hint: t('rfp:detail.sections.requester', {
                      defaultValue: `Requestor: ${rfp.summary.requesterName}`,
                    }),
                  },
                  {
                    label: t('rfp:detail.sections.vendorsInvited', {
                      defaultValue: 'Vendors invited',
                    }),
                    value: rfp.vendorSummary.totalInvited,
                    hint: `${rfp.vendorSummary.proposalsSubmitted} submitted`,
                  },
                ]}
              />
            </ProcurementSegment>

            <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
              <div className="space-y-3">
                <ProcurementSegment
                  title={t('rfp:detail.sections.requirements', {
                    defaultValue: 'Requirements',
                  })}
                  description={t('rfp:detail.sections.requirementsHint', {
                    defaultValue: 'Scope, business requirements, and outcomes.',
                  })}
                >
                  <div className="grid gap-4 md:grid-cols-2">
                    <Block
                      label={t('rfp:fields.scopeOfWork', {
                        defaultValue: 'Scope of work',
                      })}
                      value={rfp.requirements.scopeOfWork}
                    />
                    <Block
                      label={t('rfp:fields.businessRequirements', {
                        defaultValue: 'Business requirements',
                      })}
                      value={rfp.requirements.businessRequirements}
                    />
                    <Block
                      label={t('rfp:fields.expectedDeliverables', {
                        defaultValue: 'Expected deliverables',
                      })}
                      value={rfp.requirements.expectedDeliverables}
                    />
                    <Block
                      label={t('rfp:fields.requiredServices', {
                        defaultValue: 'Required services',
                      })}
                      value={rfp.requirements.requiredServices}
                    />
                    <Block
                      label={t('rfp:fields.expectedOutcomes', {
                        defaultValue: 'Expected outcomes',
                      })}
                      value={rfp.requirements.expectedOutcomes}
                    />
                    <Block
                      label={t('rfp:designPreview.description', {
                        defaultValue: 'Description',
                      })}
                      value={rfp.summary.description}
                    />
                  </div>
                </ProcurementSegment>

                <ProcurementSegment
                  title={t('rfp:detail.sections.timeline', {
                    defaultValue: 'Timeline',
                  })}
                >
                  <dl className="mt-3 space-y-3 text-sm">
                    <DetailItem
                      label={t('rfp:fields.submissionStartDate', {
                        defaultValue: 'Submission start',
                      })}
                      value={formatAppDate(rfp.timeline.submissionStartDate)}
                    />
                    <DetailItem
                      label={t('rfp:fields.submissionDeadline', {
                        defaultValue: 'Submission deadline',
                      })}
                      value={formatAppDate(rfp.timeline.submissionDeadline)}
                    />
                    <DetailItem
                      label={t('rfp:fields.evaluationStartDate', {
                        defaultValue: 'Evaluation start',
                      })}
                      value={formatAppDate(rfp.timeline.evaluationStartDate)}
                    />
                  </dl>
                </ProcurementSegment>

                <ProcurementSegment
                  title={t('rfp:detail.sections.budget', {
                    defaultValue: 'Budget',
                  })}
                >
                  <dl className="mt-3 space-y-3 text-sm">
                    <DetailItem
                      label={t('rfp:designPreview.budget')}
                      value={money(
                        rfp.summary.maximumBudget,
                        rfp.summary.currency,
                      )}
                    />
                    <DetailItem
                      label={t('rfp:fields.budgetType', {
                        defaultValue: 'Budget type',
                      })}
                      value={rfp.summary.budgetType}
                    />
                    <DetailItem
                      label={t('rfp:fields.currency', {
                        defaultValue: 'Currency',
                      })}
                      value={rfp.summary.currency}
                    />
                    <DetailItem
                      label={t('rfp:fields.taxIncluded', {
                        defaultValue: 'Tax included',
                      })}
                      value={rfp.summary.taxIncluded ? 'Yes' : 'No'}
                    />
                  </dl>
                </ProcurementSegment>

                {rfp.evaluationCriteria.length ? (
                  <ProcurementSegment
                    title={t('rfp:designPreview.criteria')}
                  >
                    <div className="mt-4 grid gap-3">
                      {rfp.evaluationCriteria.map((row) => (
                        <div key={row.id}>
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <span className="font-medium text-brand-ink">
                              {row.criteria}
                            </span>
                            <span className="text-brand-muted">
                              {row.weight}% · {row.score ?? '—'}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-brand-muted">
                            {row.description}
                          </p>
                          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-brand-hover">
                            <span
                              className="block h-full rounded-full bg-brand"
                              style={{ width: `${row.weight ?? 0}%` }}
                            />
                          </span>
                        </div>
                      ))}
                    </div>
                  </ProcurementSegment>
                ) : null}
              </div>

              <aside className="space-y-3 shrink-0 lg:min-w-[320px]">
                <ProcurementSegment
                  title={t('rfp:designPreview.linkedContract', {
                    defaultValue: 'Linked contract',
                  })}
                  hideAccentBar
                >
                  {rfp.contractSubmission ? (
                    <div className="mt-3 space-y-2">
                      <p className="text-sm font-medium text-brand-ink">
                        {rfp.contractSubmission.reference}
                      </p>
                      <p className="text-xs text-brand-muted">
                        {rfp.contractSubmission.vendorName}
                      </p>
                      <p className="text-sm tabular-nums text-brand-ink">
                        {money(
                          rfp.contractSubmission.contractValue,
                          rfp.summary.currency,
                        )}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-brand-muted">
                      {t('rfp:detail.sections.noLinkedContract', {
                        defaultValue: 'No contract linked yet.',
                      })}
                    </p>
                  )}
                </ProcurementSegment>
              </aside>
            </div>
          </div>
        )}

        {sectionTab === 'invitations' &&
          (rfp.invitations.length ? (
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
          ) : (
            <EmptyState
              message={t('rfp:detail.sections.noInvitations', {
                defaultValue: 'No vendors have been invited yet.',
              })}
            />
          ))}

        {sectionTab === 'vendors' && (
          <div className="space-y-3">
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
            ) : (
              <EmptyState
                message={t('rfp:emptyProposals', {
                  defaultValue:
                    'No vendor responses yet. Invited vendors will appear here after they submit.',
                })}
              />
            )}
            {showAwardButton ? (
              <RfpEvaluationComparisonTable
                proposals={comparisonQuery.data?.proposals}
                isLoading={comparisonQuery.isLoading}
                isEvaluationCriteriaEnabled={isEvaluationCriteriaEnabled}
                onOpenProposal={openProposalDrawer}
              />
            ) : null}
          </div>
        )}

        {sectionTab === 'attachments' ? (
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

        {sectionTab === 'clarifications' ? (
          <RfpDetailClarificationsTab
            rfpId={rfpId}
            canRespond={rfp.actions.canRespondClarification === true}
            enabled
          />
        ) : null}

        {sectionTab === 'activity' && (
          <ProcurementSegment
            title={t('rfp:detail.sections.activity', {
              defaultValue: 'Activity',
            })}
          >
            <ol className="mt-3 space-y-4">
              {rfp.activity.map((row) => (
                <li key={row.id} className="flex gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" />
                  <div>
                    <p className="text-sm font-medium text-brand-ink">
                      {row.label}
                    </p>
                    <p className="text-xs text-brand-muted">
                      {row.actorName} · {formatAppDate(row.at)}
                    </p>
                    {row.comments ? (
                      <p className="mt-1 text-sm text-brand-muted/80">
                        {row.comments}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </ProcurementSegment>
        )}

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
