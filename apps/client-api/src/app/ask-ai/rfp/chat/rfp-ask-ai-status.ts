/**
 * Ask AI RFP status vocabulary. SQL match is exact (= / IN), case-insensitive.
 * Synonyms are prompt meanings — no keyword tables in Nest.
 */

export const RFP_ASK_AI_STATUS = [
  'draft',
  'pending approval',
  'published',
  'open',
  'under evaluation',
  'no proposals received',
  'awarded',
  'cancelled',
  'rejected',
  'referback',
] as const;

export const RFP_ASK_AI_LEVEL_STATUS = ['pending', 'approved', 'upcoming'] as const;

export const RFP_STATUS_FILTER_SET = new Set<string>(RFP_ASK_AI_STATUS);
export const RFP_LEVEL_STATUS_FILTER_SET = new Set<string>(RFP_ASK_AI_LEVEL_STATUS);

export function canonicalizeAskAiStatus(raw: string | null | undefined): string | null {
  const s = raw?.trim().toLowerCase();
  if (!s) return null;
  if (s === 'refer back' || s === 'refer_back') return 'referback';
  return s;
}

export function visibleRfpStatus(raw: string | null | undefined): string | null {
  const s = canonicalizeAskAiStatus(raw);
  return s && RFP_STATUS_FILTER_SET.has(s) ? s : null;
}

export function visibleRfpLevelStatus(raw: string | null | undefined): string | null {
  const s = canonicalizeAskAiStatus(raw);
  return s && RFP_LEVEL_STATUS_FILTER_SET.has(s) ? s : null;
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

export function rfpAskAiStatusPromptBlock(): string {
  return `Status filters (use ONLY these exact values; case-insensitive; SQL is exact = / IN — never invent enums; map user wording via meanings below):
- rfpStatus: draft | pending approval | published | open | under evaluation | no proposals received | awarded | cancelled | rejected | referback
  - draft = rfp form that is in draft state
  - pending approval = rfp workflow/approval is in progress/pending
  - published = once rfp workflow approval is completed then the status will moved to published then it will moved to open in few sec
  - open = rfp workflow approval is completed / once rfp is published then status will move to open — until vendor invitation start date begun and also during vendor submit the form and until proposal evaluation start date begun
  - under evaluation = when proposal approval is in pending
  - no proposals received = when no proposal is submitted for that rfp
  - awarded = when any of the proposal of that rfp is selected/awarded
  - cancelled = when the rfp itself is cancelled
  - rejected = proposal/RFP was rejected at this RFP-level status (exact value rejected)
  - referback = an approver sent it back to the previous approver (exact value referback; "refer back" → referback)
- workflowLevelStatus: pending | approved | upcoming
  - pending = this approval level is waiting
  - approved = this approval level is done
  - upcoming = this approval level is not reached yet
- Synonyms: map to the closest exact value from the meanings above, then call queryRfps with that rfpStatus. Say briefly when the user's word is not the status name (e.g. no status named X; showing Y). Do not ask which status when the mapping below is clear.
- "in progress" / "inprogress" / "in-progress" → rfpStatus "pending approval" only. That is the RFP approval workflow still in progress. Do not include "under evaluation" and do not ask. "under evaluation" is only when the user says proposal evaluation is in progress.
- A follow-up that only names a status ("pending approval") confirms the RFP status. Call queryRfps with that rfpStatus. Do not switch to contracts.
- Several statuses in one ask → pass them as an array (IN), not LIKE.`;
}
