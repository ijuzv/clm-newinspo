/**
 * Ask AI proposal status vocabulary — single source for tool schema, packaging, prompt.
 * SQL match is exact (= / IN), case-insensitive. Synonyms → model maps via meanings (no LIKE).
 * cancelled: add when proposal enum lands (lowercase, same as RFP).
 */

export const PROPOSAL_ASK_AI_PROPOSAL_STATUS = [
  'submitted',
  'open',
  'under review',
  'need_clarification',
  'selected',
  'rejected',
  'withdrawn',
  'declined',
] as const;

export const PROPOSAL_ASK_AI_INVITATION_STATUS = [
  'invited',
  'viewed',
  'expired',
  'responded',
] as const;

export const PROPOSAL_ASK_AI_EVALUATION_STATUS = [
  'completed',
  'skipped',
] as const;

export const PROPOSAL_ASK_AI_APPROVAL_STATUS = [
  'pending',
  'approved',
  'upcoming',
] as const;

export type ProposalAskAiProposalStatus =
  (typeof PROPOSAL_ASK_AI_PROPOSAL_STATUS)[number];
export type ProposalAskAiInvitationStatus =
  (typeof PROPOSAL_ASK_AI_INVITATION_STATUS)[number];
export type ProposalAskAiEvaluationStatus =
  (typeof PROPOSAL_ASK_AI_EVALUATION_STATUS)[number];
export type ProposalAskAiApprovalStatus =
  (typeof PROPOSAL_ASK_AI_APPROVAL_STATUS)[number];

const PROPOSAL = new Set<string>(PROPOSAL_ASK_AI_PROPOSAL_STATUS);
const INVITATION = new Set<string>(PROPOSAL_ASK_AI_INVITATION_STATUS);
const EVALUATION = new Set<string>(PROPOSAL_ASK_AI_EVALUATION_STATUS);
const APPROVAL = new Set<string>(PROPOSAL_ASK_AI_APPROVAL_STATUS);

export function canonicalizeAskAiStatus(
  raw: string | null | undefined,
): string | null {
  const s = raw?.trim().toLowerCase();
  if (!s) return null;
  if (s === 'need clarification' || s === 'needs clarification') {
    return 'need_clarification';
  }
  return s;
}

/** Keep only Ask AI–allowed proposalStatus; else omit (hide unused enums from the model). */
export function visibleProposalStatus(
  raw: string | null | undefined,
): string | null {
  const s = canonicalizeAskAiStatus(raw);
  return s && PROPOSAL.has(s) ? s : null;
}

export function visibleInvitationStatus(
  raw: string | null | undefined,
): string | null {
  const s = canonicalizeAskAiStatus(raw);
  return s && INVITATION.has(s) ? s : null;
}

export function visibleEvaluationStatus(
  raw: string | null | undefined,
): string | null {
  const s = canonicalizeAskAiStatus(raw);
  return s && EVALUATION.has(s) ? s : null;
}

export function visibleApprovalStatus(
  raw: string | null | undefined,
): string | null {
  const s = canonicalizeAskAiStatus(raw);
  return s && APPROVAL.has(s) ? s : null;
}

/** Parse tool/DTO status: one value or comma-separated / array → lowercase list. */
export function parseAskAiStatusList(
  raw: unknown,
  allowed: ReadonlySet<string>,
): string[] {
  const parts = Array.isArray(raw)
    ? raw.map((v) => String(v))
    : String(raw ?? '')
        .split(',')
        .map((s) => s.trim());
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const s = canonicalizeAskAiStatus(part);
    if (!s || !allowed.has(s) || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
}

export const PROPOSAL_STATUS_FILTER_SET = PROPOSAL;
export const INVITATION_STATUS_FILTER_SET = INVITATION;
export const EVALUATION_STATUS_FILTER_SET = EVALUATION;
export const APPROVAL_STATUS_FILTER_SET = APPROVAL;

/**
 * Invitation funnel: invited → viewed → responded (expired separate).
 * "Viewed by vendor" OR cascade only — not for "invited ever" (no filter).
 */
export const INVITATION_CASCADE_VIEWED = ['viewed', 'responded'] as const;

/** Display order for invitation status sections. */
export const INVITATION_STATUS_SECTION_ORDER = [
  'invited',
  'viewed',
  'responded',
  'expired',
] as const;

/** Display order for completed-proposal sections. */
export const PROPOSAL_COMPLETED_SECTION_ORDER = [
  'selected',
  'rejected',
] as const;

export type ProposalStatusBreakdown = 'invitationStatus' | 'proposalStatus';

/**
 * When to section list/count prose by status.
 * - invitation: tool statusBreakdown=invitation, or viewed-by cascade (multi invitationStatus)
 * - proposal: tool statusBreakdown=proposal, or multi proposalStatus (completed)
 */
export function resolveProposalStatusBreakdown(input: {
  statusBreakdown?: 'invitation' | 'proposal' | 'auto' | 'none' | null;
  invitationStatus?: unknown;
  proposalStatus?: unknown;
}): ProposalStatusBreakdown | null {
  const mode = input.statusBreakdown ?? 'auto';
  if (mode === 'none') return null;
  if (mode === 'invitation') return 'invitationStatus';
  if (mode === 'proposal') return 'proposalStatus';
  const inv = parseAskAiStatusList(
    input.invitationStatus,
    INVITATION_STATUS_FILTER_SET,
  );
  if (inv.length >= 2) return 'invitationStatus';
  const prop = parseAskAiStatusList(
    input.proposalStatus,
    PROPOSAL_STATUS_FILTER_SET,
  );
  if (prop.length >= 2) return 'proposalStatus';
  return null;
}

/** Prompt block — one mapping path per column; meanings replace synonym hardcodes. */
export function proposalAskAiStatusPromptBlock(sessionEmail?: string): string {
  const emailLine = sessionEmail?.trim()
    ? `Signed-in user email (only value allowed for "me" as approver): ${sessionEmail.trim()}
- Final approver me → isFinalApprover=true + proposalEvaluationApproverEmail=<that exact email> (never invent; never roleName; never approverIsMe)
- Current / waiting on me → isCurrentApprover=true + proposalEvaluationApproverEmail=<that exact email>`
    : `- Final/current approver me → isFinalApprover or isCurrentApprover + proposalEvaluationApproverEmail from Signed-in user email in context (never invent email; never roleName)`;

  return `Status filters (use ONLY these exact values; case-insensitive; SQL is exact = / IN — never invent enums; map user wording via meanings below):
- proposalStatus: submitted | open | under review | need_clarification | selected | rejected | withdrawn | declined
  - submitted = proposal submitted by vendor
  - open = after invitation start, before evaluation end, while vendors are submitting
  - under review = proposal under review
  - need_clarification = approver asked the vendor for clarification
  - selected = awarded / selected
  - rejected = not selected after award decision
  - withdrawn = vendor withdrew
  - declined = vendor declined
  - "submitted proposals" → proposalStatus=submitted
  - "under review" → proposalStatus=under review
  - "clarification pending" / pending clarification / unanswered clarification → proposalStatus=need_clarification AND openClarificationCountMin=1 (open unanswered clarifications > 0). Do not ask for a proposal code.
  - "completed" / "done" / "over" (proposal finished) → proposalStatus=[selected, rejected] + statusBreakdown=proposal (or auto). NOT evaluationStatus.
- invitationStatus: invited | viewed | expired | responded
  - Funnel: invited → viewed → responded. expired only when user says expired.
  - "invited" / how many invited / vendors invited (ever) → OMIT invitationStatus (all proposals; invitation≈proposal) + statusBreakdown=invitation
  - "viewed by vendor" / how many viewed → invitationStatus=[viewed, responded] (NOT viewed alone) + statusBreakdown=invitation (or auto)
  - EXACT current status only: "in invited", "in viewed", "which are invited" → that single invitationStatus
  - expired → invitationStatus=expired only
  - Vendor declined → proposalStatus=declined (not invitationStatus)
- evaluationStatus: completed | skipped
  - completed = recommend / not-recommend step done ONLY (NOT full level done; NOT proposal completed)
  - skipped = evaluation skipped
- approvalStatus: pending | approved | upcoming
  - pending = workflow/approval level waiting (not yet approved) — use when user means stuck/waiting/on-hold in approval
  - approved = that workflow level approved (level evaluation done)
  - upcoming = level not reached yet
  - "pending proposals" → approvalStatus=pending
- Synonyms: map to closest exact value from meanings above. If close → use it; if user word is not a status name, say so briefly when answering (e.g. no status named X; showing Y). If no clear match → ask a short clarification (do not invent a status).
- Level combo: recommend only → evaluationStatus=completed + approvalStatus=pending; level fully done → approvalStatus=approved
${emailLine}
- Workflow for a proposal code → getProposalDetail focus=workflow`;
}
