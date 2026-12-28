/**
 * Ask AI contract status vocabulary. SQL match is exact (= / IN), case-insensitive.
 * Synonyms are prompt meanings — no keyword tables in Nest.
 */

export const CONTRACT_ASK_AI_FORM_STATUS = [
  'draft',
  'submitted',
  'pending',
  'rejected',
  'referback',
  'esign-initiated',
  'completed',
  'executed',
] as const;

export const CONTRACT_ASK_AI_WORKFLOW_STATUS = [
  'pending',
  'upcoming',
  'approved',
  'rejected',
  'referback',
  'esign-initiated',
] as const;

export const CONTRACT_ASK_AI_REPOSITORY_STATUS = [
  'active',
  'upcoming',
  'expired',
  'suspended',
  'renewal',
  'amended',
] as const;

export const FORM_STATUS_FILTER_SET = new Set<string>(CONTRACT_ASK_AI_FORM_STATUS);
export const WORKFLOW_STATUS_FILTER_SET = new Set<string>(CONTRACT_ASK_AI_WORKFLOW_STATUS);
export const REPOSITORY_STATUS_FILTER_SET = new Set<string>(CONTRACT_ASK_AI_REPOSITORY_STATUS);

export function canonicalizeAskAiStatus(raw: string | null | undefined): string | null {
  const s = raw?.trim().toLowerCase();
  return s || null;
}

function visible(raw: string | null | undefined, allowed: ReadonlySet<string>): string | null {
  const s = canonicalizeAskAiStatus(raw);
  return s && allowed.has(s) ? s : null;
}

export function visibleFormSubmissionStatus(raw: string | null | undefined): string | null {
  return visible(raw, FORM_STATUS_FILTER_SET);
}

export function visibleWorkflowStatus(raw: string | null | undefined): string | null {
  return visible(raw, WORKFLOW_STATUS_FILTER_SET);
}

export function visibleRepositoryStatus(raw: string | null | undefined): string | null {
  return visible(raw, REPOSITORY_STATUS_FILTER_SET);
}

/** One value or comma-separated / array → lowercase allowlisted list. */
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

const STATUS_FIELDS = {
  formSubmissionStatus: FORM_STATUS_FILTER_SET,
  workflowStatus: WORKFLOW_STATUS_FILTER_SET,
  contractRepositoryStatus: REPOSITORY_STATUS_FILTER_SET,
  parentContractStatus: REPOSITORY_STATUS_FILTER_SET,
} as const;

function statusTokens(raw: unknown): string[] {
  const parts = Array.isArray(raw) ? raw.map((value) => String(value)) : String(raw ?? '').split(',');
  return parts.map((part) => part.trim()).filter(Boolean);
}

/**
 * Status words the tool received that are not stored values.
 * blocked = a status field had only unknown words, so the query must not run.
 */
export function askAiUnknownStatuses(input: Record<string, unknown>): {
  blocked: string[];
  dropped: string[];
} {
  const blocked: string[] = [];
  const dropped: string[] = [];
  for (const [key, allowed] of Object.entries(STATUS_FIELDS)) {
    if (input[key] == null || input[key] === '') continue;
    const tokens = statusTokens(input[key]);
    if (!tokens.length) continue;
    const unknown = tokens.filter((token) => !allowed.has(token.toLowerCase()));
    const known = tokens.length - unknown.length;
    if (!unknown.length) continue;
    if (known === 0) blocked.push(...unknown);
    else dropped.push(...unknown);
  }
  return { blocked, dropped };
}

export function askAiUnknownStatusProse(names: string[], showing = 'no results'): string {
  const label = [...new Set(names.map((name) => name.trim()).filter(Boolean))].join(', ');
  return `There is no status named ${label}; showing ${showing}.`;
}

export function contractAskAiStatusPromptBlock(): string {
  return `Status filters (use ONLY these exact values; case-insensitive; SQL is exact = / IN — never invent enums; map user wording via meanings below):
- formSubmissionStatus: draft | submitted | pending | rejected | referback | esign-initiated | completed | executed
  - draft = the form is in draft
  - submitted = the form is submitted
  - pending = contract approval is in progress
  - rejected = an approver rejected it, so the contract lifecycle status is rejected
  - referback = an approver asked for clarification
  - esign-initiated = an approver started e-sign
  - completed = no counterparty sign is required
  - executed = counterparty sign is required and the sign is completed
- workflowStatus: pending | upcoming | approved | rejected | referback | esign-initiated
  - pending = this level is pending or waiting
  - upcoming = a future level
  - approved = this level of approval is approved
  - rejected = this level is rejected, so the form submission status is also rejected
  - referback = this level asked for clarification
  - esign-initiated = e-sign was initiated by this approver
- contractRepositoryStatus and parentContractStatus: active | expired | renewal | amended | upcoming | suspended
  - active = active or available contracts
  - expired = expired contracts
  - renewal = renewed contracts
  - amended = amended contracts
  - upcoming = upcoming or future contracts
  - suspended = suspended contracts
  - There is no cancelled or closed repository status
- Synonyms: map to the closest exact value from the meanings above, then call queryContracts with that value. When the user's word is not the stored status, say so in the answer (no status named X; showing Y). Do not ask which status when the mapping below is clear.
- "pending approval" / "in progress" / "in approval" → formSubmissionStatus "pending". Say there is no status named pending approval; showing pending.
- "e-sign initiated" / "ensign initiated" / "in the e-sign list" → formSubmissionStatus "esign-initiated", or tabTypes ["esignInitiated"] when they name the e-sign list.
- "has e-sign in the workflow" / "e-sign required" / "esign in their workflow" → esign true. Do not set workflowStatus or formSubmissionStatus for that.
- "active" / "expired" / "suspended" / "renewal" / "amended" / a contract that is "upcoming" in the repository → contractRepositoryStatus. Do not put those on formSubmissionStatus.
- "waiting for my approval" → tabTypes ["pendingApproval"] only. Do not also set isCurrentApprover.
- "waiting for role X" → isCurrentApprover true and roleName X. An upcoming level does not match.
- "role X is the final approver" → isFinalApprover true and roleName X.
- "approved by a delegate" → isDelegated true and workflowStatus approved. isDelegated means that level was completed by a delegate. levelDelegationApproval only means the level allows delegation.
- "recent" / "latest" contracts, with no other filter → queryContracts mode=list and no date filter. Rows are already newest first. Do not ask how far back.
- Several statuses in one ask → pass them as an array (IN).
- A word that is not in the lists above and is not a synonym above: do not call queryContracts. Reply with one sentence that there is no status named that word, then only the exact values from the matching list (request, workflow, or repository). Stop. Do not ask a follow-up and do not name any status that is not in those lists.`;
}
