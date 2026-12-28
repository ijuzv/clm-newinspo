import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Modal, useOverlayState } from '@heroui/react';
import { Button } from '../../form-builder/ui/button.js';
import { cn } from '../../form-builder/lib/utils.js';
import { toastSuccess } from '../../user-management/components/shared/toast-feedback.js';
import { umTextareaClass } from '../../user-management/components/shared/um-styles.js';
import { ProposalDrawer } from './proposal-drawer.js';
import {
  activeApproverRole,
  APPROVER_ROLES,
  approvalProgress,
  evaluationGate,
  moneyShort,
  pendingProceedBlockers,
  useWorkflowWire,
} from './state.js';
import type { ApprovalStepStatus, WireProposal } from './types.js';
import {
  WireDetailHeader,
  WireDocumentsCard,
  WireOverviewCard,
  WireSectionCard,
} from './wire-layout.js';
import { WireWorkflowStrip } from './wire-workflow-strip.js';
import { WIRE_EVALUATION_RFP_ID } from './constants.js';

function clarifyLabel(
  proposalId: string,
  received: boolean,
  clarifications: { proposalId: string; status: string }[],
) {
  if (!received) return 'Not Submitted';
  const open = clarifications.some(
    (c) => c.proposalId === proposalId && c.status === 'open',
  );
  if (open) return 'Waiting';
  return 'None';
}

function rowTone(p: WireProposal) {
  if (!p.received || p.workflowStatus === 'not_submitted') {
    return 'bg-brand-hover/80 text-brand-ink/80';
  }
  if (p.workflowStatus === 'not_recommended') {
    return 'bg-red-50 text-red-950';
  }
  if (
    p.workflowStatus === 'recommended' ||
    p.workflowStatus === 'recommended_with_conditions'
  ) {
    return 'bg-emerald-50 text-emerald-950';
  }
  return 'bg-amber-50 text-amber-950';
}

function aggregateRoleStatus(
  proposals: WireProposal[],
  role: string,
  active: string | null,
): { status: ApprovalStepStatus; label: string } {
  const received = proposals.filter(
    (p) => p.received && p.approvalSteps.some((s) => s.role === role),
  );
  const steps = received
    .map((p) => p.approvalSteps.find((s) => s.role === role))
    .filter(Boolean);
  const total = steps.length;
  const done = steps.filter(
    (s) => s!.status === 'completed' || s!.status === 'force_continued',
  ).length;
  const anyClarify = steps.some((s) => s!.status === 'waiting_clarification');
  const anyPending = steps.some((s) => s!.status === 'pending');
  if (total === 0) {
    return { status: 'waiting', label: 'No proposals' };
  }
  if (done === total) {
    return { status: 'completed', label: `${done}/${total} done` };
  }
  if (role === active) {
    if (anyClarify) {
      return {
        status: 'waiting_clarification',
        label: `${done}/${total} · clarification`,
      };
    }
    return {
      status: 'pending',
      label: `${done}/${total} · current`,
    };
  }
  if (anyPending || anyClarify) {
    return {
      status: anyClarify ? 'waiting_clarification' : 'pending',
      label: `${done}/${total}`,
    };
  }
  return { status: 'waiting', label: `${done}/${total} waiting` };
}

function goToRfpEvaluation(navigate: ReturnType<typeof useNavigate>) {
  void navigate({
    to: '/proposals/evaluation/$rfpId',
    params: { rfpId: WIRE_EVALUATION_RFP_ID },
  });
}

export function ScreenProposals() {
  const { state, dispatch } = useWorkflowWire();
  const navigate = useNavigate();
  const received = state.proposals.filter((p) => p.received);
  const gate = evaluationGate(state);
  const { rfp } = state;
  const activeRole = activeApproverRole(state.proposals);
  const blockers = pendingProceedBlockers(state);
  const advanceModal = useOverlayState();
  const [advanceNote, setAdvanceNote] = useState('');

  const stripLevels = APPROVER_ROLES.map((role) => {
    const agg = aggregateRoleStatus(state.proposals, role, activeRole);
    return {
      id: role,
      roleName: role,
      status: agg.status,
      detail: agg.label,
    };
  });

  function runAdvance() {
    const role = activeApproverRole(state.proposals);
    dispatch({
      type: 'advance_approver_stage',
      comment: advanceNote.trim() || undefined,
    });
    advanceModal.close();
    setAdvanceNote('');
    if (!role) {
      toastSuccess('All approver stages complete — opened RFP Evaluation');
      goToRfpEvaluation(navigate);
      return;
    }
    toastSuccess(`Advanced past ${role}`);
  }

  function onAdvanceClick() {
    if (blockers.length > 0) {
      advanceModal.open();
      return;
    }
    runAdvance();
  }

  const actions = (
    <>
      <Button
        type="button"
        size="sm"
        variant="success"
        onClick={onAdvanceClick}
      >
        {activeRole
          ? `Advance stage (${activeRole})`
          : 'Advance to RFP Evaluation'}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={!gate.canProceed}
        onClick={() => {
          dispatch({ type: 'move_to_evaluation' });
          toastSuccess('Moved to RFP Evaluation');
          goToRfpEvaluation(navigate);
        }}
      >
        Move to RFP Evaluation →
      </Button>
    </>
  );

  return (
    <div className="space-y-2 pb-8">
      <WireDetailHeader actions={actions} />

      <WireWorkflowStrip
        title="Workflow"
        currentId={activeRole}
        levels={stripLevels}
      />

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <WireOverviewCard
          rfp={rfp}
          extra={[
            {
              label: 'Proposals received',
              value: `${received.length} / ${state.proposals.length}`,
            },
            {
              label: 'Vendors invited',
              value: rfp.vendors.map((v) => v.name).join(', '),
            },
          ]}
        />
        <WireDocumentsCard documents={rfp.documents} />
      </div>

      {!gate.canProceed && gate.reasons.length > 0 ? (
        <WireSectionCard title="Before moving to RFP Evaluation">
          <ul className="space-y-1 text-xs text-amber-900">
            {gate.reasons.map((r) => (
              <li key={r}>• {r}</li>
            ))}
          </ul>
        </WireSectionCard>
      ) : null}

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <WireSectionCard
          title="Proposals"
          description="Row colour = status · open a row for recommend / clarify"
        >
          <div className="clm-scroll-table max-h-full rounded-lg border border-brand-border">
            <table className="min-w-[24rem] text-start text-sm">
              <thead>
                <tr className="border-b border-brand-border bg-brand-hover/80 text-[0.6875rem] uppercase tracking-[0.06em] text-brand-muted">
                  <th className="px-3 py-2.5 text-start">Vendor</th>
                  <th className="px-3 py-2.5 text-end">Value</th>
                  <th className="px-3 py-2.5 text-start">Approval</th>
                  <th className="px-3 py-2.5 text-start">Status</th>
                </tr>
              </thead>
              <tbody>
                {state.proposals.map((p) => (
                  <tr
                    key={p.id}
                    className={cn(
                      'cursor-pointer border-b border-brand-border/80 last:border-0',
                      rowTone(p),
                    )}
                    onClick={() =>
                      dispatch({ type: 'select_proposal', id: p.id })
                    }
                  >
                    <td className="px-3 py-2.5">
                      <p className="font-medium">{p.vendorName}</p>
                      {p.detail ? (
                        <p className="font-mono text-[0.65rem] opacity-80">
                          {p.detail.proposalCode}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-end tabular-nums">
                      {moneyShort(p.value, p.currency)}
                    </td>
                    <td className="px-3 py-2.5">{approvalProgress(p)}</td>
                    <td className="px-3 py-2.5 capitalize">
                      {p.workflowStatus.replace(/_/g, ' ')}
                      <p className="text-[0.65rem] opacity-70">
                        {clarifyLabel(p.id, p.received, state.clarifications)}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[0.65rem] text-brand-muted">
            Green = recommended · Red = not recommended · Yellow = pending /
            clarification · Grey = not submitted
          </p>
        </WireSectionCard>

        <WireSectionCard title="Clarifications">
          {state.clarifications.length === 0 ? (
            <p className="text-sm text-brand-muted">No clarifications</p>
          ) : (
            <ul className="space-y-3">
              {state.clarifications.map((c) => {
                const vendor =
                  state.proposals.find((p) => p.id === c.proposalId)
                    ?.vendorName ?? '';
                return (
                  <li
                    key={c.id}
                    className="rounded-lg border border-brand-border px-3 py-2.5 text-sm"
                  >
                    <p className="font-semibold">{vendor}</p>
                    <p className="mt-1 text-xs text-brand-muted">{c.askedBy}</p>
                    <p className="mt-1">{c.question}</p>
                    {c.answer ? (
                      <p className="mt-2 border-t border-brand-border pt-2 text-brand-ink/80">
                        <span className="font-medium">Vendor: </span>
                        {c.answer}
                      </p>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <p className="w-full text-amber-800">
                          Waiting for vendor
                        </p>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            dispatch({
                              type: 'answer_clarification',
                              clarificationId: c.id,
                              answer:
                                'Yes — we can complete within 8–10 weeks (mock vendor reply).',
                            });
                            toastSuccess(`Vendor answered · ${vendor}`);
                          }}
                        >
                          Simulate answer
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            dispatch({
                              type: 'continue_without_clarification',
                              proposalId: c.proposalId,
                            });
                            toastSuccess('Continued without clarification');
                          }}
                        >
                          Continue without answer
                        </Button>
                      </div>
                    )}
                    {c.answer ? (
                      <p className="mt-1 text-xs uppercase tracking-wide text-brand-muted">
                        Answered
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </WireSectionCard>
      </div>

      <Modal state={advanceModal}>
        <Modal.Backdrop>
          <Modal.Container size="md">
            <Modal.Dialog>
              <Modal.Header>
                <Modal.Heading>Proceed with pending proposals?</Modal.Heading>
              </Modal.Header>
              <Modal.Body className="space-y-3">
                <p className="text-sm">
                  <strong>{blockers.length}</strong> proposal
                  {blockers.length === 1 ? ' is' : 's are'} pending (waiting for
                  clarification or not submitted). Do you want to proceed and
                  advance the approver stage?
                </p>
                <ul className="list-disc ps-5 text-sm text-brand-ink/70">
                  {blockers.map((p) => (
                    <li key={p.id}>
                      {p.vendorName}
                      {!p.received
                        ? ' — not submitted'
                        : ' — waiting / clarification'}
                    </li>
                  ))}
                </ul>
                <label className="block text-xs font-medium text-brand-muted">
                  Comment (optional)
                </label>
                <textarea
                  className={umTextareaClass}
                  value={advanceNote}
                  onChange={(e) => setAdvanceNote(e.target.value)}
                  placeholder="Reason for advancing…"
                />
              </Modal.Body>
              <Modal.Footer>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => advanceModal.close()}
                >
                  Cancel
                </Button>
                <Button size="sm" onClick={runAdvance}>
                  Proceed & advance stage
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      <ProposalDrawer />
    </div>
  );
}
