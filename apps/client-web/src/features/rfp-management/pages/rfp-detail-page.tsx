import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { EllipsisVerticalIcon } from '@heroicons/react/24/outline';
import { Button } from '../../form-builder/ui/button.js';
import { Card } from '../../form-builder/ui/card.js';
import { Input } from '../../form-builder/ui/input.js';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../../form-builder/ui/alert-dialog.js';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '../../form-builder/ui/popover.js';
import { useFormTemplate } from '../../form-builder/api/queries.js';
import { toast } from '../../form-builder/lib/toast.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import { useExtendRfpDeadline, useRfpDetail } from '../api/queries.js';
import { ClarificationDrawer } from '../components/rfp-clarification-drawer.js';
import { RfpDetailHeader } from '../components/rfp-detail-header.js';
import { EvaluateProposalDrawer } from '../components/rfp-evaluate-drawer.js';
import { RfpEvaluationTab } from '../components/rfp-evaluation-tab.js';
import { RfpFinalApproverTab } from '../components/rfp-final-approver-tab.js';
import { RfpOverviewTab } from '../components/rfp-overview-tab.js';
import { FeatureScrollPageSimple } from '../components/procurement-ui.js';
import { RfpSimWorkflowCard } from '../components/rfp-sim-workflow-card.js';
import { RfpVendorOverview } from '../components/rfp-vendor-overview.js';
import { RfpVendorsTab } from '../components/rfp-vendors-tab.js';
import { RfpWorkflowPreview } from '../components/rfp-workflow-preview.js';
import { formatFieldValue } from '../lib/format-field-value.js';
import { isRfpEditableStatus } from '../lib/invitation-status-date.js';
import {
  SIM_ROLES,
  activityForRole,
  approveRfp,
  awardSelectedVendor,
  completeEvaluation,
  createLifecycleState,
  inviteVendors,
  isoDate,
  isoDateTime,
  isVendorRole,
  raiseEvaluatorClarification,
  raiseVendorClarification,
  referBackEvaluation,
  rejectRfp,
  requestRfpClarification,
  resetLifecycleState,
  respondToClarification,
  roleLabel,
  selectVendor,
  startEvaluation,
  submitRfpForApproval,
  submitVendorProposal,
  tabsForRole,
  upsertEvaluation,
  vendorOwnClarifications,
  type RfpLifecycleState,
  type SimEvaluation,
  type SimRole,
  type SimTab,
  type SimVendor,
} from '../lib/rfp-lifecycle-sim.js';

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

export function RfpDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const params = useParams({ strict: false }) as { rfpId?: string };
  const rfpId = params.rfpId ?? '';
  const detailQuery = useRfpDetail(rfpId);
  const extendDeadline = useExtendRfpDeadline(rfpId);
  const rfp = detailQuery.data;
  const templateQuery = useFormTemplate(rfp?.formTemplateId ?? '');

  const [role, setRole] = useState<SimRole>('rfp_owner');
  const [tab, setTab] = useState<SimTab>('overview');
  const [clarifyVendor, setClarifyVendor] = useState<SimVendor | null>(null);
  const [evaluateVendor, setEvaluateVendor] = useState<SimVendor | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [extendOpen, setExtendOpen] = useState(false);
  const [newDeadline, setNewDeadline] = useState('');
  const [extendError, setExtendError] = useState<string | null>(null);
  const [sim, setSim] = useState<RfpLifecycleState>(createLifecycleState);

  const visibleTabs = useMemo(() => tabsForRole(role), [role]);
  const payload = rfp?.payload ?? {};

  const title =
    rfp?.rfpName ||
    formatFieldValue(payload.rfp_name) ||
    t('rfp:sim.fallback.title');
  const formId = rfp?.rfpNumber || t('rfp:sim.fallback.number');
  const deadlineRaw =
    (typeof payload.submission_deadline === 'string' &&
      payload.submission_deadline) ||
    '2026-08-15';
  const displayStatus = sim.rfpStatus;
  const now = isoDate();

  function changeRole(next: SimRole) {
    setRole(next);
    const allowed = tabsForRole(next);
    if (!allowed.includes(tab)) setTab('overview');
    setEvaluateVendor(null);
    setClarifyVendor(null);
  }

  function resetSimulation() {
    setSim(resetLifecycleState());
    setRole('rfp_owner');
    setTab('overview');
    setEvaluateVendor(null);
    setClarifyVendor(null);
    toast(t('rfp:sim.reset.toast'));
  }

  function patchEval(vendorId: string, patch: Partial<SimEvaluation>) {
    setSim((prev) => upsertEvaluation(prev, role, vendorId, patch));
  }

  function openExtendDialog() {
    setNewDeadline(minExtendDate(rfp?.submissionDeadline));
    setExtendError(null);
    setExtendOpen(true);
  }

  function saveExtend() {
    const min = minExtendDate(rfp?.submissionDeadline);
    if (!newDeadline || newDeadline < min) {
      setExtendError(t('rfp:actions.extendDeadlineHint'));
      return;
    }
    setExtendError(null);
    extendDeadline.mutate(newDeadline, {
      onSuccess: () => {
        setExtendOpen(false);
        setNewDeadline('');
      },
      onError: () => {
        setExtendError(t('rfp:errors.extendFailed'));
      },
    });
  }

  // Header Simulation has no rfpId — render demo with overview fallbacks.
  if (rfpId && detailQuery.isLoading) {
    return (
      <FeatureScrollPageSimple demo>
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

  if (rfpId && !rfp) {
    return (
      <FeatureScrollPageSimple demo>
        <Card>
          <p className="p-4 text-sm text-brand-muted">{t('rfp:errors.notFound')}</p>
          <div className="px-4 pb-4">
            <Link to="/rfp-management" className="text-sm text-primary underline">
              {t('rfp:title')}
            </Link>
          </div>
        </Card>
      </FeatureScrollPageSimple>
    );
  }

  const canEdit = !!rfp && isRfpEditableStatus(rfp.status);

  const actions = (
    <>
      <label className="flex items-center gap-2 text-xs font-semibold text-brand-muted">
        {t('rfp:sim.role.label')}
        <UmSelect
          aria-label={t('rfp:sim.role.label')}
          value={role}
          onChange={(value) => changeRole(value as SimRole)}
          options={SIM_ROLES.map((id) => ({
            id,
            label: t(`rfp:sim.role.${id}`, { defaultValue: roleLabel(id) }),
          }))}
          className="w-44"
        />
      </label>
      <RfpSimWorkflowCard
        state={sim}
        role={role}
        onSubmitForApproval={() => {
          setSim((prev) => submitRfpForApproval(prev, isoDate()));
          toast.success(t('rfp:sim.workflow.submittedToast'));
        }}
        onApprove={() => {
          setSim((prev) => approveRfp(prev, role, isoDate()));
          toast.success(t('rfp:sim.workflow.approvedToast'));
        }}
        onReject={() => {
          setSim((prev) => rejectRfp(prev, role, isoDate()));
          toast(t('rfp:sim.workflow.rejectedToast'));
        }}
        onRequestClarification={() => {
          setSim((prev) => requestRfpClarification(prev, role, isoDate()));
          toast(t('rfp:sim.workflow.clarifyToast'));
        }}
        onInviteVendors={() => {
          setSim((prev) => inviteVendors(prev, isoDate()));
          toast.success(t('rfp:sim.workflow.invitedToast'));
        }}
        onStartEvaluation={() => {
          setSim((prev) => startEvaluation(prev, isoDate()));
          toast.success(t('rfp:sim.workflow.evaluationToast'));
        }}
      />
      {canEdit ? (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            void navigate({
              to: '/rfp-management/$rfpId/edit',
              params: { rfpId },
            })
          }
        >
          {t('rfp:actions.edit', { defaultValue: 'Edit' })}
        </Button>
      ) : null}
      {rfp?.canExtendDeadline ? (
        <Button size="sm" variant="outline" onClick={openExtendDialog}>
          {t('rfp:actions.extendDeadline')}
        </Button>
      ) : null}
      <Popover>
        <PopoverTrigger>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            aria-label={t('rfp:sim.reset.more')}
          >
            <EllipsisVerticalIcon className="h-5 w-5" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-52 p-1">
          <button
            type="button"
            className="w-full rounded-md px-3 py-2 text-start text-sm text-brand-ink/70 hover:bg-brand-hover"
            onClick={() => setResetOpen(true)}
          >
            {t('rfp:sim.reset.action')}
          </button>
        </PopoverContent>
      </Popover>
    </>
  );

  return (
    <FeatureScrollPageSimple demo>
      <div className="space-y-2">
        <RfpDetailHeader
          title={title === '—' ? t('rfp:list.untitled', { defaultValue: 'Untitled RFP' }) : title}
          subtitle={formId}
          status={displayStatus}
          backTo="/rfp-management"
          actions={actions}
        />
        <RfpWorkflowPreview
          state={sim}
          activity={activityForRole(sim.activity, role)}
        />
        {visibleTabs.length > 1 ? (
          <SegmentTabs
            aria-label={t('rfp:sim.tabs.label')}
            value={visibleTabs.includes(tab) ? tab : 'overview'}
            onChange={setTab}
            items={visibleTabs.map((id) => ({
              id,
              label: t(`rfp:sim.tabs.${id}`),
            }))}
          />
        ) : null}
        {tab === 'overview' ? (
          <RfpOverviewTab
            payload={payload}
            schema={templateQuery.data?.schema}
            extra={
              isVendorRole(role) ? (
                <RfpVendorOverview
                  vendor={sim.vendorSelf}
                  clarifications={vendorOwnClarifications(sim)}
                  deadline={deadlineRaw}
                  rfpId={rfpId}
                  onSubmitProposal={() => {
                    setSim((prev) => submitVendorProposal(prev, isoDateTime()));
                    toast.success(t('rfp:sim.vendor.submittedToast'));
                  }}
                  onRaiseClarification={(input) => {
                    setSim((prev) =>
                      raiseVendorClarification(prev, input, isoDateTime()),
                    );
                    toast.success(t('rfp:sim.vendor.raisedToast'));
                  }}
                />
              ) : role === 'rfp_owner' ? (
                <RfpVendorsTab
                  state={sim}
                  onOpenClarifications={setClarifyVendor}
                />
              ) : null
            }
          />
        ) : null}
        {tab === 'evaluation' ? (
          <RfpEvaluationTab
            state={sim}
            role={role}
            onEvaluate={setEvaluateVendor}
            onComplete={() => {
              setSim((prev) => completeEvaluation(prev, role, now));
              toast.success(t('rfp:sim.workflow.completedToast'));
              setEvaluateVendor(null);
            }}
            onReferBack={() => {
              setSim((prev) => referBackEvaluation(prev, role, now));
              toast(t('rfp:sim.workflow.referBackToast'));
            }}
          />
        ) : null}
        {tab === 'final_approver' ? (
          <RfpFinalApproverTab
            state={sim}
            onSelect={(vendorId) => setSim((prev) => selectVendor(prev, vendorId))}
            onAward={(justification) => {
              setSim((prev) =>
                awardSelectedVendor(prev, justification, now, roleLabel(role)),
              );
              toast.success(t('rfp:sim.award.successToast'));
            }}
          />
        ) : null}

        <ClarificationDrawer
          open={!!clarifyVendor}
          vendor={clarifyVendor}
          items={sim.clarifications.filter(
            (item) => item.vendorId === clarifyVendor?.id,
          )}
          role={role}
          onClose={() => setClarifyVendor(null)}
          onRespond={(id, response) =>
            setSim((prev) =>
              respondToClarification(prev, id, response, now, roleLabel(role)),
            )
          }
        />
        <EvaluateProposalDrawer
          open={!!evaluateVendor}
          vendor={evaluateVendor}
          evaluation={
            evaluateVendor ? sim.evaluations[role]?.[evaluateVendor.id] : undefined
          }
          clarifications={sim.clarifications.filter(
            (item) => item.vendorId === evaluateVendor?.id,
          )}
          role={role}
          locked={Boolean(sim.progress[role]?.completed && !sim.progress[role]?.referredBack)}
          criteria={sim.criteria}
          onClose={() => setEvaluateVendor(null)}
          onChange={(patch) => {
            if (evaluateVendor) patchEval(evaluateVendor.id, patch);
          }}
          onRespondClarification={(id, response) =>
            setSim((prev) =>
              respondToClarification(prev, id, response, now, roleLabel(role)),
            )
          }
          onAskClarification={(input) => {
            if (!evaluateVendor) return;
            setSim((prev) =>
              raiseEvaluatorClarification(
                prev,
                evaluateVendor.id,
                role,
                input,
                isoDateTime(),
              ),
            );
            toast.success(t('rfp:sim.evaluate.askedToast'));
          }}
        />
        <ConfirmDialog
          open={resetOpen}
          onOpenChange={setResetOpen}
          title={t('rfp:sim.reset.title')}
          description={t('rfp:sim.reset.body')}
          warning={t('rfp:sim.reset.warning')}
          confirmLabel={t('rfp:sim.reset.action')}
          cancelLabel={t('rfp:sim.actions.cancel')}
          variant="destructive"
          onConfirm={resetSimulation}
        />
        <AlertDialog open={extendOpen} onOpenChange={setExtendOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('rfp:actions.extendDeadline')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('rfp:actions.extendDeadlineHint')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <Input
              type="date"
              min={minExtendDate(rfp?.submissionDeadline)}
              value={newDeadline}
              onChange={(e) => {
                setNewDeadline(e.target.value);
                setExtendError(null);
              }}
            />
            {extendError ? (
              <p className="text-sm text-destructive">{extendError}</p>
            ) : null}
            <AlertDialogFooter>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setExtendOpen(false)}
                disabled={extendDeadline.isPending}
              >
                {t('rfp:sim.actions.cancel')}
              </Button>
              <Button
                size="sm"
                onClick={saveExtend}
                disabled={extendDeadline.isPending}
              >
                {t('rfp:actions.extendDeadlineConfirm')}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </FeatureScrollPageSimple>
  );
}
