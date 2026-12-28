import { useState } from 'react';
import { useTranslation } from '@clm/language';
import {
  ArrowLeftIcon,
  PaperClipIcon,
} from '@heroicons/react/24/outline';
import { CheckIcon } from '@heroicons/react/24/solid';
import { formatAppDate } from '../../../../lib/datetime/format-app-date.js';
import { Button } from '../../../form-builder/ui/button.js';
import type { GetRfpFormDetailResult } from '../../api/rfp-form-api.js';
import { RfpStatusBadge } from '../rfp-badges.js';
import { daysUntil, initials, money } from './rfp-design-shared.js';

type Role = 'requestor' | 'approver';
type ContentTab =
  | 'details'
  | 'vendors'
  | 'attachments'
  | 'clarifications'
  | 'history';

export function RfpDesignDetail({
  detail,
  onBack,
}: {
  detail: GetRfpFormDetailResult;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const [role, setRole] = useState<Role>('requestor');
  const [tab, setTab] = useState<ContentTab>('details');
  const [notice, setNotice] = useState<string | null>(null);
  const evaluating = /evaluat/i.test(detail.status);
  const awarded = /award/i.test(detail.status);
  const noProposals = /no_proposals/i.test(detail.status);
  const actions = previewActions(detail, role, t);
  const days = daysUntil(detail.timeline.submissionDeadline);
  const lowest = lowestAmount(detail.proposals);
  const openClarifications = detail.invitations.reduce(
    (sum, row) => sum + row.clarifications.unanswered,
    0,
  );
  const vendorCount = detail.proposals.length || detail.invitations.length;

  function run(label: string) {
    setNotice(
      t('rfp:designPreview.previewAction', {
        action: label,
      }),
    );
  }

  const tabs: Array<{ id: ContentTab; label: string; count?: number }> = [
    {
      id: 'details',
      label: t('rfp:detail.tabs.details', { defaultValue: 'Details' }),
    },
    {
      id: 'vendors',
      label:
        evaluating || awarded || detail.proposals.length
          ? t('rfp:designPreview.proposals')
          : t('rfp:designPreview.vendors'),
      count: vendorCount,
    },
    {
      id: 'attachments',
      label: t('rfp:detail.tabs.attachments', { defaultValue: 'Attachments' }),
      count: detail.attachments.length,
    },
    {
      id: 'clarifications',
      label: t('rfp:detail.tabs.clarifications', {
        defaultValue: 'Clarifications',
      }),
      count: openClarifications,
    },
    {
      id: 'history',
      label: t('rfp:designPreview.history'),
      count: detail.activity.length,
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto scrollbar-none">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-brand-muted hover:text-brand-ink"
      >
        <ArrowLeftIcon className="h-4 w-4" aria-hidden />
        {t('rfp:designPreview.back')}
      </button>

      <header className="rounded-2xl border border-brand-border bg-clm-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-semibold tracking-tight text-brand-ink">
                {detail.summary.rfpName}
              </h2>
              <RfpStatusBadge status={detail.status} />
            </div>
            <p className="mt-1 text-sm text-brand-muted">
              {detail.rfpNumber} · {detail.summary.department} ·{' '}
              {detail.summary.requesterName}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-6">
            <Fact
              label={t('rfp:designPreview.budget')}
              value={money(detail.summary.maximumBudget, detail.summary.currency)}
            />
            <Fact
              label={t('rfp:fields.submissionDeadline', {
                defaultValue: 'Submission Deadline',
              })}
              value={
                days == null || awarded || /cancel|closed/i.test(detail.status)
                  ? formatAppDate(detail.timeline.submissionDeadline)
                  : days < 0
                    ? t('rfp:designPreview.overdue', { count: Math.abs(days) })
                    : t('rfp:designPreview.daysLeft', { count: days })
              }
              hint={
                awarded || /cancel|closed/i.test(detail.status)
                  ? undefined
                  : formatAppDate(detail.timeline.submissionDeadline)
              }
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-brand-border pt-4">
          <div className="inline-flex rounded-full border border-brand-border bg-clm-canvas p-0.5">
            {(['requestor', 'approver'] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setRole(id);
                  setNotice(null);
                }}
                className={`rounded-full px-3 py-1.5 text-sm ${
                  role === id
                    ? 'bg-brand text-white'
                    : 'text-brand-ink hover:bg-brand-hover'
                }`}
              >
                {t(`rfp:designPreview.${id}`)}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {actions.map((action) => (
              <Button
                key={action.id}
                type="button"
                size="sm"
                variant={action.variant}
                className="cursor-pointer"
                onClick={() => run(action.label)}
              >
                {action.label}
              </Button>
            ))}
          </div>
        </div>
      </header>

      {notice ? (
        <p className="rounded-xl border border-brand-border bg-brand-hover px-3 py-2 text-sm text-brand-ink">
          {notice}
        </p>
      ) : null}

      {evaluating && role === 'approver' ? (
        <p className="rounded-xl border border-brand-border border-s-4 border-s-sky-400 bg-sky-50 px-3 py-2 text-sm text-sky-950">
          {t('rfp:detail.banner.evaluateProposals', {
            defaultValue:
              'Click Evaluate to review each proposal, provide a score and recommendation, or choose Do Not Recommend.',
          })}
        </p>
      ) : null}
      {noProposals ? (
        <p className="rounded-xl border border-brand-border border-s-4 border-s-amber-400 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {t('rfp:detail.banner.noProposalsReceived', {
            defaultValue:
              'No proposals were received by the deadline. Extend the submission date to reopen this RFP and resend invitations to all vendors.',
          })}
        </p>
      ) : null}

      <ol className="flex flex-wrap items-center gap-2 rounded-2xl border border-brand-border bg-clm-surface px-4 py-3">
        {detail.workflow.steps.map((step, index) => {
          const done = step.status === 'completed';
          const current = step.status === 'in_progress';
          return (
            <li key={step.id} className="flex items-center gap-2">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                  done
                    ? 'bg-emerald-500 text-white'
                    : current
                      ? 'bg-brand text-white'
                      : 'border border-brand-border bg-clm-canvas text-brand-muted'
                }`}
              >
                {done ? <CheckIcon className="h-4 w-4" aria-hidden /> : index + 1}
              </span>
              <span
                className={`text-sm ${
                  current || done ? 'font-medium text-brand-ink' : 'text-brand-muted'
                }`}
              >
                {step.label}
              </span>
              {index < detail.workflow.steps.length - 1 ? (
                <span className="mx-1 hidden h-px w-8 bg-brand-border sm:block" />
              ) : null}
            </li>
          );
        })}
      </ol>

      <div className="border-b border-brand-border">
        <div
          role="tablist"
          aria-label={t('rfp:detail.contentTabs', {
            defaultValue: 'RFP content',
          })}
          className="flex flex-wrap gap-1"
        >
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`-mb-px border-b-2 px-3 py-2.5 text-sm ${
                tab === item.id
                  ? 'border-brand font-medium text-brand'
                  : 'border-transparent text-brand-muted hover:text-brand-ink'
              }`}
            >
              {item.label}
              {item.count ? (
                <span className="ms-1.5 text-xs text-brand-muted">
                  {item.count}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      {tab === 'details' ? (
        <DetailsTab detail={detail} awarded={awarded} />
      ) : null}
      {tab === 'vendors' ? (
        <VendorsTab
          detail={detail}
          role={role}
          evaluating={evaluating}
          awarded={awarded}
          lowest={lowest}
          onAction={run}
        />
      ) : null}
      {tab === 'attachments' ? (
        <section className="rounded-2xl border border-brand-border bg-clm-surface p-4">
          {detail.attachments.map((file) => (
            <div
              key={file.id}
              className="flex items-center gap-3 rounded-xl bg-brand-hover px-3 py-3"
            >
              <PaperClipIcon className="h-4 w-4 text-brand" aria-hidden />
              <div>
                <p className="text-sm font-medium text-brand-ink">
                  {file.originalFileName}
                </p>
                <p className="text-xs text-brand-muted">{file.kind}</p>
              </div>
            </div>
          ))}
        </section>
      ) : null}
      {tab === 'clarifications' ? (
        <section className="rounded-2xl border border-brand-border bg-clm-surface p-4">
          {detail.invitations.some((row) => row.clarifications.unanswered) ? (
            detail.invitations
              .filter((row) => row.clarifications.unanswered)
              .map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between gap-2 py-2 text-sm"
                >
                  <span>
                    {row.name} · {row.clarifications.unanswered}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => run(t('rfp:sim.actions.viewClarification'))}
                  >
                    {t('rfp:sim.actions.viewClarification')}
                  </Button>
                </div>
              ))
          ) : (
            <p className="text-sm text-brand-muted">
              {t('rfp:designPreview.noClarifications')}
            </p>
          )}
        </section>
      ) : null}
      {tab === 'history' ? (
        <section className="rounded-2xl border border-brand-border bg-clm-surface p-4">
          <ol className="space-y-4">
            {detail.activity.map((row) => (
              <li key={row.id} className="flex gap-3">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" />
                <div>
                  <p className="text-sm font-medium text-brand-ink">{row.label}</p>
                  <p className="text-xs text-brand-muted">
                    {row.actorName} · {formatAppDate(row.at)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}

function DetailsTab({
  detail,
  awarded,
}: {
  detail: GetRfpFormDetailResult;
  awarded: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="flex flex-col gap-4">
        <section className="rounded-2xl border border-brand-border bg-clm-surface p-5">
          <h3 className="text-sm font-semibold text-brand-ink">
            {t('rfp:sim.sections.basic', { defaultValue: 'Basic Information' })}
          </h3>
          <p className="mt-3 text-sm leading-6 text-brand-ink">
            {detail.summary.description}
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
            <Info
              label={t('rfp:fields.rfpCategory', {
                defaultValue: 'RFP Category',
              })}
              value={detail.summary.rfpCategory}
            />
            <Info
              label={t('rfp:fields.rfpType', { defaultValue: 'RFP Type' })}
              value={detail.summary.rfpType}
            />
            <Info
              label={t('rfp:fields.priority', { defaultValue: 'Priority' })}
              value={detail.summary.priority}
            />
            <Info
              label={t('rfp:fields.department', { defaultValue: 'Department' })}
              value={detail.summary.department}
            />
            <Info
              label={t('rfp:fields.requestor', { defaultValue: 'Requestor' })}
              value={detail.summary.requesterName}
            />
            <Info
              label={t('rfp:designPreview.budget')}
              value={money(detail.summary.maximumBudget, detail.summary.currency)}
            />
            <Info
              label={t('rfp:fields.budgetType', { defaultValue: 'Budget type' })}
              value={detail.summary.budgetType}
            />
            <Info
              label={t('rfp:designPreview.timeline')}
              value={`${formatAppDate(detail.timeline.submissionStartDate)} → ${formatAppDate(detail.timeline.submissionDeadline)}`}
            />
          </dl>
        </section>

        <section className="rounded-2xl border border-brand-border bg-clm-surface p-5">
          <h3 className="text-sm font-semibold text-brand-ink">
            {t('rfp:sim.sections.requirements', {
              defaultValue: 'Requirements',
            })}
          </h3>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Block
              label={t('rfp:fields.scopeOfWork', {
                defaultValue: 'Scope of work',
              })}
              value={detail.requirements.scopeOfWork}
            />
            <Block
              label={t('rfp:fields.businessRequirements', {
                defaultValue: 'Business requirements',
              })}
              value={detail.requirements.businessRequirements}
            />
            <Block
              label={t('rfp:fields.expectedDeliverables', {
                defaultValue: 'Expected deliverables',
              })}
              value={detail.requirements.expectedDeliverables}
            />
            <Block
              label={t('rfp:fields.requiredServices', {
                defaultValue: 'Required services',
              })}
              value={detail.requirements.requiredServices}
            />
            <Block
              label={t('rfp:fields.expectedOutcomes', {
                defaultValue: 'Expected outcomes',
              })}
              value={detail.requirements.expectedOutcomes}
            />
          </div>
        </section>

        <section className="rounded-2xl border border-brand-border bg-clm-surface p-5">
          <h3 className="text-sm font-semibold text-brand-ink">
            {t('rfp:designPreview.criteria')}
          </h3>
          <div className="mt-4 grid gap-3">
            {detail.evaluationCriteria.map((row) => (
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
        </section>
      </div>

      <aside className="flex flex-col gap-4">
        <section className="rounded-2xl border border-brand-border bg-clm-surface p-4">
          <h3 className="text-sm font-semibold text-brand-ink">
            {t('rfp:sim.sections.timeline', { defaultValue: 'Timeline' })}
          </h3>
          <dl className="mt-3 space-y-3 text-sm">
            <Info
              label={t('rfp:fields.submissionStartDate', {
                defaultValue: 'Submission Start Date',
              })}
              value={formatAppDate(detail.timeline.submissionStartDate)}
            />
            <Info
              label={t('rfp:fields.submissionDeadline', {
                defaultValue: 'Submission Deadline',
              })}
              value={formatAppDate(detail.timeline.submissionDeadline)}
            />
            <Info
              label={t('rfp:fields.evaluationStartDate', {
                defaultValue: 'Evaluation start',
              })}
              value={formatAppDate(detail.timeline.evaluationStartDate)}
            />
          </dl>
        </section>
        <section className="rounded-2xl border border-brand-border bg-clm-surface p-4">
          <h3 className="text-sm font-semibold text-brand-ink">
            {t('rfp:sim.sections.budget', { defaultValue: 'Budget' })}
          </h3>
          <dl className="mt-3 space-y-3 text-sm">
            <Info
              label={t('rfp:designPreview.budget')}
              value={money(detail.summary.maximumBudget, detail.summary.currency)}
            />
            <Info
              label={t('rfp:fields.currency', { defaultValue: 'Currency' })}
              value={detail.summary.currency}
            />
            <Info
              label={t('rfp:fields.taxIncluded', {
                defaultValue: 'Tax included',
              })}
              value={detail.summary.taxIncluded ? 'Yes' : 'No'}
            />
          </dl>
        </section>
        {awarded && detail.contractSubmission ? (
          <section className="rounded-2xl border border-brand-border bg-clm-surface p-4">
            <h3 className="text-sm font-semibold text-brand-ink">
              {t('rfp:designPreview.linkedContract', {
                defaultValue: 'Linked contract',
              })}
            </h3>
            <p className="mt-2 text-sm text-brand-ink">
              {detail.contractSubmission.reference} ·{' '}
              {detail.contractSubmission.vendorName}
            </p>
            <p className="mt-1 text-sm text-brand-muted">
              {money(
                detail.contractSubmission.contractValue,
                detail.summary.currency,
              )}
            </p>
          </section>
        ) : null}
      </aside>
    </div>
  );
}

function VendorsTab({
  detail,
  role,
  evaluating,
  awarded,
  lowest,
  onAction,
}: {
  detail: GetRfpFormDetailResult;
  role: Role;
  evaluating: boolean;
  awarded: boolean;
  lowest: string | null;
  onAction: (label: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <MiniStat
          label={t('rfp:designPreview.invited')}
          value={detail.vendorSummary.totalInvited}
        />
        <MiniStat
          label={t('rfp:designPreview.responded')}
          value={detail.vendorSummary.responded}
        />
        <MiniStat
          label={t('rfp:designPreview.submitted')}
          value={detail.vendorSummary.proposalsSubmitted}
        />
      </div>
      {evaluating || awarded || detail.proposals.length ? (
        <section className="rounded-2xl border border-brand-border bg-clm-surface p-4">
          <h3 className="text-sm font-semibold text-brand-ink">
            {t('rfp:designPreview.proposals')}
          </h3>
          <p className="text-xs text-brand-muted">
            {t('rfp:designPreview.proposalHint', {
              defaultValue:
                'Compare amount, status, and score before you award.',
            })}
          </p>
          <div className="mt-3 divide-y divide-brand-border">
            {detail.proposals.map((proposal) => (
              <div
                key={proposal.id}
                className="flex flex-wrap items-center gap-3 py-3"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-hover text-xs font-semibold text-brand">
                  {initials(proposal.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-brand-ink">{proposal.name}</p>
                    {proposal.proposalAmount === lowest ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                        {t('rfp:designPreview.lowest', {
                          defaultValue: 'Lowest',
                        })}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-brand-muted">
                    {proposal.proposalNumber} · {proposal.proposalStatus} ·{' '}
                    {t('rfp:designPreview.score', {
                      defaultValue: 'Score {{count}}',
                      count: proposal.myScore ?? 0,
                    })}
                  </p>
                </div>
                <p className="text-sm font-semibold tabular-nums text-brand-ink">
                  {money(proposal.proposalAmount, detail.summary.currency)}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onAction(t('rfp:sim.actions.view'))}
                  >
                    {t('rfp:sim.actions.view')}
                  </Button>
                  {role === 'approver' && evaluating ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onAction(t('rfp:sim.actions.evaluate'))}
                    >
                      {t('rfp:sim.actions.evaluate')}
                    </Button>
                  ) : null}
                  {role === 'approver' && evaluating ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => onAction(t('rfp:sim.actions.select'))}
                    >
                      {t('rfp:sim.actions.select')}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-brand-border bg-clm-surface p-4">
          <h3 className="text-sm font-semibold text-brand-ink">
            {t('rfp:designPreview.vendors')}
          </h3>
          <div className="mt-3 divide-y divide-brand-border">
            {detail.invitations.length ? (
              detail.invitations.map((invite) => (
                <div
                  key={invite.id}
                  className="flex flex-wrap items-center gap-3 py-3 text-sm"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-hover text-xs font-semibold text-brand">
                    {initials(invite.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-brand-ink">{invite.name}</p>
                    <p className="text-xs text-brand-muted">
                      {invite.code} · {invite.invitationStatus}
                    </p>
                  </div>
                  {invite.clarifications.unanswered ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        onAction(t('rfp:sim.actions.viewClarification'))
                      }
                    >
                      {t('rfp:sim.actions.viewClarification')}
                    </Button>
                  ) : null}
                </div>
              ))
            ) : (
              <p className="py-2 text-sm text-brand-muted">
                {t('rfp:designPreview.noVendors')}
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

function previewActions(
  detail: GetRfpFormDetailResult,
  role: Role,
  t: (key: string, opts?: { defaultValue?: string }) => string,
): Array<{
  id: string;
  label: string;
  variant?: 'success' | 'destructive' | 'warning' | 'outline';
}> {
  const evaluating = /evaluat/i.test(detail.status);
  const awarded = /award/i.test(detail.status);
  const pending = /pending|refer/i.test(detail.status);
  if (role === 'approver') {
    return [
      pending && detail.actions.isApprover
        ? {
            id: 'approve',
            label: t('contracts:approve', { defaultValue: 'Approve' }),
            variant: 'success' as const,
          }
        : null,
      pending && detail.actions.isRejection
        ? {
            id: 'reject',
            label: t('contracts:reject', { defaultValue: 'Reject' }),
            variant: 'destructive' as const,
          }
        : null,
      pending && detail.actions.isReferBack
        ? {
            id: 'refer',
            label: t('contracts:referBack', { defaultValue: 'Refer Back' }),
            variant: 'warning' as const,
          }
        : null,
      evaluating && detail.actions.canCompleteEvaluation
        ? {
            id: 'complete',
            label: t('rfp:sim.actions.completeEvaluation'),
            variant: 'success' as const,
          }
        : null,
      evaluating && detail.actions.canSkipEvaluation
        ? {
            id: 'skip',
            label: t('rfp:sim.actions.skip', { defaultValue: 'Skip' }),
            variant: 'outline' as const,
          }
        : null,
      evaluating && detail.actions.canEscalate
        ? {
            id: 'escalate',
            label: t('rfp:actions.escalateFinalAward', {
              defaultValue: 'Escalate final award',
            }),
            variant: 'warning' as const,
          }
        : null,
      evaluating && detail.actions.canAwardProposal
        ? {
            id: 'award',
            label: t('rfp:actions.award', { defaultValue: 'Award' }),
            variant: 'success' as const,
          }
        : null,
    ].filter((row) => row != null);
  }
  return [
    detail.actions.isEdit
      ? {
          id: 'edit',
          label: t('rfp:actions.edit', { defaultValue: 'Edit' }),
          variant: 'outline' as const,
        }
      : null,
    detail.canInviteVendor
      ? {
          id: 'invite',
          label: t('rfp:actions.inviteVendors', {
            defaultValue: 'Invite Vendors',
          }),
          variant: 'warning' as const,
        }
      : null,
    detail.canStartEvaluationWorkflow
      ? {
          id: 'start',
          label: t('rfp:actions.startEvaluation', {
            defaultValue: 'Start Evaluation',
          }),
          variant: 'success' as const,
        }
      : null,
    detail.actions.canExtendDeadline
      ? {
          id: 'extend',
          label: t('rfp:actions.extendSubmissionDate', {
            defaultValue: 'Extend Submission Date',
          }),
          variant: 'warning' as const,
        }
      : null,
    awarded && !detail.actions.hasContractSubmission
      ? {
          id: 'contract',
          label: t('rfp:actions.createContract', {
            defaultValue: 'Create Contract',
          }),
        }
      : null,
    detail.actions.canCancelRfp
      ? {
          id: 'cancel',
          label: t('rfp:actions.cancelRfp', { defaultValue: 'Cancel' }),
          variant: 'destructive' as const,
        }
      : null,
  ].filter((row) => row != null);
}

function lowestAmount(
  proposals: GetRfpFormDetailResult['proposals'],
): string | null {
  const amounts = proposals
    .map((row) => Number(row.proposalAmount))
    .filter((n) => !Number.isNaN(n));
  if (!amounts.length) return null;
  const min = Math.min(...amounts);
  return (
    proposals.find((row) => Number(row.proposalAmount) === min)?.proposalAmount ??
    null
  );
}

function Fact({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="text-end">
      <p className="text-[11px] text-brand-muted">{label}</p>
      <p className="text-lg font-semibold tabular-nums text-brand-ink">{value}</p>
      {hint ? <p className="text-xs text-brand-muted">{hint}</p> : null}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-brand-border bg-clm-surface px-4 py-3">
      <p className="text-xs text-brand-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-brand-ink">
        {value}
      </p>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wide text-brand-muted">
        {label}
      </dt>
      <dd className="mt-0.5 font-medium text-brand-ink">{value || '—'}</dd>
    </div>
  );
}

function Block({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-brand-muted">
        {label}
      </p>
      <p className="mt-1 text-sm leading-6 text-brand-ink">{value || '—'}</p>
    </div>
  );
}
