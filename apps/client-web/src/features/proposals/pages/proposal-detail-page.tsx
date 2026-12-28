import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from '@clm/language';
import { PROPOSAL_STATUS } from '@clm/workflow';
import { DocumentTextIcon } from '@heroicons/react/24/outline';
import { PageHeader } from '../../../components/layout/page.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import { Button } from '../../form-builder/ui/button.js';
import { toast } from '../../form-builder/lib/toast.js';
import { useFormTemplate } from '../../form-builder/api/queries.js';
import { isRichTextEmpty } from '../../form-builder/lib/rich-text-empty.js';
import {
  FeatureScrollPage,
  FeatureScrollPageSimple,
  PageLoadingPanel,
} from '../../rfp-management/components/procurement-ui.js';
import { RfpEvaluationCriteriaTable } from '../../rfp-management/components/rfp-evaluation-criteria-table.js';
import { RfpDetailsCard } from '../../rfp-management/components/rfp-overview-card.js';
import { RfpOverviewTab } from '../../rfp-management/components/rfp-overview-tab.js';
import { usePermissions } from '../../../lib/permissions/index.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import {
  useDeclineRfpInvitation,
  useProposalDetail,
  useWithdrawProposal,
  useCombinedClarifications,
} from '../api/queries.js';
import { ProposalAnswersCard } from '../components/proposal-answers-card.js';
import { ProposalApiWorkflowPreview } from '../components/proposal-api-workflow-preview.js';
import { ProposalAttachmentsTab } from '../components/proposal-attachments-tab.js';
import { ProposalClarificationsDrawer } from '../components/proposal-clarifications-drawer.js';
import { ProposalPendingClarificationsBanner } from '../components/proposal-pending-clarifications-banner.js';
import { ProposalReasonDialog } from '../components/proposal-reason-dialog.js';
import { ProposalStatusBadge } from '../components/proposal-status-badge.js';
import {
  evaluationCriteriaFromPayload,
  proposalAnswerRows,
} from '../lib/proposal-answer-rows.js';
import { formatDate, formatDateTime, formatMoney } from '../lib/format.js';
import { ProposalSubmissionReminderBanner } from '../components/proposal-submission-reminder-banner.js';
import {
  proposalCodeLabel,
  proposalDisplayDate,
  proposalRfpLabel,
  proposalVendorName,
  canAskVendorClarification,
  isProposalSubmissionWindowOpen,
} from '../lib/proposal-display.js';

type DetailTab = 'rfp' | 'proposal' | 'attachments';

function isProposalTabVisible(status: string | null | undefined): boolean {
  const s = status?.toLowerCase() ?? '';
  return s !== 'open' && s !== 'declined';
}

export function ProposalDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const listSearch = useSearch({
    from: '/protected/proposals/view/$proposalId',
  });
  const listBackSearch = {
    ...(listSearch.page != null ? { page: listSearch.page } : {}),
    ...(listSearch.pageSize != null ? { pageSize: listSearch.pageSize } : {}),
    ...(listSearch.status ? { status: listSearch.status } : {}),
  };
  const isVendor =
    can(PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST) &&
    !can(PERMISSIONS.VIEW_PROPOSAL_INTERNAL_INSIGHTS);
  const { proposalId } = useParams({ strict: false }) as { proposalId: string };
  const detailQuery = useProposalDetail(proposalId);
  const rfpSubmissionId = detailQuery.data?.rfpSubmissionId ?? '';
  const combinedClarifications = useCombinedClarifications(
    rfpSubmissionId,
    proposalId,
    {
      enabled: Boolean(rfpSubmissionId && proposalId),
      vendorId: detailQuery.data?.vendorId,
    },
  );
  const declineInvitation = useDeclineRfpInvitation();
  const withdrawProposal = useWithdrawProposal();
  const [actionKind, setActionKind] = useState<'decline' | 'withdraw' | null>(
    null,
  );
  const [showClarifications, setShowClarifications] = useState(false);
  const [submissionReminderDismissed, setSubmissionReminderDismissed] =
    useState(false);
  const [tab, setTab] = useState<DetailTab>('rfp');

  useEffect(() => {
    setShowClarifications(false);
    setSubmissionReminderDismissed(false);
  }, [proposalId]);

  const proposal = detailQuery.data;
  const proposalTemplateQuery = useFormTemplate(
    proposal?.proposalTemplateId ?? '',
  );
  const rfpTemplateQuery = useFormTemplate(proposal?.rfpTemplateId ?? '');
  const answers = useMemo(() => {
    if (!proposal || !proposalTemplateQuery.data?.schema) return [];
    return proposalAnswerRows(
      proposal.payload ?? {},
      proposalTemplateQuery.data.schema,
    ).filter((row) => row.type !== 'file' || !proposal.documents?.length);
  }, [proposal, proposalTemplateQuery.data?.schema]);
  const showProposalTab = isProposalTabVisible(proposal?.status);

  useEffect(() => {
    if (!showProposalTab && tab === 'proposal') setTab('rfp');
  }, [showProposalTab, tab]);

  useEffect(() => {
    if (!proposal) return;
    setTab(showProposalTab ? 'proposal' : 'rfp');
  }, [proposal?.id, showProposalTab]);

  // Compute pending clarifications before early returns (required for hooks rule)
  const allClarifications = useMemo(
    () => [
      ...(combinedClarifications.vendorQuestions ?? []),
      ...(combinedClarifications.proposalClarifications ?? []),
    ],
    [
      combinedClarifications.vendorQuestions,
      combinedClarifications.proposalClarifications,
    ],
  );
  const pendingClarifications = useMemo(
    () =>
      allClarifications.filter(
        (c) =>
          c.status === 'PENDING_RESPONSE' ||
          (c.status?.toLowerCase?.() === 'open' && !c.closedAt),
      ),
    [allClarifications],
  );
  const pendingClarificationCount = pendingClarifications.length;
  const isNeedClarification =
    proposal?.status?.toLowerCase() === 'need_clarification';
  const showPendingClarificationsBanner =
    isNeedClarification && isVendor && pendingClarificationCount > 0;

  const tabItems = useMemo(() => {
    const items: { id: DetailTab; label: string }[] = [];
    if (showProposalTab) {
      items.push({
        id: 'proposal',
        label: t('proposals:detail.tabs.proposal', {
          defaultValue: 'Proposal',
        }),
      });
    }
    items.push({
      id: 'rfp',
      label: t('proposals:detail.tabs.rfp', { defaultValue: 'RFP' }),
    });
    items.push({
      id: 'attachments',
      label: t('proposals:detail.tabs.attachments', {
        defaultValue: 'Attachments',
      }),
    });
    return items;
  }, [showProposalTab, t]);

  if (detailQuery.isLoading) {
    return (
      <FeatureScrollPageSimple>
        <PageLoadingPanel message={t('common:loading')} />
      </FeatureScrollPageSimple>
    );
  }

  if (detailQuery.error) {
    return (
      <FeatureScrollPageSimple>
        <p className="text-sm text-danger">
          {detailQuery.error instanceof Error
            ? detailQuery.error.message
            : t('proposals:detail.notFound')}
        </p>
      </FeatureScrollPageSimple>
    );
  }

  if (!proposal) {
    return (
      <FeatureScrollPageSimple>
        <p className="text-sm text-danger">{t('proposals:detail.notFound')}</p>
      </FeatureScrollPageSimple>
    );
  }

  const rfpId = proposal.rfpSubmissionId;
  const canEdit = proposal.canEdit === true || proposal.editable === true;
  const canDecline = proposal.canDecline === true && Boolean(rfpId);
  const canWithdraw = proposal.canWithdraw === true;
  const declineReason = proposal.declineReason?.trim();
  const withdrawReason = proposal.withdrawReason?.trim();
  const clarificationCount = allClarifications.length;
  const hasClarifications = clarificationCount > 0;
  const vendorMayAskQuestion = isVendor
    ? (proposal.canAskVendorClarification ??
      canAskVendorClarification({
        rfpStatus: proposal.rfpSubmissions?.rfpStatus ?? null,
        submissionStartDate: proposal.rfpSubmissions?.submissionStartDate,
        submissionDeadline: proposal.rfpSubmissions?.submissionDeadline,
        evaluationStartDate: proposal.rfpSubmissions?.evaluationStartDate,
        proposalStatus: proposal.status,
        invitationStatus: proposal.invitationStatus,
      }))
    : false;
  const showClarificationsButton = hasClarifications || vendorMayAskQuestion;
  const isRequestor = !isVendor;
  const documents = proposal.documents ?? [];
  const rfpAttachments = proposal.rfpAttachments ?? [];
  const workflowSteps = proposal.workflow?.steps ?? [];
  const proposalSubmitted =
    proposal.status !== PROPOSAL_STATUS.OPEN &&
    proposal.status !== PROPOSAL_STATUS.DRAFT &&
    proposal.status !== PROPOSAL_STATUS.DECLINED;
  const summaryRaw = proposal.proposalSummary?.trim() ?? '';
  const summaryEmpty = isRichTextEmpty(summaryRaw);
  const summaryIsHtml = !summaryEmpty && /<[a-z][\s\S]*>/i.test(summaryRaw);
  const deadlineRaw = proposal.rfpSubmissions?.submissionDeadline;
  const deadlineDate = deadlineRaw ? new Date(deadlineRaw) : null;
  const proposalStatus = proposal.status?.toLowerCase() ?? '';
  const showSubmissionReminderBanner =
    (proposalStatus === PROPOSAL_STATUS.OPEN ||
      proposalStatus === PROPOSAL_STATUS.DRAFT) &&
    isProposalSubmissionWindowOpen({
      rfpStatus: proposal.rfpSubmissions?.rfpStatus ?? null,
      submissionStartDate: proposal.rfpSubmissions?.submissionStartDate,
      submissionDeadline: proposal.rfpSubmissions?.submissionDeadline,
    });
  const deadlineEmphasize =
    deadlineDate && !Number.isNaN(deadlineDate.getTime())
      ? deadlineDate.getTime() < Date.now()
        ? ('danger' as const)
        : ('warning' as const)
      : ('warning' as const);
  const activeTab =
    tab === 'proposal' && !showProposalTab ? ('rfp' as const) : tab;
  const hasRfpOverview =
    Boolean(rfpTemplateQuery.data?.schema) &&
    Object.keys(proposal.rfpPayload ?? {}).length > 0;

  async function runReasonAction(reason: string) {
    if (!actionKind) return;
    try {
      if (actionKind === 'decline' && rfpId) {
        await declineInvitation.mutateAsync({ rfpSubmissionId: rfpId, reason });
        toast.success(
          t('proposals:decline.success', {
            defaultValue: 'RFP invitation declined.',
          }),
        );
      }
      if (actionKind === 'withdraw') {
        await withdrawProposal.mutateAsync({ id: proposalId, reason });
        toast.success(
          t('proposals:withdraw.success', {
            defaultValue: 'Proposal withdrawn.',
          }),
        );
      }
      setActionKind(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t('proposals:decline.failed'),
      );
    }
  }

  return (
    <FeatureScrollPage
      header={
        <PageHeader
          title={proposalCodeLabel(proposal)}
          titleClassName="clm-num"
          description={`${proposalVendorName(proposal)} · ${proposalRfpLabel(proposal)}`}
          icon={DocumentTextIcon}
          backTo="/proposals"
          backSearch={listBackSearch}
          status={<ProposalStatusBadge status={proposal.status} />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {showClarificationsButton ? (
                <Button
                  size="sm"
                  variant="accent"
                  onClick={() => setShowClarifications(true)}
                >
                  {t('proposals:clarifications.title', {
                    defaultValue: 'Clarifications',
                  })}
                  {clarificationCount > 0 && ` (${clarificationCount})`}
                </Button>
              ) : null}
              {canEdit && !showPendingClarificationsBanner ? (
                <Button
                  size="sm"
                  variant="success"
                  onClick={() => {
                    const editPath = isNeedClarification
                      ? '/proposals/$proposalId/edit-under-review'
                      : '/proposals/form/$proposalId';
                    void navigate({
                      to: editPath,
                      params: { proposalId: proposal.id },
                    });
                  }}
                >
                  {proposal.status === PROPOSAL_STATUS.OPEN
                    ? t('proposals:actions.submitProfile', {
                      defaultValue: 'Submit Profile',
                    })
                    : t('proposals:detail.edit')}
                </Button>
              ) : null}
              {canDecline ? (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => setActionKind('decline')}
                >
                  {t('proposals:decline.button', { defaultValue: 'Decline' })}
                </Button>
              ) : null}
              {canWithdraw ? (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => setActionKind('withdraw')}
                >
                  {t('proposals:withdraw.button', { defaultValue: 'Withdraw' })}
                </Button>
              ) : null}
            </div>
          }
        />
      }
    >
      <ProposalReasonDialog
        open={Boolean(actionKind)}
        kind={actionKind}
        pending={declineInvitation.isPending || withdrawProposal.isPending}
        onOpenChange={(open) => {
          if (!open) setActionKind(null);
        }}
        onConfirm={(reason) => void runReasonAction(reason)}
      />

      <ProposalClarificationsDrawer
        open={showClarifications}
        rfpSubmissionId={rfpSubmissionId}
        vendorClarifications={combinedClarifications.vendorQuestions}
        proposalClarifications={combinedClarifications.proposalClarifications}
        isRequestor={isRequestor}
        canAskQuestion={vendorMayAskQuestion}
        onClose={() => setShowClarifications(false)}
      />

      {showPendingClarificationsBanner && (
        <ProposalPendingClarificationsBanner
          rfpSubmissionId={rfpSubmissionId}
          proposalId={proposalId}
          pendingCount={pendingClarificationCount}
        />
      )}

      {showSubmissionReminderBanner && !submissionReminderDismissed ? (
        <ProposalSubmissionReminderBanner
          onClose={() => setSubmissionReminderDismissed(true)}
        />
      ) : null}

      <ProposalApiWorkflowPreview
        rfpId={rfpId || null}
        vendorId={proposal.vendorId}
        steps={workflowSteps}
        submitted={proposalSubmitted}
        proposalStatus={proposal.status ?? undefined}
      />

      {/* Visible above tabs when Proposal tab is hidden (open / declined). */}
      {!showProposalTab && declineReason ? (
        <div className="mb-2">
          <RfpDetailsCard
            title={t('proposals:detail.declineReason')}
            columns={1}
            rows={[
              {
                key: 'declineReason',
                label: t('proposals:detail.declineReasonLabel'),
                value: declineReason,
                wide: true,
              },
            ]}
          />
        </div>
      ) : null}
      {!showProposalTab && withdrawReason ? (
        <div className="mb-2">
          <RfpDetailsCard
            title={t('proposals:detail.withdrawReason')}
            columns={1}
            rows={[
              {
                key: 'withdrawReason',
                label: t('proposals:detail.withdrawReasonLabel'),
                value: withdrawReason,
                wide: true,
              },
            ]}
          />
        </div>
      ) : null}

      <SegmentTabs
        aria-label={t('proposals:detail.tabs.label', {
          defaultValue: 'Proposal detail sections',
        })}
        value={activeTab}
        onChange={setTab}
        items={tabItems}
      />

      <div className="space-y-2">
        {activeTab === 'rfp' ? (
          hasRfpOverview ? (
            <>
              <RfpOverviewTab
                payload={proposal.rfpPayload ?? {}}
                schema={rfpTemplateQuery.data!.schema}
                fallback={false}
                hideAttachmentsSection
                hideCriteriaSection
              />
              <RfpEvaluationCriteriaTable
                rows={evaluationCriteriaFromPayload(
                  proposal.rfpPayload ?? {},
                  rfpTemplateQuery.data!.schema,
                )}
              />
            </>
          ) : (
            <p className="px-1 text-sm text-brand-muted">
              {t('proposals:detail.noRfpOverview', {
                defaultValue: 'No RFP overview available.',
              })}
            </p>
          )
        ) : null}

        {activeTab === 'proposal' && showProposalTab ? (
          <>
            <RfpDetailsCard
              title={t('proposals:detail.overview')}
              columns={2}
              rows={[
                {
                  key: 'code',
                  label: t('proposals:list.code'),
                  value: proposalCodeLabel(proposal),
                  wide: false,
                },
                {
                  key: 'rfp',
                  label: t('proposals:list.rfp'),
                  value: proposalRfpLabel(proposal),
                  wide: false,
                },
                {
                  key: 'rfpName',
                  label: t('proposals:list.rfpName'),
                  value: proposal.rfpSubmissions?.rfpName?.trim() || '—',
                  wide: false,
                },
                {
                  key: 'date',
                  label: t('proposals:list.date'),
                  value: formatDate(proposalDisplayDate(proposal)),
                  wide: false,
                },
                {
                  key: 'amount',
                  label: t('proposals:list.amount'),
                  value: formatMoney(
                    proposal.proposalAmount,
                    proposal.currency,
                  ),
                  wide: false,
                },
                {
                  key: 'startDate',
                  label: t('proposals:list.startDate'),
                  value: formatDate(
                    proposal.rfpSubmissions?.submissionStartDate,
                  ),
                  wide: false,
                },
                {
                  key: 'deadline',
                  label: t('proposals:list.deadline'),
                  value: formatDate(
                    proposal.rfpSubmissions?.submissionDeadline,
                  ),
                  wide: false,
                  emphasize: deadlineEmphasize,
                },
                {
                  key: 'summary',
                  label: t('proposals:list.summary'),
                  value: summaryEmpty ? '—' : summaryRaw,
                  wide: true,
                  html: summaryIsHtml,
                },
              ]}
            />

            {answers.length > 0 ? (
              <ProposalAnswersCard
                title={t('proposals:detail.answers')}
                rows={answers}
                showPricingCriteria={proposal.showPricingCriteria !== false}
              />
            ) : null}

            {!isVendor ? (
              <RfpDetailsCard
                title={t('proposals:detail.vendorSection')}
                columns={2}
                rows={[
                  {
                    key: 'vendor',
                    label: t('proposals:list.vendor'),
                    value: proposalVendorName(proposal),
                    wide: false,
                  },
                  {
                    key: 'vendorCode',
                    label: t('proposals:list.vendorCode'),
                    value: proposal.organisations?.organisationCode ?? '—',
                    wide: false,
                  },
                  {
                    key: 'rep',
                    label: t('proposals:list.representative'),
                    value: proposal.vendorRepresentativeName ?? '—',
                    wide: false,
                  },
                  {
                    key: 'email',
                    label: t('proposals:list.email'),
                    value: proposal.vendorRepresentativeEmail ?? '—',
                    wide: false,
                  },
                ]}
              />
            ) : null}

            {declineReason ? (
              <RfpDetailsCard
                title={t('proposals:detail.declineReason')}
                columns={1}
                rows={[
                  {
                    key: 'declineReason',
                    label: t('proposals:detail.declineReasonLabel'),
                    value: declineReason,
                    wide: true,
                  },
                ]}
              />
            ) : null}
            {withdrawReason ? (
              <RfpDetailsCard
                title={t('proposals:detail.withdrawReason')}
                columns={1}
                rows={[
                  {
                    key: 'withdrawReason',
                    label: t('proposals:detail.withdrawReasonLabel'),
                    value: withdrawReason,
                    wide: true,
                  },
                ]}
              />
            ) : null}

            <p className="px-1 text-xs text-brand-ink/45">
              {t('proposals:list.updated')}:{' '}
              {formatDateTime(proposal.updatedAt)}
            </p>
          </>
        ) : null}

        {activeTab === 'attachments' ? (
          <ProposalAttachmentsTab
            proposalId={proposalId}
            rfpAttachments={rfpAttachments}
            proposalDocuments={documents}
            vendorQuestions={combinedClarifications.vendorQuestions}
            proposalClarifications={
              combinedClarifications.proposalClarifications
            }
          />
        ) : null}
      </div>
    </FeatureScrollPage>
  );
}
