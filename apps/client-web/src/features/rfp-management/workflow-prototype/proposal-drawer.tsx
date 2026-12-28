import { useState } from 'react';
import { Modal, useOverlayState } from '@heroui/react';
import { Button } from '../../form-builder/ui/button.js';
import { ContractSideDrawer } from '../../contract-management/components/contract-side-drawer.js';
import { toastSuccess } from '../../user-management/components/shared/toast-feedback.js';
import { umTextareaClass } from '../../user-management/components/shared/um-styles.js';
import {
  DetailItem,
  ProcurementSegment,
} from '../components/procurement-ui.js';
import { recommendationLabel } from './approval-timeline.js';
import { money, useWorkflowWire } from './state.js';
import type { WireProposal } from './types.js';
import { WireWorkflowStrip } from './wire-workflow-strip.js';

type ActionKind = 'recommend' | 'not_recommend' | 'clarify';

function statusLabel(p: WireProposal) {
  return p.workflowStatus.replace(/_/g, ' ');
}

export function ProposalDrawer() {
  const { state, dispatch } = useWorkflowWire();
  const proposal = state.proposals.find(
    (p) => p.id === state.selectedProposalId,
  );
  const [actionKind, setActionKind] = useState<ActionKind | null>(null);
  const [note, setNote] = useState('');
  const actionModal = useOverlayState();

  if (!proposal) return null;

  const d = proposal.detail;
  const clarifications = state.clarifications.filter(
    (c) => c.proposalId === proposal.id,
  );
  const currentStep = proposal.approvalSteps.find(
    (s) =>
      s.status === 'pending' || s.status === 'waiting_clarification',
  );

  function openAction(kind: ActionKind) {
    setActionKind(kind);
    setNote('');
    actionModal.open();
  }

  return (
    <>
      <ContractSideDrawer
        open={!!state.selectedProposalId}
        size="xl"
        title={d?.proposalCode ?? proposal.vendorName}
        headerActions={
          <>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="cursor-pointer gap-1.5 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              onClick={() => openAction('recommend')}
            >
              Recommend
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="cursor-pointer gap-1.5 bg-red-50 text-red-800 hover:bg-red-100"
              onClick={() => openAction('not_recommend')}
            >
              Not recommend
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="cursor-pointer gap-1.5 bg-amber-50 text-amber-900 hover:bg-amber-100"
              onClick={() => openAction('clarify')}
            >
              Ask clarification
            </Button>
          </>
        }
        description={
          proposal.received
            ? `${d?.proposalTitle ?? proposal.vendorName} · ${money(proposal.value, proposal.currency)}`
            : 'Proposal not submitted'
        }
        onClose={() => dispatch({ type: 'select_proposal', id: null })}
      >
        <div className="space-y-4">
          {proposal.approvalSteps.length > 0 ? (
            <WireWorkflowStrip
              title="Approval progress"
              currentId={currentStep?.id}
              levels={proposal.approvalSteps.map((s) => ({
                id: s.id,
                roleName: `L${s.level} · ${s.role}`,
                status: s.status,
                detail: [
                  recommendationLabel(s.recommendation),
                  s.comment,
                ]
                  .filter(Boolean)
                  .join(' · '),
              }))}
            />
          ) : proposal.received ? (
            <p className="text-sm text-brand-ink/50">No approval started</p>
          ) : null}

          {!proposal.received || !d ? (
            <p className="text-sm text-brand-ink/60">
              {proposal.vendorName} has not submitted a proposal yet.
            </p>
          ) : (
            <>
              <ProcurementSegment title="Proposal header" accent="sky">
                <div className="grid gap-3 sm:grid-cols-2">
                  <DetailItem label="Proposal ID" value={d.proposalCode} />
                  <DetailItem label="Proposal Title" value={d.proposalTitle} />
                  <DetailItem label="Client" value={d.client} />
                  <DetailItem
                    label="Client Industry"
                    value={d.clientIndustry}
                  />
                  <DetailItem label="Proposal Type" value={d.proposalType} />
                  <DetailItem
                    label="RFP Reference"
                    value={state.rfp.reference}
                  />
                  <DetailItem
                    label="Submission Deadline"
                    value={state.rfp.submissionDeadline}
                  />
                  <DetailItem
                    label="Proposal Status"
                    value={statusLabel(proposal)}
                  />
                  <DetailItem
                    label="Estimated Contract Value"
                    value={money(d.year1Total, proposal.currency)}
                  />
                  <DetailItem
                    label="Contract Duration"
                    value={d.contractDuration}
                  />
                  <DetailItem
                    label="Proposal Owner"
                    value={d.proposalOwner}
                  />
                  <DetailItem
                    label="Sales Account Manager"
                    value={d.salesAccountManager}
                  />
                  <DetailItem
                    label="Technical Lead"
                    value={d.technicalLead}
                  />
                  <DetailItem
                    label="Submission Date"
                    value={d.submissionDate}
                  />
                  <DetailItem
                    label="Evaluation Method"
                    value={d.evaluationMethod}
                  />
                  <DetailItem
                    label="Commercial Weight"
                    value={d.commercialWeight}
                  />
                  <DetailItem
                    label="Technical Weight"
                    value={d.technicalWeight}
                  />
                  <DetailItem
                    label="Delivery Weight"
                    value={d.deliveryWeight}
                  />
                  <DetailItem
                    label="Attachments"
                    value={`${proposal.attachmentCount} Files`}
                  />
                </div>
              </ProcurementSegment>

              <ProcurementSegment title="Executive summary" accent="slate">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-brand-ink/80">
                  {d.executiveSummary}
                </p>
              </ProcurementSegment>

              <ProcurementSegment title="Proposed solution" accent="sky">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-brand-ink/80">
                  {d.proposedSolution}
                </p>
              </ProcurementSegment>

              <ProcurementSegment title="Commercial proposal" accent="amber">
                <div className="clm-scroll-table max-h-full rounded-xl border border-brand-border">
                  <table className="text-sm">
                    <thead>
                      <tr className="border-b border-brand-border bg-brand-hover/80 text-[0.6875rem] uppercase tracking-[0.06em] text-brand-ink/55">
                        <th className="px-3 py-2 text-start">Component</th>
                        <th className="px-3 py-2 text-end">
                          Amount ({proposal.currency})
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.commercialLines.map((line) => (
                        <tr
                          key={line.component}
                          className="border-b border-brand-border"
                        >
                          <td className="px-3 py-2">{line.component}</td>
                          <td className="px-3 py-2 text-end tabular-nums">
                            {money(line.amount, proposal.currency)}
                          </td>
                        </tr>
                      ))}
                      <tr className="border-b border-brand-border font-medium">
                        <td className="px-3 py-2">Implementation Total</td>
                        <td className="px-3 py-2 text-end tabular-nums">
                          {money(d.implementationTotal, proposal.currency)}
                        </td>
                      </tr>
                      <tr className="border-b border-brand-border">
                        <td className="px-3 py-2">
                          Annual Platform Subscription
                        </td>
                        <td className="px-3 py-2 text-end tabular-nums">
                          {money(d.annualSubscription, proposal.currency)}
                        </td>
                      </tr>
                      <tr className="font-semibold">
                        <td className="px-3 py-2">Year 1 Total</td>
                        <td className="px-3 py-2 text-end tabular-nums">
                          {money(d.year1Total, proposal.currency)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </ProcurementSegment>

              <ProcurementSegment title="Evaluation summary" accent="violet">
                <div className="clm-scroll-table max-h-full rounded-xl border border-brand-border">
                  <table className="text-sm">
                    <thead>
                      <tr className="border-b border-brand-border bg-brand-hover/80 text-[0.6875rem] uppercase tracking-[0.06em] text-brand-ink/55">
                        <th className="px-3 py-2 text-start">
                          Evaluation Area
                        </th>
                        <th className="px-3 py-2 text-end">Weight</th>
                        <th className="px-3 py-2 text-end">Score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.evaluationRows.map((row) => (
                        <tr
                          key={row.area}
                          className="border-b border-brand-border"
                        >
                          <td className="px-3 py-2">{row.area}</td>
                          <td className="px-3 py-2 text-end">{row.weight}</td>
                          <td className="px-3 py-2 text-end tabular-nums">
                            {row.score}
                          </td>
                        </tr>
                      ))}
                      <tr className="font-semibold">
                        <td className="px-3 py-2">Overall Weighted Score</td>
                        <td className="px-3 py-2 text-end">100%</td>
                        <td className="px-3 py-2 text-end tabular-nums">
                          {d.overallWeightedScore}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </ProcurementSegment>

              <ProcurementSegment title="Proposal team" accent="emerald">
                <ul className="space-y-1.5 text-sm">
                  {d.team.map((m) => (
                    <li key={m.role}>
                      <span className="text-brand-ink/55">{m.role}: </span>
                      <span className="font-medium">{m.name}</span>
                    </li>
                  ))}
                </ul>
              </ProcurementSegment>

              <ProcurementSegment
                title="Key risks / assumptions"
                accent="amber"
              >
                <ul className="list-disc space-y-1.5 ps-5 text-sm text-brand-ink/80">
                  {d.risks.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </ProcurementSegment>

              <ProcurementSegment title="Clarifications" accent="sky">
                <ul className="space-y-3">
                  {clarifications.length === 0 ? (
                    <li className="text-sm text-brand-ink/50">None</li>
                  ) : (
                    clarifications.map((c) => (
                      <li
                        key={c.id}
                        className="rounded-lg border border-brand-border px-3 py-2 text-sm"
                      >
                        <p className="font-medium">{c.askedBy}</p>
                        <p className="mt-1">{c.question}</p>
                        {c.answer ? (
                          <p className="mt-2 border-t border-brand-border pt-2">
                            <span className="font-medium">Vendor: </span>
                            {c.answer}
                          </p>
                        ) : (
                          <p className="mt-2 text-amber-800">
                            Waiting for Vendor
                          </p>
                        )}
                        <p className="mt-1 text-xs uppercase text-brand-ink/50">
                          {c.status === 'answered' ? 'Answered' : 'Open'}
                        </p>
                      </li>
                    ))
                  )}
                </ul>
              </ProcurementSegment>
            </>
          )}
        </div>
      </ContractSideDrawer>

      <Modal state={actionModal}>
        <Modal.Backdrop>
          <Modal.Container size="md">
            <Modal.Dialog>
              <Modal.Header>
                <Modal.Heading>
                  {actionKind === 'recommend'
                    ? 'Recommend proposal'
                    : actionKind === 'not_recommend'
                      ? 'Not recommend proposal'
                      : 'Ask clarification'}
                </Modal.Heading>
              </Modal.Header>
              <Modal.Body className="space-y-2">
                <p className="text-sm text-brand-ink/70">
                  {proposal.vendorName} · {statusLabel(proposal)}
                </p>
                <label className="block text-xs font-medium text-brand-ink/60">
                  {actionKind === 'clarify' ? 'Question' : 'Comment'}
                </label>
                <textarea
                  className={umTextareaClass}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    actionKind === 'clarify'
                      ? 'Clarification question…'
                      : 'Comment / recommendation notes…'
                  }
                />
              </Modal.Body>
              <Modal.Footer>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => actionModal.close()}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={actionKind === 'clarify' && !note.trim()}
                  onClick={() => {
                    if (!actionKind) return;
                    if (actionKind === 'clarify') {
                      dispatch({
                        type: 'request_clarification',
                        proposalId: proposal.id,
                        question: note.trim(),
                      });
                      toastSuccess('Clarification requested');
                    } else {
                      dispatch({
                        type: 'submit_recommendation',
                        proposalId: proposal.id,
                        recommendation:
                          actionKind === 'recommend'
                            ? 'recommended'
                            : 'not_recommended',
                        comment: note.trim(),
                      });
                      toastSuccess(
                        actionKind === 'recommend'
                          ? 'Recommended'
                          : 'Marked not recommended',
                      );
                    }
                    actionModal.close();
                    setNote('');
                    setActionKind(null);
                  }}
                >
                  Submit
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </>
  );
}
