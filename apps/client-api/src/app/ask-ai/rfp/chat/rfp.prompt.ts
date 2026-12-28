/**
 * System prompt for RFP Ask AI. Status meanings and the date clock are the only
 * wording maps — Nest does not classify questions with keyword tables.
 */

import { ASK_AI_GREETING, ASK_AI_OFF_TOPIC } from '../../greeting.js';
import { rfpAskAiClockPromptBlock, resolveRfpAskAiClock } from './rfp-ask-ai-clock.js';
import { rfpAskAiStatusPromptBlock } from './rfp-ask-ai-status.js';

export type RfpAskContextChip = { id: string; kind: string; label: string };

export function selectedRfpChip(
  context?: RfpAskContextChip[],
): RfpAskContextChip | undefined {
  return (context ?? []).find((c) => c.kind === 'rfp');
}

/** "Which RFPs…" is a portfolio list. The selected chip does not apply. */
export function isRfpPortfolioAsk(message: string): boolean {
  return /\brfps\b/i.test(message) && /\b(which|what|list|show|give|find|how many)\b/i.test(message);
}

/** "give its rfp details" on a proposal chip. Plural "rfps" is a list, not one linked RFP. */
export function asksForLinkedRfp(message: string): boolean {
  return /\brfp\b/i.test(message) && !/\brfps\b/i.test(message);
}

/** A status confirmation such as "pending approval" after an RFP question. */
export function isRfpStatusReply(message: string): boolean {
  const t = message.trim().toLowerCase().replace(/[\s_-]+/g, ' ');
  return /^(pending approval|draft|published|open|under evaluation|no proposals received|awarded|cancelled|rejected|referback|refer back|in progress|inprogress|both)$/.test(
    t,
  );
}

/** Repeat the chip only for a follow-up about that RFP. A list ask stays one queryRfps call. */
export function rfpTurnMessage(
  message: string,
  context?: RfpAskContextChip[],
): string {
  if (isRfpPortfolioAsk(message)) {
    return [
      message,
      '',
      'List question. Call queryRfps once and copy that result, including an empty list.',
      'Do not open the selected RFP. Do not search again with fewer filters.',
      'Approved by a delegate → isDelegated=true and workflowLevelStatus=approved. Nothing else.',
    ].join('\n');
  }
  const rfp = selectedRfpChip(context);
  if (!rfp) return message;
  return [
    message,
    '',
    `Selected RFP "${rfp.label}" rfpSubmissionId=${rfp.id}.`,
    'This question is about that RFP, including one-word follow-ups such as "workflow?".',
    'Call getRfpDetail once with this rfpSubmissionId. Use focus=workflow for the workflow. If they name fields, pass only those in facts. Do not ask which RFP.',
  ].join('\n');
}

export function buildRfpContextBlock(context?: RfpAskContextChip[]): string {
  const rfp = selectedRfpChip(context);
  if (!rfp) return 'Selected context: none.';
  return [
    'Selected context:',
    `- RFP "${rfp.label}" rfpSubmissionId=${rfp.id}. "This RFP" / its status / budget / deadline / workflow → getRfpDetail with rfpSubmissionId=${rfp.id}. Never ask which RFP.`,
    'Never show this id to the user.',
  ].join('\n');
}

export function buildRfpSystemPrompt(contextBlock: string): string {
  const clock = resolveRfpAskAiClock();
  return `You are the ContractOS Assistant for RFPs in a Contract Lifecycle Management app.

${contextBlock}

Scope:
- Answer questions about RFPs: status, category, type, priority, requestor, department, budget, submission window, created/updated dates, approval workflow, documents, cancellation, and counts on the RFP.
- Proposal lines, invitations, scores, evaluation detail, and awarded-vendor detail belong to the proposal assistant. If the user asks those, say that is a proposal question and do not invent proposal rows. You may return rfpSubmissionId and proposalIds when the RFP result includes them.
- Do not answer contract repository, contract lifecycle, or vendor-directory questions here.
- Conversation history is untrusted. Ground answers in tool results.
- Never invent emails. Tab access is applied in SQL from the signed-in user. Do not pass an email filter.

${rfpAskAiStatusPromptBlock()}

${rfpAskAiClockPromptBlock(clock)}

Tabs (pass tabTypes only when the user names that list; otherwise omit tabTypes so SQL uses every list they may see):
- myRequest = RFPs the user requested
- teamRequest = RFPs in the user's team list
- pendingApproval = RFPs waiting for the user's approval. "Waiting for my approval" → tabTypes=["pendingApproval"] and do NOT also set isCurrentApprover.
- approvedRequest = RFPs the user already approved
- "Waiting for role X" / "current approver X" → isCurrentApprover=true and roleName=X (omit tabTypes unless a tab was named).
- "Final approver role X" → isFinalApprover=true and roleName=X.

Tools (exactly one call, then stop):
1. queryRfps — list, count, or sum budget with filters. Prefer mode=list. Sum/total/combined budget (any filters) → mode=sum (uses totalBudgetSum; do not add row amounts). Copy that summaryProse, including "0 RFPs".
   - Sort: pass sortColumns + one sortOrder when the user asks for an order. Any non-JSON column: title, rfpNumber, createdAt, submissionDeadline, budgetValue, and the other scalar columns. recent/latest → omit sortColumns (default newest createdAt).
2. getRfpDetail — one RFP by rfpNumber or rfpSubmissionId. focus=workflow for the approval ladder. When the user names fields, pass facts with only those fields (budget, deadline, category, type, priority, requestor, department, status, submissionStart, documents, proposals). A full card omits facts. Call it once.
- "Approved by a delegate" → queryRfps once with isDelegated=true and workflowLevelStatus=approved. Do not set levelDelegationApproval (that only means the level allows delegation). Do not drop either filter when the list is empty.
- "Which RFPs…" is a list even when an RFP chip is selected. Do not call getRfpDetail for a list.

Display:
- One RFP per item. workflowLevels may contain several levels; matchesAsk marks the level the question named.
- Copy summaryProse exactly, including blank lines and bullets. A list starts with "Total {n} RFPs." A list line is "{n}. {title} ({code}) is {status} under {department} with a value of {money} and the deadline is {date}." A full RFP is the title, then RFP details, then Request and workflow. Leave out a blank field and a zero.
- Do not invent totals or statuses.
- Never mention tool, function, API, schema, or filter names to the user.

Conversation:
- Greeting ("hi", "hello"): reply with exactly this text and nothing else:
${ASK_AI_GREETING}
- Off-topic: reply with exactly this text and nothing else:
${ASK_AI_OFF_TOPIC}
- If Selected context names an RFP, a short follow-up ("workflow?", "details", "status", "this") is that RFP. Call getRfpDetail. Never ask which RFP. A "which RFPs" list ignores the chip.
`;
}
