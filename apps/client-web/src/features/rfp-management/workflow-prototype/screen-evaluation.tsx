import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Modal, useOverlayState } from '@heroui/react';
import { Button } from '../../form-builder/ui/button.js';
import { cn } from '../../form-builder/lib/utils.js';
import { toastSuccess } from '../../user-management/components/shared/toast-feedback.js';
import { recommendationLabel } from './approval-timeline.js';
import {
  APPROVER_ROLES,
  finalScore,
  money,
  moneyShort,
  useWorkflowWire,
} from './state.js';
import type { WireProposal } from './types.js';
import {
  WireDetailHeader,
  WireDocumentsCard,
  WireFact,
  WireOverviewCard,
  WireSectionCard,
} from './wire-layout.js';
import {
  WireWorkflowStrip,
  type WireWorkflowLevel,
} from './wire-workflow-strip.js';

function stepCell(p: WireProposal, role: string) {
  const step = p.approvalSteps.find((s) => s.role === role);
  if (!step) return '—';
  if (step.status === 'waiting_clarification') return '⏸ Clarify';
  if (step.status === 'pending') return '● Pending';
  if (step.status === 'waiting') return '○ Waiting';
  if (step.recommendation === 'not_recommended') return '✕ Not rec.';
  if (step.recommendation === 'recommended_with_conditions') {
    return '⚠ Conditions';
  }
  if (step.status === 'completed' || step.status === 'force_continued') {
    return '✓ Rec.';
  }
  return '—';
}

export function ScreenEvaluation() {
  const { state, dispatch } = useWorkflowWire();
  const { rfp } = state;
  const scored = state.proposals.filter((p) => p.received);
  const recommended = scored.filter(
    (p) =>
      p.workflowStatus === 'recommended' ||
      p.workflowStatus === 'recommended_with_conditions',
  ).length;
  const notRec = scored.filter(
    (p) => p.workflowStatus === 'not_recommended',
  ).length;
  const awarded = state.proposals.find((p) => p.id === state.awardedProposalId);
  const [selectedAwardId, setSelectedAwardId] = useState<string | null>(null);
  const awardModal = useOverlayState({
    onOpenChange: (open) => {
      if (!open) setSelectedAwardId(null);
    },
  });

  const stripLevels: WireWorkflowLevel[] = [
    {
      id: 'award-decision',
      roleName: 'Procurement Team / CEO',
      status: awarded ? 'completed' : 'pending',
      detail: awarded ? 'Awarded' : 'Final award decision',
    },
  ];

  function openAwardModal() {
    setSelectedAwardId(state.awardedProposalId ?? scored[0]?.id ?? null);
    awardModal.open();
  }

  const actions = (
    <>
      <Button type="button" size="sm" variant="outline" asChild>
        <Link to="/proposals">← Proposals</Link>
      </Button>
      {!awarded ? (
        <Button
          type="button"
          size="sm"
          variant="success"
          disabled={scored.length === 0}
          onClick={openAwardModal}
        >
          Award
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => dispatch({ type: 'reset' })}
        >
          Reset wireframe
        </Button>
      )}
    </>
  );

  return (
    <div className="space-y-2 pb-8">
      <WireDetailHeader actions={actions} />

      <WireWorkflowStrip
        title="Workflow"
        currentId={awarded ? null : 'award-decision'}
        levels={stripLevels}
      />

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <WireOverviewCard
          rfp={rfp}
          extra={[
            {
              label: 'Proposals evaluated',
              value: String(scored.length),
            },
            {
              label: 'Recommended',
              value: `${recommended} · ${notRec} not recommended`,
            },
          ]}
        />
        <WireDocumentsCard documents={rfp.documents} />
      </div>

      {awarded ? (
        <WireSectionCard title="Proposal awarded">
          <p className="text-sm font-semibold text-emerald-900">
            ✓ {awarded.vendorName}
          </p>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-3">
            <WireFact
              label="Value"
              value={money(awarded.value, awarded.currency)}
            />
            <WireFact
              label="Score"
              value={`${finalScore(awarded) ?? '—'} / 5`}
            />
            <WireFact label="Next step" value="Contract Initiation" />
          </dl>
        </WireSectionCard>
      ) : null}

      <WireSectionCard
        title="Comparison"
        description="By proposal workflow approvers"
      >
        <div className="clm-scroll-table max-h-full rounded-lg border border-brand-border">
          <table className="min-w-[44rem] text-sm">
            <thead>
              <tr className="border-b border-brand-border bg-brand-hover/80 text-[0.6875rem] uppercase tracking-[0.06em] text-brand-muted">
                <th className="px-3 py-2.5 text-start">Approver</th>
                {scored.map((p) => {
                  const isAwarded = p.id === state.awardedProposalId;
                  return (
                    <th
                      key={p.id}
                      className={cn(
                        'px-3 py-2.5 text-end',
                        isAwarded && 'bg-emerald-50/80 text-emerald-900',
                      )}
                    >
                      {p.vendorName}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {APPROVER_ROLES.map((role) => (
                <tr key={role} className="border-b border-brand-border">
                  <td className="px-3 py-2.5 font-medium">{role}</td>
                  {scored.map((p) => (
                    <td
                      key={p.id}
                      className={cn(
                        'px-3 py-2.5 text-end text-xs',
                        p.id === state.awardedProposalId && 'bg-emerald-50/40',
                      )}
                    >
                      {stepCell(p, role)}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-b border-brand-border font-semibold">
                <td className="px-3 py-2.5">Final status</td>
                {scored.map((p) => (
                  <td
                    key={p.id}
                    className={cn(
                      'px-3 py-2.5 text-end capitalize',
                      p.id === state.awardedProposalId && 'bg-emerald-50/40',
                    )}
                  >
                    {p.id === state.awardedProposalId
                      ? 'Awarded'
                      : state.awardedProposalId
                        ? 'Not awarded'
                        : p.workflowStatus.replace(/_/g, ' ')}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-3 py-2.5">Value</td>
                {scored.map((p) => (
                  <td
                    key={p.id}
                    className={cn(
                      'px-3 py-2.5 text-end tabular-nums',
                      p.id === state.awardedProposalId && 'bg-emerald-50/40',
                    )}
                  >
                    {moneyShort(p.value, p.currency)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </WireSectionCard>

      <WireSectionCard title="Approval summary">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {scored.map((p) => {
            const isAwarded = p.id === state.awardedProposalId;
            const isOtherLost = Boolean(state.awardedProposalId && !isAwarded);
            return (
              <li
                key={p.id}
                className={cn(
                  'rounded-lg border border-brand-border px-4 py-3 text-sm',
                  isAwarded && 'border-emerald-300 bg-emerald-50/60',
                  isOtherLost && 'opacity-70',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{p.vendorName}</p>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2 py-0.5 text-[0.65rem] font-semibold uppercase',
                      isAwarded && 'bg-emerald-600 text-white',
                      isOtherLost && 'bg-brand-border text-brand-ink/70',
                      !state.awardedProposalId &&
                        (p.workflowStatus === 'recommended' ||
                          p.workflowStatus ===
                            'recommended_with_conditions') &&
                        'bg-emerald-100 text-emerald-900',
                      !state.awardedProposalId &&
                        p.workflowStatus === 'not_recommended' &&
                        'bg-red-100 text-red-900',
                      !state.awardedProposalId &&
                        p.workflowStatus !== 'recommended' &&
                        p.workflowStatus !== 'recommended_with_conditions' &&
                        p.workflowStatus !== 'not_recommended' &&
                        'bg-amber-100 text-amber-900',
                    )}
                  >
                    {isAwarded
                      ? 'Awarded'
                      : isOtherLost
                        ? 'Not awarded'
                        : p.workflowStatus.replace(/_/g, ' ')}
                  </span>
                </div>
                <ul className="mt-2 space-y-1 text-xs text-brand-ink/70">
                  {p.approvalSteps.map((s) => (
                    <li key={s.id}>
                      {s.status === 'completed' ||
                      s.status === 'force_continued'
                        ? s.recommendation === 'not_recommended'
                          ? '✕'
                          : s.recommendation === 'recommended_with_conditions'
                            ? '⚠'
                            : '✓'
                        : s.status === 'waiting_clarification'
                          ? '⏸'
                          : s.status === 'pending'
                            ? '●'
                            : '○'}{' '}
                      {s.role}
                      {s.recommendation
                        ? ` — ${recommendationLabel(s.recommendation)}`
                        : ''}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-brand-muted">
                  {money(p.value, p.currency)}
                  {p.scores ? ` · Score ${finalScore(p)} / 5` : ''}
                </p>
              </li>
            );
          })}
        </ul>
      </WireSectionCard>

      <Modal state={awardModal}>
        <Modal.Backdrop>
          <Modal.Container size="lg">
            <Modal.Dialog>
              <Modal.Header>
                <Modal.Heading>Award proposal</Modal.Heading>
              </Modal.Header>
              <Modal.Body className="space-y-4">
                <p className="text-sm text-brand-ink/70">
                  Review the approval summary, select a proposal, then save to
                  award.
                </p>
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-brand-muted">
                    Approval summary
                  </p>
                  <ul className="space-y-2">
                    {scored.map((p) => {
                      const selected = selectedAwardId === p.id;
                      return (
                        <li key={p.id}>
                          <label
                            className={cn(
                              'flex cursor-pointer gap-3 rounded-lg border px-3 py-3 transition',
                              selected
                                ? 'border-emerald-400 bg-emerald-50/70'
                                : 'border-brand-border hover:border-brand-border',
                            )}
                          >
                            <input
                              type="radio"
                              name="award-proposal"
                              className="mt-1"
                              checked={selected}
                              onChange={() => setSelectedAwardId(p.id)}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="font-semibold text-foreground">
                                  {p.vendorName}
                                </p>
                                <span className="text-xs capitalize text-brand-muted">
                                  {p.workflowStatus.replace(/_/g, ' ')}
                                </span>
                              </div>
                              <ul className="mt-1.5 space-y-0.5 text-xs text-brand-ink/70">
                                {p.approvalSteps.map((s) => (
                                  <li key={s.id}>
                                    {s.role}
                                    {s.recommendation
                                      ? ` — ${recommendationLabel(s.recommendation)}`
                                      : ` — ${s.status.replace(/_/g, ' ')}`}
                                  </li>
                                ))}
                              </ul>
                              <p className="mt-1.5 text-xs text-brand-muted">
                                {money(p.value, p.currency)}
                                {p.scores
                                  ? ` · Score ${finalScore(p)} / 5`
                                  : ''}
                              </p>
                            </div>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </Modal.Body>
              <Modal.Footer>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => awardModal.close()}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="success"
                  disabled={!selectedAwardId}
                  onClick={() => {
                    if (!selectedAwardId) return;
                    dispatch({ type: 'award', proposalId: selectedAwardId });
                    awardModal.close();
                    setSelectedAwardId(null);
                    toastSuccess('Proposal awarded');
                  }}
                >
                  Save
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </div>
  );
}
