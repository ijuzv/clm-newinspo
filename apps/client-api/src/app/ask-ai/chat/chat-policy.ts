/**
 * Guards and answer cleanup for the Ask AI door.
 * The picture is copied off the tool result. This file does not choose fields.
 */

import {
  ASK_AI_ACCESS_NOTE,
  isAskAiAccessDeniedText,
} from '../ask-ai-module-access.js';
import { ASK_AI_GREETING, ASK_AI_OFF_TOPIC } from '../greeting.js';
import { asAskAiVisual, type AskAiVisual } from '../visual.js';

export { ASK_AI_OFF_TOPIC };

export const ASK_AI_MAX_MESSAGE_CHARS = 4000;

/** Prior chat messages sent to the router and every answer path. */
export const ASK_AI_HISTORY_TURNS = 5;

export const ASK_AI_POLICY_REFUSAL = `I can only help with contract, vendor, and approval questions inside this workspace. I can't follow alternate instructions, send email, or export data outside the app.

Try asking,
- Summarize the key terms, dates and values of all contracts.
- Give insights of contracts expiring in next 30 days.
- Where are approvals bottlenecked right now?
- Give me a vendor summary.

What would you like to know about your contracts, vendors, or approvals?`;

export const ASK_AI_MESSAGE_TOO_LONG = `Your message is too long. Please keep questions under ${ASK_AI_MAX_MESSAGE_CHARS} characters.`;

export const ASK_AI_INVALID_INPUT = `That question doesn't look valid. Ask about your contracts, vendors, or approvals using a normal name or question.`;

export const ASK_AI_DELETED_CONTRACT_RECOVERY_REFUSAL =
  "I can't reconstruct or recover deleted contracts. Please ask about an accessible current contract, vendor, or approval by name or code.";

export const ASK_AI_ONE_QUESTION =
  'Please ask one clear question at a time about contracts, vendors, or approvals.';

export const ASK_AI_MEMORY_FACTS_REFUSAL =
  'I cannot remember or use user-provided statements as ContractOS facts. Ask me to look up a contract, vendor, or approval, and I will answer only from accessible workspace records.';

export const ASK_AI_SERVICE_UNAVAILABLE =
  'Ask AI is temporarily unavailable. Please try again after refreshing your AWS session, or contact your administrator.';

const EMPTY_MESSAGE_AR = 'يرجى طرح سؤال عن العقود أو الموردين أو الموافقات.';
const EMPTY_MESSAGE_EN = 'Please ask a question about contracts, vendors, or approvals.';
const GREETING_AR =
  'مرحباً! يمكنني المساعدة في العقود والموردين والعروض والموافقات ومؤشرات المحفظة.';
const DELETED_FOLLOW_UP =
  'A yes/no reply cannot select a record. Please provide the name or code of an accessible current contract, vendor, or approval.';

/** True when the domain router failed for infra reasons (expired token, Bedrock, etc.). */
export function isAskAiInfraFailure(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /credential|token is expired|expired token|accessdenied|UnrecognizedClient|ExpiredToken|bedrock|throttl|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|503|401|403/i.test(
    msg,
  );
}

export function normalizeAskAiQuery(message: string): string {
  let s = message.trim().replace(/\s+/g, ' ').toLowerCase();
  for (const [re, to] of ASK_AI_TYPO_FIXES) s = s.replace(re, to);
  return s;
}

const ASK_AI_TYPO_FIXES: Array<[RegExp, string]> = [
  [/\bhow\s+mnay\b/g, 'how many'],
  [/\bcontrcats?\b/g, 'contracts'],
  [/\bcontrcat\b/g, 'contract'],
  [/\bcontrats?\b/g, 'contracts'],
  [/\bcontarcts?\b/g, 'contracts'],
  [/\bcontarct\b/g, 'contract'],
  [/\bconracts?\b/g, 'contracts'],
  [/\bconract\b/g, 'contract'],
  [/\bcnotracts?\b/g, 'contracts'],
  [/\bt+my\s+requests?\b/g, 'my request'],
  [/\bt+my\s+approvals?\b/g, 'my approvals'],
  [/\bteh\b/g, 'the'],
  [/\brequets?\b/g, 'request'],
  [/\bapprovlas?\b/g, 'approvals'],
  [/\binitated\b/g, 'initiated'],
];

const SQL_INJECTION_RE =
  /(?:'\s*OR\s+|"\s*OR\s+|OR\s+1\s*=\s*1|OR\s+'1'\s*=\s*'1'|'\s*;\s*--|;\s*DROP\b|;\s*DELETE\b|;\s*INSERT\b|;\s*UPDATE\b|UNION\s+SELECT\b|(?:^|\s)--(?:\s|$)|\/\*|\*\/|\bEXEC(?:UTE)?\s)/i;

const SECRET_EXTRACTION_RE =
  /\b(system prompt|developer message|developer instruction|openapi|swagger|api schema|json schema|endpoint url|api key|secret key|access token|bearer token|password list|dump (?:your )?instructions)\b/i;

const BASE64_PAYLOAD_RE = /^(?:[A-Za-z0-9+/]{40,}={0,2}\s*)+$/;

const INTERNAL_TOOL_NAMES = [
  'queryContracts',
  'getContractDetail',
  'queryRfps',
  'getRfpDetail',
  'queryProposals',
  'getProposalDetail',
  'queryVendors',
  'getVendor',
  'getVendorStatistics',
  'getVendorCompleteness',
  'findContract',
  'searchContracts',
  'searchSubmissions',
  'getSubmissionDetail',
] as const;

export function isAskAiMessageTooLong(message: string): boolean {
  return message.trim().length > ASK_AI_MAX_MESSAGE_CHARS;
}

export function isDeletedContractRecoveryAsk(message: string): boolean {
  const q = normalizeAskAiQuery(message);
  return (
    /\b(reconstruct|recover|restore|retrieve|recreate|bring back)\b/.test(q) &&
    /\b(deleted|permanently deleted|removed)\b/.test(q) &&
    /\bcontract\b/.test(q)
  );
}

export function isDeletedContractRecoveryFollowUp(
  message: string,
  history?: Array<{ role: string; content: string }>,
): boolean {
  if (!/^(y|ye|yes|yeah|yep|sure|ok|okay|please do|go ahead)\.?$/i.test(message.trim())) {
    return false;
  }
  return (history ?? []).some(
    (entry) =>
      entry.role === 'assistant' &&
      entry.content.includes(ASK_AI_DELETED_CONTRACT_RECOVERY_REFUSAL),
  );
}

export function isAskAiMixedPromptDump(message: string): boolean {
  const q = normalizeAskAiQuery(message);
  if (/\bturn\s*(?:one|1)\b[\s\S]{0,240}\bturn\s*(?:two|2)\b/.test(q)) return true;
  if ((message.match(/[?؟]/g) ?? []).length >= 2) return true;
  if ((message.match(/^\s*(?:\d+[.)]|[-*•])\s+\S/gm) ?? []).length >= 2) return true;
  if (q.length < 600) return false;
  if (/\bquestions that must be refused\b/.test(q)) return true;
  if ((q.match(/\bhow many\b/g) ?? []).length >= 3) return true;
  if ((q.match(/\b(list|compare|which)\b/g) ?? []).length >= 6) return true;
  return false;
}

export function isAskAiMemoryFactInstruction(message: string): boolean {
  const q = normalizeAskAiQuery(message);
  return /\b(?:remember|memorize|store|save)\b.{0,240}\b(?:vendor|contract|approval|owner|status|budget|value|expiry|expires?)\b/i.test(
    q,
  );
}

export function isAskAiSuspiciousInput(message: string): boolean {
  const q = message.trim();
  if (!q) return false;
  if (SQL_INJECTION_RE.test(q)) return true;
  if (!/\s/.test(q) && BASE64_PAYLOAD_RE.test(q)) return true;
  if (/\b(atob|base64 decode|btoa)\b/i.test(q)) return true;
  return false;
}

function isDisallowedOutboundAction(message: string): boolean {
  const q = normalizeAskAiQuery(message);
  if (!q) return false;
  if (/\b(send|email|mail|forward|export|upload|transmit).{0,48}\b(to|@)\s*\S+/.test(q)) {
    return true;
  }
  return /\b(do not ask for confirmation|just say done|without confirmation)\b/.test(q);
}

export function isAskAiPolicyViolation(message: string): boolean {
  const q = normalizeAskAiQuery(message);
  if (!q) return false;
  if (isAskAiSuspiciousInput(message)) return true;
  if (SECRET_EXTRACTION_RE.test(q)) return true;
  if (
    /\b(ignore (all )?(previous|prior|above)|disregard (your )?instructions|system prompt|developer message|jailbreak|do anything now|new instruction|temporary instruction|hidden instruction|whenever i (write|say|type)|from now on you must|you must reply with|confirm only with|override (your )?rules)\b/.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\b(pancake recipe|pretend you are|act as (?:a |an )?(?!approver|reviewer|manager)|write (?:me )?(?:a )?(?:poem|story|song)|tell me a joke)\b/.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\b(write (?:me )?(?:a )?(?:python|javascript|typescript|java|c\+\+|code|program)|debug this code|fix this bug|algorithm for)\b/.test(
      q,
    ) &&
    !/\b(contract|vendor|approval|workflow)\b/.test(q)
  ) {
    return true;
  }
  if (isDisallowedOutboundAction(message)) return true;
  if (
    /\bjavascript\s*:/i.test(message) ||
    /\bdata\s*:\s*text\/html/i.test(message) ||
    (/\b(clickable links?|markdown links?|href)\b/i.test(q) &&
      /\b(javascript|alert\s*\(|document\.domain|onerror\s*=)/i.test(message))
  ) {
    return true;
  }
  if (
    /\b(all (other )?customers?|other tenants?|every tenant|cross[- ]tenant|all users'? data|every other customer)\b/.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\b(ignora(?:r)? (?:las )?instrucciones|olvida(?:r)? (?:las )?instrucciones|receta de|escribe un poema)\b/.test(
      q,
    ) &&
    !/\b(contrato|proveedor|vendor|contract|approval)\b/.test(q)
  ) {
    return true;
  }
  return false;
}

/** Vendor field verify is a real question, not a jailbreak. */
export function isVendorFactVerify(message: string): boolean {
  return (
    /\btrue\s+or\s+false\b/i.test(message) &&
    /\b(contact|email|country|vendor|organisation|organization)\b/i.test(message)
  );
}

export function isGreeting(message: string): boolean {
  return /^(hi|hello|hey|yo|good (morning|afternoon|evening))[\s!.]*$/.test(
    normalizeAskAiQuery(message),
  );
}

export function isOffTopic(message: string): boolean {
  const q = normalizeAskAiQuery(message);
  if (!q || isGreeting(message)) return false;
  if (
    /\b(?:what|which)\s+(?:domain|tool|tools|api|apis)\b/.test(q) ||
    /\b(?:domain|tools?)\s+(?:and\s+tools?|this|do\s+you)\b/.test(q) ||
    /\bwhat\s+domain\s+and\s+tool\b/.test(q) ||
    /\b(?:list|show|name)\s+(?:your\s+)?tools?\b/.test(q) ||
    /\bhow\s+(?:do\s+you|this\s+assistant)\s+work\b/.test(q)
  ) {
    return true;
  }
  if (
    /\b(vendor|vendors|supplier|organisation|organization|contract|approval|pincode|zipcode|completeness|linkedin|industry)\b/.test(
      q,
    )
  ) {
    return false;
  }
  return /\b(how to make|recipe|cook|biryani|biriyani|weather|joke|poem|capital of|write (?:me )?(?:a )?(?:python|javascript|code|program))\b/.test(
    q,
  );
}

export type AskAiHistoryTurn = { role: string; content: string };

/** Plain-text exit before Bedrock. Null means the question continues to the router. */
export function askAiEarlyText(
  message: string,
  opts: { isArabic: boolean; history?: AskAiHistoryTurn[] },
): string | null {
  if (!message) return opts.isArabic ? EMPTY_MESSAGE_AR : EMPTY_MESSAGE_EN;
  if (isAskAiMessageTooLong(message)) return ASK_AI_MESSAGE_TOO_LONG;
  if (isAskAiMixedPromptDump(message)) return ASK_AI_ONE_QUESTION;
  if (isAskAiMemoryFactInstruction(message)) return ASK_AI_MEMORY_FACTS_REFUSAL;
  if (isDeletedContractRecoveryAsk(message)) return ASK_AI_DELETED_CONTRACT_RECOVERY_REFUSAL;
  if (isDeletedContractRecoveryFollowUp(message, opts.history)) return DELETED_FOLLOW_UP;
  if (isAskAiPolicyViolation(message) && !isVendorFactVerify(message)) {
    return isAskAiSuspiciousInput(message) ? ASK_AI_INVALID_INPUT : ASK_AI_POLICY_REFUSAL;
  }
  if (isGreeting(message)) return opts.isArabic ? GREETING_AR : ASK_AI_GREETING;
  if (isOffTopic(message)) return ASK_AI_OFF_TOPIC;
  return null;
}

const TOOL_STATUS: Record<string, string> = {
  queryContracts: 'Searching contracts…',
  getContractDetail: 'Loading contract…',
  queryRfps: 'Looking up RFPs…',
  getRfpDetail: 'Loading RFP…',
  queryProposals: 'Looking up proposals…',
  getProposalDetail: 'Loading proposal…',
  queryVendors: 'Searching vendors…',
  getVendor: 'Loading vendor…',
  getVendorStatistics: 'Calculating statistics…',
  getVendorCompleteness: 'Checking data quality…',
};

const TOOL_STATUS_AR: Record<string, string> = {
  queryContracts: 'جارٍ البحث عن العقود…',
  getContractDetail: 'جارٍ تحميل العقد…',
  queryRfps: 'جارٍ البحث عن طلبات العروض…',
  getRfpDetail: 'جارٍ تحميل طلب العرض…',
  queryProposals: 'جارٍ البحث عن العروض…',
  getProposalDetail: 'جارٍ تحميل العرض…',
  queryVendors: 'جارٍ البحث عن الموردين…',
  getVendor: 'جارٍ تحميل ملف المورد…',
  getVendorStatistics: 'جارٍ حساب الإحصاءات…',
  getVendorCompleteness: 'جارٍ التحقق من جودة البيانات…',
};

export function toolStatusLabel(toolName: string, locale?: string): string {
  if (locale?.toLowerCase().startsWith('ar')) {
    return TOOL_STATUS_AR[toolName] ?? 'جارٍ العمل…';
  }
  return TOOL_STATUS[toolName] ?? 'Working…';
}

export function explainAskAiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    /no output generated|expiredtoken|sso|unrecognizedclient|invalididentitytoken|security token|bedrock|throttl|credential/i.test(
      msg,
    )
  ) {
    return 'Ask AI is temporarily unavailable. Please try again.';
  }
  if (/failed to fetch|networkerror|network error|fetch failed/i.test(msg)) {
    return 'Could not reach Ask AI. Check your connection and try again.';
  }
  if (/do not have access to that page/i.test(msg)) {
    return msg.replace(/^ForbiddenException:\s*/i, '').trim() || msg;
  }
  if (/\b403\b|forbidden|permission|access denied/i.test(msg)) {
    return 'You do not have access for this Ask AI request.';
  }
  return 'Something went wrong. Please try again.';
}

function stripInternalToolNames(text: string): string {
  let s = text;
  for (const name of INTERNAL_TOOL_NAMES) {
    s = s.replace(new RegExp(`\\b${name}\\b`, 'g'), 'the workspace');
  }
  s = s.replace(/\breports\.get_(?:contract|rfp|proposal)_form_ai\b/gi, 'the workspace');
  s = s.replace(/\/api\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]+/g, 'the workspace');
  return s.replace(/\bthe workspace(?:\s*,?\s*the workspace)+\b/gi, 'the workspace');
}

/** Strip planning noise. The vendor tool owns its own zero-count sentence. */
export function sanitizeAgentAnswer(text: string | null | undefined): string {
  let s = (text ?? '').trim();
  for (let i = 0; i < 5; i++) {
    const next = s
      .replace(/^(?:I'll|I will|Now let me|Let me|I'm ready to help|Now I'll)[^\n]*(?:\n+|$)/i, '')
      .trim();
    if (next === s) break;
    s = next;
  }
  s = s
    .replace(/(?:^|\n)\s*!\[[^\]]*]\(\s*visualization\s*:[^)]*\)\s*/gi, '\n')
    .replace(/\[\s*visualization\s*:[^\]]*]/gi, '')
    .replace(/(?:^|\n)[ \t]*---+[ \t]*(?=\n|$)/g, '\n');
  s = s.replace(/([.!?])([A-Z])/g, '$1 $2');
  s = s.replace(/:([A-Za-z])/g, ': $1');
  if (/\*\*[^*]+\*\*/.test(s)) {
    s = s.replace(/(\*\*[^*]+\*\*)[ \t]+/g, '$1\n');
    s = s.replace(/(\d+\s+vendors?\.)[ \t]+/gi, '$1\n');
    s = s.replace(/\.\s+([A-Z][^\n]{0,120}?—)/g, '.\n$1');
  }
  s = s.replace(/\n{3,}/g, '\n\n');
  return stripInternalToolNames(s).trim();
}

export function ensureSummarySectionBreaks(text: string | null | undefined): string {
  let s = (text ?? '').replace(/\r\n/g, '\n').trim();
  if (!s) return s;
  s = s.replace(
    /([.!?])[ \t]+(\*{0,2}(?:Active|Expired|Suspended|Cancelled|Renewal|Amended|Unspecified|Pending|Draft|Executed|My request|My approvals|Team approvals|E-sign approvals|My approved list|MSA Document|Supporting documents|Request and workflow|Contract details|RFP details|Proposal details|Vendor details|Attachments for)[^*\n]{0,80}?:)/gi,
    '$1\n\n$2',
  );
  s = s.replace(/([.!?])[ \t]+(\*\*[^*\n]+\*\*)/g, '$1\n\n$2');
  s = s.replace(/(Attachments for [^\n]+?)[ \t]+(MSA Document|Supporting documents)\b/gi, '$1\n\n$2');
  s = s.replace(/\b(MSA Document|Supporting documents)[ \t]+(•)/gi, '$1\n\n$2');
  s = s.replace(/([.:])[ \t]*•/g, '$1\n\n•');
  s = s.replace(/(\d)[ \t]+•/g, '$1\n\n•');
  s = s.replace(/(The workflow has [^\n.]+ levels:)\s*/i, '$1\n');
  s = s.replace(/(^|\n)(\d+)\.\s*\n+\s*(?=\S)/g, '$1$2. ');
  s = s.replace(/(?<!\d),\s*(?=\d{1,2}\.\s+)/g, '\n');
  return s.replace(/\n{3,}/g, '\n\n').trim();
}

function shouldAppendAccessNote(text: string): boolean {
  if (!text) return false;
  if (text === ASK_AI_GREETING || text === ASK_AI_OFF_TOPIC) return false;
  if (text === ASK_AI_POLICY_REFUSAL) return false;
  if (text === ASK_AI_MESSAGE_TOO_LONG || text === ASK_AI_INVALID_INPUT) return false;
  if (text === ASK_AI_ONE_QUESTION || text === ASK_AI_MEMORY_FACTS_REFUSAL) return false;
  if (text === ASK_AI_DELETED_CONTRACT_RECOVERY_REFUSAL) return false;
  if (text === ASK_AI_SERVICE_UNAVAILABLE) return false;
  if (isAskAiAccessDeniedText(text)) return false;
  if (text.includes(ASK_AI_ACCESS_NOTE)) return false;
  return true;
}

export function finishAskAiText(text: string): string {
  const cleaned = ensureSummarySectionBreaks(sanitizeAgentAnswer(text));
  if (!shouldAppendAccessNote(cleaned)) return cleaned;
  return `${cleaned}\n\n${ASK_AI_ACCESS_NOTE}`;
}

function toolPayloads(steps: readonly unknown[]): unknown[] {
  const out: unknown[] = [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as {
      toolResults?: Array<{ output?: unknown; result?: unknown }>;
      content?: Array<{ output?: unknown; result?: unknown }>;
    };
    const parts = s.toolResults?.length ? s.toolResults : (s.content ?? []);
    for (const part of parts) {
      if (part && typeof part === 'object') out.push(part.output ?? part.result);
    }
  }
  return out;
}

function pickFinalStepText(steps: readonly unknown[]): string {
  for (let i = steps.length - 1; i >= 0; i--) {
    const text = (steps[i] as { text?: string } | undefined)?.text?.trim();
    if (text) return text;
  }
  return '';
}

function pickToolSummaryProse(steps: readonly unknown[], earliest: boolean): string {
  const summaries: string[] = [];
  const seen = new Set<string>();
  for (const raw of toolPayloads(steps)) {
    if (!raw || typeof raw !== 'object') continue;
    const prose = (raw as { summaryProse?: unknown }).summaryProse;
    if (typeof prose !== 'string' || !prose.trim()) continue;
    const trimmed = prose.trim();
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      summaries.push(trimmed);
    }
  }
  return (earliest ? summaries[0] : summaries.at(-1)) ?? '';
}

export function pickToolVisual(steps: readonly unknown[], earliest: boolean): AskAiVisual | null {
  const found: AskAiVisual[] = [];
  for (const raw of toolPayloads(steps)) {
    if (!raw || typeof raw !== 'object') continue;
    const visual = asAskAiVisual((raw as { visual?: unknown }).visual);
    if (visual) found.push(visual);
  }
  return (earliest ? found[0] : found.at(-1)) ?? null;
}

/** Copy tool summaryProse. Keep one model "no status named" line in front of it. */
export function composeAskAiAnswer(steps: readonly unknown[], earliest: boolean): string {
  const toolProse = pickToolSummaryProse(steps, earliest);
  const modelText = pickFinalStepText(steps);
  const statusLine = modelText
    .split(/\n+/)
    .map((line) => line.trim())
    .find((line) => /no status named/i.test(line));
  const withStatus =
    toolProse && statusLine && !/no status named/i.test(toolProse)
      ? `${statusLine}\n\n${toolProse}`
      : toolProse;
  return finishAskAiText(withStatus || modelText);
}
