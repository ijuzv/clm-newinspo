import {
  createContext,
  useContext,
  useMemo,
  useReducer,
  type Dispatch,
  type ReactNode,
} from 'react';
import { createWireSeed } from './seed.js';
import type {
  Recommendation,
  WireProposal,
  WireScreen,
  WireState,
} from './types.js';

type Action =
  | { type: 'set_screen'; screen: WireScreen }
  | { type: 'approve_rfp' }
  | { type: 'select_proposal'; id: string | null }
  | {
      type: 'submit_recommendation';
      proposalId: string;
      recommendation: NonNullable<Recommendation>;
      comment: string;
    }
  | {
      type: 'request_clarification';
      proposalId: string;
      question: string;
    }
  | { type: 'answer_clarification'; clarificationId: string; answer: string }
  | { type: 'continue_without_clarification'; proposalId: string }
  | { type: 'advance_approver_stage'; comment?: string }
  | { type: 'move_to_evaluation' }
  | { type: 'award'; proposalId: string }
  | { type: 'reset' };

export const APPROVER_ROLES = [
  'Department Manager',
  'Finance',
  'Procurement',
] as const;

export type ApproverRole = (typeof APPROVER_ROLES)[number];

/** First approver role that is not fully complete across received proposals. */
export function activeApproverRole(
  proposals: WireProposal[],
): ApproverRole | null {
  for (const role of APPROVER_ROLES) {
    const received = proposals.filter(
      (p) => p.received && p.approvalSteps.some((s) => s.role === role),
    );
    if (received.length === 0) continue;
    const allDone = received.every((p) => {
      const step = p.approvalSteps.find((s) => s.role === role);
      return (
        step &&
        (step.status === 'completed' || step.status === 'force_continued')
      );
    });
    if (!allDone) return role;
  }
  return null;
}

function completeRoleStep(
  proposal: WireProposal,
  role: string,
  comment: string,
): WireProposal {
  if (!proposal.received || !proposal.approvalSteps.length) return proposal;
  const steps = [...proposal.approvalSteps];
  const idx = steps.findIndex((s) => s.role === role);
  if (idx < 0) return proposal;
  const step = steps[idx];
  if (step.status === 'completed' || step.status === 'force_continued') {
    return proposal;
  }
  const wasClarify = step.status === 'waiting_clarification';
  steps[idx] = {
    ...step,
    status: wasClarify ? 'force_continued' : 'completed',
    recommendation: step.recommendation ?? 'recommended',
    comment: comment || step.comment || `Stage advanced · ${role}`,
  };
  if (steps[idx + 1]?.status === 'waiting') {
    steps[idx + 1] = { ...steps[idx + 1], status: 'pending' };
  }
  const next = { ...proposal, approvalSteps: steps };
  return {
    ...next,
    workflowStatus: deriveWorkflowStatus(
      next,
      steps[idx].recommendation ?? 'recommended',
    ),
  };
}

function mapProposal(
  proposals: WireProposal[],
  id: string,
  fn: (p: WireProposal) => WireProposal,
) {
  return proposals.map((p) => (p.id === id ? fn(p) : p));
}

function deriveWorkflowStatus(
  p: WireProposal,
  lastRec: Recommendation,
): WireProposal['workflowStatus'] {
  if (!p.received) return 'not_submitted';
  const waitingClarify = p.approvalSteps.some(
    (s) => s.status === 'waiting_clarification',
  );
  if (waitingClarify) return 'clarification';
  const pending = p.approvalSteps.some((s) => s.status === 'pending');
  if (pending) return 'pending';
  if (lastRec === 'not_recommended') return 'not_recommended';
  if (lastRec === 'recommended_with_conditions') {
    return 'recommended_with_conditions';
  }
  const allDone = p.approvalSteps.every(
    (s) => s.status === 'completed' || s.status === 'force_continued',
  );
  if (allDone && p.approvalSteps.length > 0) return 'recommended';
  return 'pending';
}

function advancePendingStep(
  proposal: WireProposal,
  recommendation: NonNullable<Recommendation>,
  comment: string,
): WireProposal {
  const steps = [...proposal.approvalSteps];
  const idx = steps.findIndex((s) => s.status === 'pending');
  if (idx < 0) return proposal;
  steps[idx] = {
    ...steps[idx],
    status: 'completed',
    recommendation,
    comment: comment || steps[idx].comment,
  };
  if (steps[idx + 1]?.status === 'waiting') {
    steps[idx + 1] = { ...steps[idx + 1], status: 'pending' };
  }
  const next = { ...proposal, approvalSteps: steps, comment };
  return {
    ...next,
    workflowStatus: deriveWorkflowStatus(next, recommendation),
  };
}

function reducer(state: WireState, action: Action): WireState {
  switch (action.type) {
    case 'set_screen': {
      const rfpDone = state.rfpApprovalSteps.every(
        (s) => s.status === 'completed',
      );
      const stage = state.awardedProposalId
        ? 'awarded'
        : action.screen === 'approval'
          ? rfpDone
            ? 'vendor_response'
            : 'rfp_approval'
          : 'rfp_evaluation';
      return {
        ...state,
        screen: action.screen,
        selectedProposalId: null,
        stage,
      };
    }
    case 'approve_rfp':
      return {
        ...state,
        stage: 'proposal_evaluation',
        rfpApprovalSteps: state.rfpApprovalSteps.map((s) =>
          s.status === 'pending' || s.status === 'waiting'
            ? { ...s, status: 'completed' as const }
            : s,
        ),
      };
    case 'select_proposal':
      return { ...state, selectedProposalId: action.id };
    case 'submit_recommendation': {
      return {
        ...state,
        proposals: mapProposal(state.proposals, action.proposalId, (p) => {
          if (!p.received) {
            return {
              ...p,
              comment: action.comment,
              workflowStatus:
                action.recommendation === 'not_recommended'
                  ? 'not_recommended'
                  : action.recommendation === 'recommended_with_conditions'
                    ? 'recommended_with_conditions'
                    : 'pending',
            };
          }
          const clarifyIdx = p.approvalSteps.findIndex(
            (s) => s.status === 'waiting_clarification',
          );
          if (clarifyIdx >= 0) {
            const steps = [...p.approvalSteps];
            steps[clarifyIdx] = {
              ...steps[clarifyIdx],
              status: 'completed',
              recommendation: action.recommendation,
              comment: action.comment,
            };
            if (steps[clarifyIdx + 1]?.status === 'waiting') {
              steps[clarifyIdx + 1] = {
                ...steps[clarifyIdx + 1],
                status: 'pending',
              };
            }
            const next = { ...p, approvalSteps: steps, comment: action.comment };
            return {
              ...next,
              workflowStatus: deriveWorkflowStatus(
                next,
                action.recommendation,
              ),
            };
          }
          if (p.approvalSteps.some((s) => s.status === 'pending')) {
            return advancePendingStep(
              p,
              action.recommendation,
              action.comment,
            );
          }
          return {
            ...p,
            comment: action.comment,
            workflowStatus:
              action.recommendation === 'not_recommended'
                ? 'not_recommended'
                : action.recommendation === 'recommended_with_conditions'
                  ? 'recommended_with_conditions'
                  : 'recommended',
          };
        }),
        clarifications:
          action.recommendation !== 'recommended'
            ? state.clarifications
            : state.clarifications.map((c) =>
                c.proposalId === action.proposalId && c.status === 'open'
                  ? {
                      ...c,
                      status: 'answered' as const,
                      answer: `Closed by recommendation: ${action.comment || action.recommendation}`,
                    }
                  : c,
              ),
      };
    }
    case 'request_clarification': {
      const proposals = mapProposal(state.proposals, action.proposalId, (p) => {
        if (!p.received) {
          return { ...p, comment: action.question };
        }
        const hasPending = p.approvalSteps.some((s) => s.status === 'pending');
        const steps = hasPending
          ? p.approvalSteps.map((s) =>
              s.status === 'pending'
                ? {
                    ...s,
                    status: 'waiting_clarification' as const,
                    comment: action.question,
                  }
                : s,
            )
          : p.approvalSteps;
        return {
          ...p,
          approvalSteps: steps,
          workflowStatus: 'clarification' as const,
          comment: action.question,
        };
      });
      return {
        ...state,
        proposals,
        clarifications: [
          {
            id: `c-${Date.now()}`,
            proposalId: action.proposalId,
            askedBy: 'You',
            question: action.question,
            status: 'open',
          },
          ...state.clarifications,
        ],
      };
    }
    case 'answer_clarification': {
      const clar = state.clarifications.find(
        (c) => c.id === action.clarificationId,
      );
      if (!clar || clar.status !== 'open') return state;
      const clarifications = state.clarifications.map((c) =>
        c.id === action.clarificationId
          ? {
              ...c,
              status: 'answered' as const,
              answer: action.answer,
            }
          : c,
      );
      const stillOpen = clarifications.some(
        (c) => c.proposalId === clar.proposalId && c.status === 'open',
      );
      const proposals = mapProposal(state.proposals, clar.proposalId, (p) => {
        if (stillOpen) return p;
        const steps = p.approvalSteps.map((s) =>
          s.status === 'waiting_clarification'
            ? { ...s, status: 'pending' as const }
            : s,
        );
        const next = { ...p, approvalSteps: steps };
        return {
          ...next,
          workflowStatus: deriveWorkflowStatus(next, null),
        };
      });
      return { ...state, clarifications, proposals };
    }
    case 'continue_without_clarification': {
      const proposals = mapProposal(state.proposals, action.proposalId, (p) => {
        const steps = [...p.approvalSteps];
        const idx = steps.findIndex(
          (s) => s.status === 'waiting_clarification',
        );
        if (idx < 0) return p;
        steps[idx] = {
          ...steps[idx],
          status: 'force_continued',
          recommendation: 'recommended_with_conditions',
          comment: 'Continued without clarification',
        };
        if (steps[idx + 1]?.status === 'waiting') {
          steps[idx + 1] = { ...steps[idx + 1], status: 'pending' };
        }
        const next = { ...p, approvalSteps: steps };
        return {
          ...next,
          workflowStatus: deriveWorkflowStatus(
            next,
            'recommended_with_conditions',
          ),
        };
      });
      const clarifications = state.clarifications.map((c) =>
        c.proposalId === action.proposalId && c.status === 'open'
          ? {
              ...c,
              status: 'answered' as const,
              answer: 'Proceeded without vendor response (mock)',
            }
          : c,
      );
      return { ...state, proposals, clarifications };
    }
    case 'advance_approver_stage': {
      const role = activeApproverRole(state.proposals);
      if (!role) {
        return {
          ...state,
          forceEvaluationAck: true,
          screen: 'evaluation',
          stage: 'rfp_evaluation',
          selectedProposalId: null,
        };
      }
      const comment = action.comment ?? `Advanced approver stage · ${role}`;
      const proposals = state.proposals.map((p) =>
        completeRoleStep(p, role, comment),
      );
      const clarifications = state.clarifications.map((c) => {
        if (c.status !== 'open') return c;
        const p = proposals.find((x) => x.id === c.proposalId);
        const step = p?.approvalSteps.find((s) => s.role === role);
        if (
          step &&
          (step.status === 'completed' || step.status === 'force_continued')
        ) {
          return {
            ...c,
            status: 'answered' as const,
            answer: 'Closed when approver stage was advanced (mock)',
          };
        }
        return c;
      });
      return { ...state, proposals, clarifications };
    }
    case 'move_to_evaluation': {
      const gate = evaluationGate(state);
      if (!gate.canProceed) return state;
      return {
        ...state,
        screen: 'evaluation',
        stage: 'rfp_evaluation',
        selectedProposalId: null,
      };
    }
    case 'award':
      return {
        ...state,
        awardedProposalId: action.proposalId,
        stage: 'awarded',
        screen: 'evaluation',
      };
    case 'reset':
      return createWireSeed();
    default:
      return state;
  }
}

const Ctx = createContext<{
  state: WireState;
  dispatch: Dispatch<Action>;
} | null>(null);

export function WorkflowWireProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, createWireSeed);
  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWorkflowWire() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useWorkflowWire requires WorkflowWireProvider');
  return ctx;
}

export function money(n: number | null, currency = 'USD') {
  if (n == null) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function moneyShort(n: number | null, currency = 'USD') {
  if (n == null) return '—';
  if (n >= 10_000) {
    return `$${Math.round(n / 1000)}K`;
  }
  return money(n, currency);
}

export function finalScore(p: WireProposal): number | null {
  if (!p.scores) return null;
  const { technical, commercial, delivery, compliance } = p.scores;
  return (
    Math.round(((technical + commercial + delivery + compliance) / 4) * 100) /
    100
  );
}

export function approvalProgress(p: WireProposal) {
  if (!p.approvalSteps.length) return '—';
  const done = p.approvalSteps.filter(
    (s) =>
      s.status === 'completed' ||
      s.status === 'force_continued' ||
      s.status === 'waiting_clarification',
  ).length;
  return `${done} / ${p.approvalSteps.length}`;
}

/** Proposals waiting on clarification or not submitted — used before Advance stage. */
export function pendingProceedBlockers(state: WireState) {
  return state.proposals.filter((p) => {
    if (!p.received) return true;
    if (p.workflowStatus === 'clarification') return true;
    if (
      p.approvalSteps.some((s) => s.status === 'waiting_clarification')
    ) {
      return true;
    }
    return state.clarifications.some(
      (c) => c.proposalId === p.id && c.status === 'open',
    );
  });
}

export type EvaluationGate = {
  openClarifications: { id: string; vendor: string; question: string }[];
  incompleteApprovals: { id: string; vendor: string; reason: string }[];
  missingSubmissions: { id: string; vendor: string }[];
  hardBlock: boolean;
  softBlock: boolean;
  canProceed: boolean;
  reasons: string[];
};

/** Rules for moving Proposal Evaluation → RFP Evaluation. */
export function evaluationGate(state: WireState): EvaluationGate {
  const openClarifications = state.clarifications
    .filter((c) => c.status === 'open')
    .map((c) => ({
      id: c.id,
      vendor:
        state.proposals.find((p) => p.id === c.proposalId)?.vendorName ?? '—',
      question: c.question,
    }));

  const incompleteApprovals = state.proposals
    .filter((p) => p.received)
    .flatMap((p) => {
      const clarify = p.approvalSteps.some(
        (s) => s.status === 'waiting_clarification',
      );
      const pending = p.approvalSteps.some((s) => s.status === 'pending');
      if (!clarify && !pending) return [];
      return [
        {
          id: p.id,
          vendor: p.vendorName,
          reason: clarify
            ? 'Clarification required — waiting for vendor'
            : 'Approval stage pending',
        },
      ];
    });

  const missingSubmissions = state.proposals
    .filter((p) => !p.received)
    .map((p) => ({ id: p.id, vendor: p.vendorName }));

  const hardBlock =
    openClarifications.length > 0 || incompleteApprovals.length > 0;
  const softBlock = missingSubmissions.length > 0 && !state.forceEvaluationAck;
  const reasons: string[] = [];
  if (openClarifications.length) {
    reasons.push(
      `Clarification required (${openClarifications.length} open) — answer or continue without clarification first.`,
    );
  }
  if (incompleteApprovals.length) {
    reasons.push(
      `${incompleteApprovals.length} proposal(s) still have pending approval stages.`,
    );
  }
  if (softBlock) {
    reasons.push(
      `Not all proposals answered — ${missingSubmissions.length} vendor(s) did not submit.`,
    );
  }

  return {
    openClarifications,
    incompleteApprovals,
    missingSubmissions,
    hardBlock,
    softBlock,
    canProceed: !hardBlock && !softBlock,
    reasons,
  };
}
