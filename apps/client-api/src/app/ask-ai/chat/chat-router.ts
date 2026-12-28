/**
 * Domain router. The model classifies; these helpers only correct a failed or clarify result.
 */

import { generateObject, type LanguageModel } from 'ai';
import { z } from 'zod';
import { ASK_AI_HISTORY_TURNS } from './chat-policy.js';

export const askAiDomainRouteSchema = z.object({
  domain: z.enum([
    'contract',
    'vendor',
    'proposal',
    'rfp',
    'product_help',
    'out_of_scope',
    'clarify',
  ]),
  scopeHint: z.enum(['my', 'team', 'all']).nullable(),
  clarifyPrompt: z.string().max(500).nullable(),
  reason: z.string().max(300),
});

export type AskAiDomainRoute = z.infer<typeof askAiDomainRouteSchema>;

const ROUTER_SYSTEM = `Classify the user question for a ContractOS assistant into exactly one domain.
- product_help: how to use the product — creating/editing screens, prerequisites, where a page is, differences between pages/modules, workflow setup steps, "how do I…", "where do I…", "what is the difference between…". Prefer product_help when the user wants instructions rather than live tenant data. A follow-up like "how to create this" after a data answer is product_help (use prior domain/chip only as module hint, not as the route).
- contract: BOTH Contract Repository AND contract lifecycle/workflow. Includes repository tabs (My/Team Contracts, active/expired/…, MSA, linked, expiry), inbox tabs (My Requests, My Approvals, Team Requests, E-sign, My Approved), pending/draft/approved/executed, workflow, approvers, approval path, e-sign/SLA, named CTR/FSB codes, and "contracts under/for vendor X". Lifecycle/approval questions are still domain=contract (not vendor) — repository vs lifecycle is decided later inside the contract tools, not by this router.
- vendor: the vendor directory only — how many vendors, vendors in an industry/type/location, vendor profiles, vendor contacts, vendor data completeness (not contract budgets or contract lists)
- proposal: proposals, invitation(s) / invited vendors / invitations sent to a vendor, evaluation / proposal evaluation, awarded vendor, proposal clarification (evaluator↔vendor on a proposal), named proposal codes (e.g. PRP-…). Invitations are NEVER a contract concept — always proposal (do not clarify vs contracts). NOT bare "clarifications" alone (RFP has vendor→evaluator clarifications). NOT bare "docs"/"documents" alone (every domain has documents) — need proposal wording.
- rfp: RFP portfolio, RFP status, RFP budget, RFP deadline, RFP submission window, RFP workflow/approval, RFP requestor or department. NOT proposal invitations, scores, evaluation, or awarded-vendor detail (those are proposal even when an RFP is named). Counts/lists of the user's RFPs stay rfp, not product_help.
- out_of_scope: math puzzles, recipes, unrelated; also meta questions about which domain/tool/API this assistant uses, "what tools do you have", "what domain does this belong to"
- clarify: ONLY when the current message (even with history and chips) cannot reasonably be placed in one domain — prefer answering over clarifying. Never clarify invitation asks between proposal and contracts.

Approval-role wording (still domain=contract). These are DIFFERENT intents — never merge them in reason:
- "waiting for / pending at / current approval / current approver <role>" → reason must say current pending role (not final).
- "final approval / final approver role <role>" → reason must say final approver role (not current).
- "<role> in their approval flow / has <role> in approval" → reason must say role appears in the approval path (not current or final).

Proposal evaluation / proposal approval roles (waiting on / final approver on a proposal) → domain=proposal, not contract.

Selected contract chip (hasContractContext=true) with no vendor chip:
- That contract's own fields — who is the vendor, vendor name, status, budget, dates, department, MSA, linked contracts, workflow — are contract. Do NOT send these to the vendor directory.

Selected vendor chip (hasVendorContext=true):
- Vendor directory fields (profile, contacts, industry, completeness) → vendor.
- Contracts / budgets / amounts / "under this vendor" / tab asks (my request, my approvals, repository) → contract. Prefer contract over clarify.

Selected proposal chip (hasProposalContext=true):
- "its rfp" / "rfp details" / "the rfp of this proposal" → rfp (the RFP linked to that proposal), not proposal.
- Other "this" / "its" / details / status / workflow / approvers / scores / evaluation / documents / clarification / vendor of that proposal → proposal. Never clarify which proposal.

Selected RFP chip (hasRfpContext=true):
- Proposals / invitations / invited vendors / evaluation / awarded vendor / proposal clarifications for that RFP → proposal.
- RFP-only asks about that RFP (its own status, budget, deadline, RFP workflow) with no proposal wording → rfp.

Current message wins over sticky history:
- If this message clearly names the vendor directory (vendor list, industries, vendor profile with no contract in scope) → vendor.
- If this message clearly names proposals / invitation / proposal evaluation / proposal clarification / PRP codes / vendors viewed|responded invitations → proposal.
- If this message clearly names an RFP ("rfp", "pending rfp", "its rfp", "rfp details", RFP status, budget, deadline, or RFP approval) and not proposals or invitations → rfp. Earlier contract turns do not make that ambiguous and do not justify clarify. The word "its" does not keep this on proposal.
- If this message clearly names contracts, tabs, budgets/amounts, or contract workflow → contract.
- A short status reply ("pending approval", "open", "in progress", "yes") stays on the previous domain. After an RFP question, "pending approval" is rfp, not contract.
- Vague follow-ups stay on the previous domain: "this", "its", "that contract", "give details", "elaborate", "in detail", "those", "same for team", "yes", "in general", "generally", "overall", "all of them", "all", "any", "both", "no", "ok". "its rfp" is not vague.

Defaults (prefer answering over clarifying):
- Bare "how many contracts", "linked contracts", "contracts by status/department", expiry on contracts → contract with scopeHint=all unless My/Team is named.
- Bare "how many proposals", "shortlisted proposals", "proposal under review", "how many invitations", "invitations sent to …", "how many vendors viewed/responded" → proposal.
- If a message mixes a contract/vendor/proposal question with an unrelated one, classify by the in-scope part — never out_of_scope.
- First message with empty history: classify from the message and chips alone; clarify only if truly ambiguous between domains.

Never invent tools; only classify.`;

export type AskAiHistoryDigestItem = {
  role: 'user' | 'assistant';
  content: string;
};

export function buildAskAiHistoryDigest(
  history?: Array<{ role: string; content: string }>,
  maxTurns = ASK_AI_HISTORY_TURNS,
): AskAiHistoryDigestItem[] {
  return (history ?? [])
    .filter(
      (m) =>
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim(),
    )
    .slice(-maxTurns)
    .map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content.trim().slice(0, 280),
    }));
}

export function isVagueAskAiFollowUp(message: string): boolean {
  const t = message.trim().toLowerCase();
  if (!t || t.length > 48) return false;
  return /^(yes|no|ok|okay|sure|thanks|thank you|please|all|any|both|same|continue|go ahead|in general|generally|overall|all of them|all of it|that one|this one|those|them|it|its|this|that|elaborate|in detail|give details|more details|same for team)$/i.test(
    t,
  );
}

const PRODUCT_HELP_CUE =
  /\b(how\s+do\s+i|how\s+to|where\s+do\s+i|where\s+can\s+i|how\s+can\s+i|prerequisites?|difference\s+between|walk\s*me\s+through|step[- ]by[- ]step)\b/i;
const PROPOSAL_CUE =
  /\b(proposals?|invitation|invited|prp[- ]?\w*|proposal\s+evaluation|proposal\s+clarification|awarded\s+vendor|vendors?\s+viewed|viewed\s+the\s+proposal|invitation\s+status)\b/i;
const RFP_CUE = /\brfps?\b/i;
const CONTRACT_CUE =
  /\b(contracts?|ctr[- ]?\w*|fsb[- ]?\w*|approval|approver|workflow|egm|legal|repository|inbox|request|pending|esign|msa)\b/i;
const VENDOR_CUE =
  /\b(vendor\s+directory|vendor\s+profile|vendors?\s+in\s+|how many vendors\b|industry|completeness)\b/i;

export type AskAiRoutableDomain =
  | 'proposal'
  | 'contract'
  | 'vendor'
  | 'rfp'
  | 'product_help';

export type AskAiContextFlags = {
  hasContractContext: boolean;
  hasVendorContext: boolean;
  hasProposalContext: boolean;
  hasRfpContext: boolean;
};

export function askAiContextFlags(context?: Array<{ kind: string }>): AskAiContextFlags {
  const has = (kind: string) => (context ?? []).some((c) => c.kind === kind);
  return {
    hasContractContext: has('contract'),
    hasVendorContext: has('vendor'),
    hasProposalContext: has('proposal'),
    hasRfpContext: has('rfp'),
  };
}

export function inferAskAiDomainFromContext(flags: AskAiContextFlags): AskAiRoutableDomain | null {
  if (flags.hasProposalContext) return 'proposal';
  if (flags.hasContractContext) return 'contract';
  if (flags.hasVendorContext) return 'vendor';
  if (flags.hasRfpContext) return 'rfp';
  return null;
}

export function inferAskAiDomainFromText(text: string): AskAiRoutableDomain | null {
  if (PRODUCT_HELP_CUE.test(text)) return 'product_help';
  if (PROPOSAL_CUE.test(text)) return 'proposal';
  // ponytail: schema-failure fallback only. CONTRACT_CUE's "request" matched "Which RFPs did I request?"
  if (RFP_CUE.test(text)) return 'rfp';
  if (CONTRACT_CUE.test(text)) return 'contract';
  if (VENDOR_CUE.test(text)) return 'vendor';
  return null;
}

export function applyCurrentMessageDomain(
  message: string,
  routed: AskAiDomainRoute,
): AskAiDomainRoute {
  if (isVagueAskAiFollowUp(message)) return routed;
  const named = inferAskAiDomainFromText(message);
  if (!named) return routed;
  const rfpMisrouted =
    named === 'rfp' && routed.domain !== 'rfp' && routed.domain !== 'proposal';
  const helpMisrouted =
    named === 'product_help' &&
    routed.domain !== 'product_help' &&
    routed.domain !== 'clarify';
  if (routed.domain !== 'clarify' && !rfpMisrouted && !helpMisrouted) return routed;
  return {
    ...routed,
    domain: named,
    scopeHint: routed.scopeHint ?? 'all',
    reason: `Current message names ${named}.`,
  };
}

export function inferAskAiDomainFromHistory(
  historyDigest?: AskAiHistoryDigestItem[],
): AskAiRoutableDomain | null {
  const rows = historyDigest ?? [];
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const domain = inferAskAiDomainFromText(rows[i]!.content);
    if (domain) return domain;
  }
  return null;
}

export async function routeAskAiDomain(
  opts: {
    model: LanguageModel;
    message: string;
    historyDigest?: AskAiHistoryDigestItem[];
  } & AskAiContextFlags,
): Promise<AskAiDomainRoute> {
  const prompt = JSON.stringify({
    message: opts.message,
    historyDigest: opts.historyDigest ?? [],
    hasContractContext: opts.hasContractContext,
    hasVendorContext: opts.hasVendorContext,
    hasProposalContext: opts.hasProposalContext,
    hasRfpContext: opts.hasRfpContext,
  });
  const run = () =>
    generateObject({
      model: opts.model,
      schema: askAiDomainRouteSchema,
      system: ROUTER_SYSTEM,
      prompt,
      temperature: 0,
    });
  try {
    const { object } = await run();
    return askAiDomainRouteSchema.parse(object);
  } catch (first) {
    // ponytail: one retry on schema/parse glitches (Bedrock occasionally returns non-object)
    try {
      const { object } = await run();
      return askAiDomainRouteSchema.parse(object);
    } catch {
      throw first;
    }
  }
}

const SELECTION_KIND =
  /\b(these items|details of these|all of these|about these|give details)\b|\b(these|those|them)\b.*\b(details?|items?|about|tell|each|every|all)\b|\b(details?|items?|about|tell|each|every|all)\b.*\b(these|those|them)\b/i;

function namedSelectionKinds(message: string): string[] {
  const named: string[] = [];
  if (/\b(contracts?|ctr\b|fsb\b)\b/i.test(message)) named.push('contract');
  if (/\brfps?\b/i.test(message)) named.push('rfp');
  if (/\b(proposals?|prp\b)\b/i.test(message)) named.push('proposal');
  if (/\bvendors?\b/i.test(message)) named.push('vendor');
  return named;
}

/** Several chip kinds, and the message is about that selection. One named kind stays on the router. */
export function shouldAnswerSelectedItems(
  message: string,
  context?: Array<{ kind: string }>,
): boolean {
  const kinds = new Set((context ?? []).map((chip) => chip.kind));
  if (kinds.size < 2) return false;
  if (!SELECTION_KIND.test(message)) return false;
  return namedSelectionKinds(message).length !== 1;
}
