import type { RequestorManagerIds } from '@clm/workflow';
import {
  actorIsRequestorManager,
  type ActorBucket,
} from '../form-detail/tab-access/tab-access.js';
import { RFP_STATUS, RFP_VENDOR_INVITATION_STATUS } from './rfp-status.js';

export const CLARIFICATION_STATUS = {
  PENDING_RESPONSE: 'PENDING_RESPONSE',
  ANSWERED: 'ANSWERED',
} as const;

export type ClarificationStatus =
  (typeof CLARIFICATION_STATUS)[keyof typeof CLARIFICATION_STATUS];

const SUBJECT_MAX = 80;

export function clipClarificationSubject(
  questionText: string | null | undefined,
): string {
  const first = (questionText ?? '').split(/\r?\n/)[0]?.trim() ?? '';
  if (!first) return '—';
  if (first.length <= SUBJECT_MAX) return first;
  return `${first.slice(0, SUBJECT_MAX)}…`;
}

export function requiredClarificationMessage(
  message: string | null | undefined,
): string {
  return message?.trim() ?? '';
}

export function isClarificationInviteBlocked(
  status: string | null | undefined,
): boolean {
  const value = status?.trim().toLowerCase() ?? '';
  return (
    value === RFP_VENDOR_INVITATION_STATUS.DECLINED ||
    value === RFP_VENDOR_INVITATION_STATUS.EXPIRED
  );
}

export function canRaiseClarificationOnRfpStatus(
  status: string | null | undefined,
): boolean {
  const value = status?.trim().toLowerCase() ?? '';
  return value === RFP_STATUS.PUBLISHED || value === RFP_STATUS.OPEN;
}

/** Block after evaluation start day has passed (UTC date-only). Null = no date gate. */
export function isClarificationPastEvaluationStart(
  evaluationStartDate: Date | null | undefined,
  today: Date = new Date(),
): boolean {
  if (!evaluationStartDate) return false;
  const start = evaluationStartDate.toISOString().slice(0, 10);
  const now = today.toISOString().slice(0, 10);
  return start < now;
}

export function isClarificationAnswered(
  responseText: string | null | undefined,
): boolean {
  return (responseText ?? '').trim().length > 0;
}

export type ClarificationCounts = {
  unanswered: number;
  answered: number;
};

export const EMPTY_CLARIFICATION_COUNTS: ClarificationCounts = {
  unanswered: 0,
  answered: 0,
};

export function tallyClarificationCounts(
  answeredFlags: boolean[],
): ClarificationCounts {
  let unanswered = 0;
  let answered = 0;
  for (const isAnswered of answeredFlags) {
    if (isAnswered) answered += 1;
    else unanswered += 1;
  }
  return { unanswered, answered };
}

export function addClarificationTally(
  map: Map<string, ClarificationCounts>,
  key: string | null | undefined,
  answered: boolean,
): void {
  if (!key) return;
  const cur = map.get(key) ?? { unanswered: 0, answered: 0 };
  if (answered) cur.answered += 1;
  else cur.unanswered += 1;
  map.set(key, cur);
}

export function clarificationStatus(
  responseText: string | null | undefined,
): ClarificationStatus {
  return isClarificationAnswered(responseText)
    ? CLARIFICATION_STATUS.ANSWERED
    : CLARIFICATION_STATUS.PENDING_RESPONSE;
}

export function isoOrNull(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

export function profileDisplayName(
  profile: { firstName?: string | null; lastName?: string | null } | null | undefined,
  fallback: string,
): string {
  const name = `${profile?.firstName ?? ''} ${profile?.lastName ?? ''}`.trim();
  return name || fallback;
}

export type ClarificationRowInput = {
  id: string;
  questionText: string | null;
  responseText: string | null;
  createdAt: Date | null;
  updatedAt: Date | null;
  vendorId: string | null;
  vendorName: string | null;
  subject?: string | null;
  categoryId?: string | null;
  categoryCode?: string | null;
  categoryName?: string | null;
};

export type ClarificationListItem = {
  clarificationId: string;
  vendor: { id: string | null; name: string | null };
  subject: string;
  status: ClarificationStatus;
  createdAt: string | null;
  updatedAt: string | null;
  categoryId?: string | null;
  categoryCode?: string | null;
  categoryName?: string | null;
};

export type ClarificationMessage = {
  senderType: 'VENDOR' | 'RFP_OWNER';
  senderName: string;
  message: string;
  createdAt: string | null;
};

export function toClarificationListItem(
  row: ClarificationRowInput,
): ClarificationListItem {
  return {
    clarificationId: row.id,
    vendor: { id: row.vendorId, name: row.vendorName },
    subject: row.subject?.trim() || clipClarificationSubject(row.questionText),
    status: clarificationStatus(row.responseText),
    createdAt: isoOrNull(row.createdAt),
    updatedAt: isoOrNull(row.updatedAt),
    categoryId: row.categoryId ?? null,
    categoryCode: row.categoryCode ?? null,
    categoryName: row.categoryName ?? null,
  };
}

export function toClarificationMessages(
  row: ClarificationRowInput,
  ownerName: string,
): ClarificationMessage[] {
  const messages: ClarificationMessage[] = [
    {
      senderType: 'VENDOR',
      senderName: row.vendorName?.trim() || 'Vendor',
      message: row.questionText ?? '',
      createdAt: isoOrNull(row.createdAt),
    },
  ];
  if (isClarificationAnswered(row.responseText)) {
    messages.push({
      senderType: 'RFP_OWNER',
      senderName: ownerName,
      message: row.responseText!.trim(),
      createdAt: isoOrNull(row.updatedAt),
    });
  }
  return messages;
}

export const PROPOSAL_CLARIFICATION_DB_STATUS = {
  OPEN: 'open',
  VENDOR_RESPONDED: 'vendor responded',
  CLOSED: 'closed',
} as const;

export type EvalApprovalForView = {
  roleId: string | null;
  userId: string | null;
  departmentId: string | null;
  isReportingManager?: boolean;
};

/** Role/dept/userId match without requiring PENDING — L1 still sees after advancing. */
export function isEvalApproverOnProposal(
  row: EvalApprovalForView,
  actor: ActorBucket,
  requestorManagers?: RequestorManagerIds | null,
): boolean {
  if (row.userId && row.userId === actor.profileId) return true;
  if (row.isReportingManager) {
    return actorIsRequestorManager(actor, requestorManagers);
  }
  if (row.roleId && actor.roleIds.includes(row.roleId)) {
    if (!row.departmentId) return true;
    return actor.departmentIds.includes(row.departmentId);
  }
  return false;
}

export function canViewProposalClarifications(input: {
  actor: ActorBucket;
  vendorOrganisationId: string | null;
  actorOrganisationId: string | null;
  approvals: EvalApprovalForView[];
  requestorManagers?: RequestorManagerIds | null;
  rfpCreatedBy?: string | null;
}): boolean {
  if (input.actor.isAdmin) return true;
  if (input.rfpCreatedBy && input.rfpCreatedBy === input.actor.profileId) {
    return true;
  }
  if (
    input.vendorOrganisationId &&
    input.actorOrganisationId &&
    input.vendorOrganisationId === input.actorOrganisationId
  ) {
    return true;
  }
  return input.approvals.some((row) =>
    isEvalApproverOnProposal(row, input.actor, input.requestorManagers),
  );
}

export function isProposalClarificationAnswered(input: {
  vendorResponse: string | null | undefined;
  status: string | null | undefined;
}): boolean {
  if (isClarificationAnswered(input.vendorResponse)) return true;
  const status = (input.status ?? '').trim().toLowerCase();
  return status !== '' && status !== PROPOSAL_CLARIFICATION_DB_STATUS.OPEN;
}

export function proposalClarificationStatus(input: {
  vendorResponse: string | null | undefined;
  status: string | null | undefined;
}): ClarificationStatus {
  return isClarificationAnswered(input.vendorResponse) ||
    (input.status ?? '').trim().toLowerCase() ===
      PROPOSAL_CLARIFICATION_DB_STATUS.VENDOR_RESPONDED
    ? CLARIFICATION_STATUS.ANSWERED
    : CLARIFICATION_STATUS.PENDING_RESPONSE;
}

export function dateOnlyOrNull(value: Date | null | undefined): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

export type ProposalClarificationDocument = {
  id: string;
  fileName: string | null;
  fileType: string | null;
  downloadUrl: string | null;
  categoryId?: string | null;
  categoryCode?: string | null;
  categoryName?: string | null;
  description?: string | null;
  direction?: string | null;
};

export type ProposalClarificationRowInput = {
  id: string;
  question: string;
  subject?: string | null;
  vendorResponse: string | null;
  status: string;
  requestedAt: Date;
  respondedAt: Date | null;
  closedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  vendorId: string | null;
  vendorName: string | null;
  approverName: string;
  categoryId?: string | null;
  categoryCode?: string | null;
  categoryName?: string | null;
  documents?: ProposalClarificationDocument[];
};

export function toProposalClarificationListItem(
  row: ProposalClarificationRowInput,
) {
  const messages: Array<{
    senderType: 'APPROVER' | 'VENDOR';
    senderName: string;
    message: string;
    createdAt: string | null;
  }> = [
    {
      senderType: 'APPROVER',
      senderName: row.approverName,
      message: row.question,
      createdAt: isoOrNull(row.requestedAt),
    },
  ];
  if (isClarificationAnswered(row.vendorResponse)) {
    messages.push({
      senderType: 'VENDOR',
      senderName: row.vendorName?.trim() || 'Vendor',
      message: row.vendorResponse!.trim(),
      createdAt: isoOrNull(row.respondedAt ?? row.updatedAt),
    });
  }

  // Normalize status: convert "vendor responded" (space) to "vendor_responded" (underscore)
  let status = row.status?.trim().toLowerCase() ?? PROPOSAL_CLARIFICATION_DB_STATUS.OPEN;
  if (status === 'vendor responded') {
    status = 'vendor_responded';
  }

  return {
    clarificationId: row.id,
    vendor: { id: row.vendorId, name: row.vendorName },
    subject: row.subject?.trim() || clipClarificationSubject(row.question),
    closedAt: dateOnlyOrNull(row.closedAt),
    status: proposalClarificationStatus(row),
    createdAt: isoOrNull(row.createdAt),
    updatedAt: isoOrNull(row.updatedAt),
    categoryId: row.categoryId ?? null,
    categoryCode: row.categoryCode ?? null,
    categoryName: row.categoryName ?? null,
    messages,
    ...(row.documents?.length ? { documents: row.documents } : {}),
  };
}
