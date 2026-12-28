import { PROPOSAL_STATUS, RFP_STATUS } from '@clm/workflow';
import {
  dateOnlyIso,
  parseUtcDateOnly,
  toUtcDateOnly,
} from '../common/dates/utc-date-only.js';

export { dateOnlyIso, parseUtcDateOnly, toUtcDateOnly };

/** No received proposal — extend deadline is allowed. */
export const IDLE_PROPOSAL_STATUSES = [
  PROPOSAL_STATUS.OPEN,
  PROPOSAL_STATUS.DRAFT,
  PROPOSAL_STATUS.WITHDRAWN,
  PROPOSAL_STATUS.DECLINED,
] as const;

const IDLE = new Set<string>(IDLE_PROPOSAL_STATUSES);

/** New deadline must be strictly after today and strictly after the old deadline. */
export function isValidExtensionDate(
  next: Date,
  today: Date,
  previousDeadline: Date | null,
): boolean {
  const n = toUtcDateOnly(next).getTime();
  const t = toUtcDateOnly(today).getTime();
  if (n <= t) return false;
  if (previousDeadline && n <= toUtcDateOnly(previousDeadline).getTime()) {
    return false;
  }
  return true;
}

/** Requestor may extend while submission is open or after a no-proposals close. */
export function isExtendableRfpStatus(status: string): boolean {
  return (
    status === RFP_STATUS.OPEN ||
    status === RFP_STATUS.NO_PROPOSALS_RECEIVED
  );
}

/** After extend: republish only when recovering from no_proposals_received. */
export function nextStatusAfterDeadlineExtend(currentStatus: string): string {
  return currentStatus === RFP_STATUS.NO_PROPOSALS_RECEIVED
    ? RFP_STATUS.PUBLISHED
    : currentStatus;
}

export function allProposalsIdle(
  statuses: Array<string | null | undefined>,
): boolean {
  return statuses.every((s) => s != null && IDLE.has(s));
}

export type CloseAfterDeadlineNextStatus =
  | typeof RFP_STATUS.UNDER_EVALUATION
  | typeof RFP_STATUS.NO_PROPOSALS_RECEIVED;

export function closeAfterDeadlineNextStatus(
  statuses: Array<string | null | undefined>,
): CloseAfterDeadlineNextStatus {
  return allProposalsIdle(statuses)
    ? RFP_STATUS.NO_PROPOSALS_RECEIVED
    : RFP_STATUS.UNDER_EVALUATION;
}

export function shouldExpireInvitationsOnClose(
  next: CloseAfterDeadlineNextStatus,
): boolean {
  return next === RFP_STATUS.UNDER_EVALUATION;
}
