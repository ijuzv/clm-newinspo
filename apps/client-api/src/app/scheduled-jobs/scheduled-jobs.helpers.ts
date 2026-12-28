import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { toUtcDateOnly } from '../common/dates/utc-date-only.js';

export { toUtcDateOnly };

/** SQS message body (also EventBridge Scheduler Target Input). */
export const SCHEDULED_JOB = {
  SLA_AUTO_APPROVE: 'sla-auto-approve',
  SLA_ESCALATE: 'sla-escalate',
  DELEGATE_EXPIRE: 'delegate-expire',
  CONTRACT_EXPIRE: 'contract-expire',
  CONTRACT_ACTIVATE: 'contract-activate',
  RFP_OPEN: 'rfp-open',
  RFP_CLOSE: 'rfp-close',
  RFP_VENDOR_REMINDER: 'rfp-vendor-reminder',
  RFP_SLA_AUTO_APPROVE: 'rfp-sla-auto-approve',
  RFP_SLA_ESCALATE: 'rfp-sla-escalate',
} as const;

export type ScheduledJobType =
  (typeof SCHEDULED_JOB)[keyof typeof SCHEDULED_JOB];

export type ScheduledJobMessage = {
  clientSlug: string;
  job: ScheduledJobType;
  recordId: string;
};

/** Start of UTC day after a calendar date (matches expire jobs: date < today). */
export function dayAfterUtc(date: Date): Date {
  const day = toUtcDateOnly(date);
  return new Date(day.getTime() + 24 * 60 * 60 * 1000);
}

/** EventBridge Scheduler one-shot expression (UTC). */
export function toSchedulerAtExpression(at: Date): string {
  const iso = at.toISOString().slice(0, 19);
  return `at(${iso})`;
}

export function scheduleName(
  clientSlug: string,
  job: ScheduledJobMessage['job'],
  recordId: string,
): string {
  const prefix = clientSlug.replace(/[^a-zA-Z0-9-_]/g, '-').slice(0, 32);
  const id = recordId.replace(/[^a-zA-Z0-9-_]/g, '-').slice(0, 64);
  switch (job) {
    case SCHEDULED_JOB.SLA_AUTO_APPROVE:
      return `${prefix}-sla-auto-${id}`;
    case SCHEDULED_JOB.SLA_ESCALATE:
      return `${prefix}-sla-esc-${id}`;
    case SCHEDULED_JOB.DELEGATE_EXPIRE:
      return `${prefix}-delegate-exp-${id}`;
    case SCHEDULED_JOB.CONTRACT_EXPIRE:
      return `${prefix}-contract-exp-${id}`;
    case SCHEDULED_JOB.CONTRACT_ACTIVATE:
      return `${prefix}-contract-act-${id}`;
    case SCHEDULED_JOB.RFP_OPEN:
      return `${prefix}-rfp-open-${id}`;
    case SCHEDULED_JOB.RFP_CLOSE:
      return `${prefix}-rfp-close-${id}`;
    case SCHEDULED_JOB.RFP_VENDOR_REMINDER:
      return `${prefix}-rfp-vrem-${id}`;
    case SCHEDULED_JOB.RFP_SLA_AUTO_APPROVE:
      return `${prefix}-rfp-aa-${id}`;
    case SCHEDULED_JOB.RFP_SLA_ESCALATE:
      return `${prefix}-rfp-esc-${id}`;
    default:
      return `${prefix}-job-${id}`;
  }
}

export function buildMessage(
  clientSlug: string,
  job: ScheduledJobMessage['job'],
  recordId: string,
): ScheduledJobMessage {
  return { clientSlug, job, recordId };
}

const WAITING = new Set<string>([
  SUBMISSION_APPROVAL_STATUS.PENDING,
  SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
]);

export type SlaApprovalRow = {
  id: string;
  submissionId: string;
  slaEnabled: boolean;
  slaAutoApproveEnabled: boolean;
  slaEsclateToManager: boolean;
  slaEsclateNotificationSent: boolean;
  esignEnabled: boolean;
  approvalStatus: string;
  slaExceedsAt: Date | null;
};

export function shouldScheduleSlaAutoApprove(
  row: SlaApprovalRow,
  now = new Date(),
): boolean {
  return (
    row.slaEnabled &&
    row.slaAutoApproveEnabled &&
    !row.esignEnabled &&
    row.approvalStatus === SUBMISSION_APPROVAL_STATUS.PENDING &&
    row.slaExceedsAt != null &&
    row.slaExceedsAt > now
  );
}

export function shouldScheduleSlaEscalate(
  row: SlaApprovalRow,
  now = new Date(),
): boolean {
  return (
    row.slaEnabled &&
    row.slaEsclateToManager &&
    !row.slaEsclateNotificationSent &&
    WAITING.has(row.approvalStatus) &&
    row.slaExceedsAt != null &&
    row.slaExceedsAt > now
  );
}

export type DelegateMappingRow = {
  id: string;
  delegateType: string;
  isActive: boolean;
  delegatesTo: Date | null;
};

export function shouldScheduleDelegateExpire(
  row: DelegateMappingRow,
  now = new Date(),
): boolean {
  if (!row.isActive || row.delegateType !== 'until' || !row.delegatesTo) {
    return false;
  }
  const fireAt = dayAfterUtc(row.delegatesTo);
  return fireAt > now;
}

export function delegateExpireAt(row: DelegateMappingRow): Date | null {
  if (!row.delegatesTo) return null;
  return dayAfterUtc(row.delegatesTo);
}

export type ContractRow = {
  id: string;
  status: string;
  contractEndDate: Date | null;
  /** Pending renewal/new version — do not schedule expire. */
  hasUpcomingLinked?: boolean;
};

export function shouldScheduleContractExpire(
  row: ContractRow,
  activeStatus: string,
  now = new Date(),
): boolean {
  if (row.status === 'upcoming' || row.hasUpcomingLinked) return false;
  if (row.status !== activeStatus || !row.contractEndDate) return false;
  const fireAt = dayAfterUtc(row.contractEndDate);
  return fireAt > now;
}

export function contractExpireAt(row: ContractRow): Date | null {
  if (!row.contractEndDate) return null;
  return dayAfterUtc(row.contractEndDate);
}

/** Parent + start date of the upcoming linked (or parent, for new contracts). */
export type ContractActivateRow = {
  id: string;
  isActive: boolean;
  contractStartDate: Date | null;
};

export function shouldScheduleContractActivate(
  row: ContractActivateRow,
  now = new Date(),
): boolean {
  if (!row.isActive || !row.contractStartDate) return false;
  const fireAt = toUtcDateOnly(row.contractStartDate);
  return fireAt > now;
}

export function contractActivateAt(row: ContractActivateRow): Date | null {
  if (!row.contractStartDate) return null;
  return toUtcDateOnly(row.contractStartDate);
}

export type RfpScheduleRow = {
  id: string;
  isActive: boolean | null;
  rfpStatus: string | null;
  submissionStartDate: Date | null;
  submissionDeadline: Date | null;
};

export function rfpOpenAt(start: Date | null): Date | null {
  if (!start) return null;
  return toUtcDateOnly(start);
}

/** UTC midnight of the day after the deadline (deadline date stays open). */
export function rfpCloseAt(deadline: Date | null): Date | null {
  if (!deadline) return null;
  return dayAfterUtc(deadline);
}

/** UTC midnight two calendar days before the submission deadline. */
export function rfpVendorReminderAt(
  deadline: Date | null,
  start: Date | null,
): Date | null {
  if (!deadline) return null;
  const twoDaysBefore = new Date(
    toUtcDateOnly(deadline).getTime() - 2 * 24 * 60 * 60 * 1000,
  );
  const openAt = rfpOpenAt(start);
  if (openAt && twoDaysBefore < openAt) return openAt;
  return twoDaysBefore;
}

export function shouldScheduleRfpVendorReminder(
  row: RfpScheduleRow,
  now = new Date(),
): boolean {
  if (!row.isActive) return false;
  if (row.rfpStatus !== 'published' && row.rfpStatus !== 'open') return false;
  const at = rfpVendorReminderAt(row.submissionDeadline, row.submissionStartDate);
  return at != null && at > now;
}

export function shouldScheduleRfpOpen(
  row: RfpScheduleRow,
  now = new Date(),
): boolean {
  if (!row.isActive || row.rfpStatus !== 'published') return false;
  const at = rfpOpenAt(row.submissionStartDate);
  return at != null && at > now;
}

export function shouldScheduleRfpClose(
  row: RfpScheduleRow,
  now = new Date(),
): boolean {
  if (!row.isActive) return false;
  if (row.rfpStatus !== 'published' && row.rfpStatus !== 'open') return false;
  const at = rfpCloseAt(row.submissionDeadline);
  return at != null && at > now;
}

/** Run: npx tsx apps/client-api/src/app/scheduled-jobs/scheduled-jobs.helpers.ts */
const isSelfCheck =
  typeof process !== 'undefined' &&
  /scheduled-jobs\.helpers\.(ts|js)$/.test(
    process.argv[1]?.replace(/\\/g, '/') ?? '',
  );

if (isSelfCheck) {
  const assert = (cond: boolean, msg: string): void => {
    if (!cond) throw new Error(msg);
  };

  const future = new Date(Date.now() + 60_000);
  assert(
    shouldScheduleSlaAutoApprove({
      id: 'a',
      submissionId: 's',
      slaEnabled: true,
      slaAutoApproveEnabled: true,
      slaEsclateToManager: false,
      slaEsclateNotificationSent: false,
      esignEnabled: false,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      slaExceedsAt: future,
    }),
    'future SLA auto',
  );
  assert(
    !shouldScheduleSlaAutoApprove({
      id: 'a',
      submissionId: 's',
      slaEnabled: true,
      slaAutoApproveEnabled: true,
      slaEsclateToManager: false,
      slaEsclateNotificationSent: false,
      esignEnabled: true,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
      slaExceedsAt: future,
    }),
    'esign blocks auto schedule',
  );

  const delegatesTo = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  delegatesTo.setUTCHours(0, 0, 0, 0);
  const fire = dayAfterUtc(delegatesTo);
  assert(
    fire.getTime() === delegatesTo.getTime() + 24 * 60 * 60 * 1000,
    'delegate fire day after',
  );
  assert(
    shouldScheduleDelegateExpire({
      id: 'm',
      delegateType: 'until',
      isActive: true,
      delegatesTo,
    }),
    'until delegate future',
  );
  assert(
    toSchedulerAtExpression(new Date('2026-08-15T14:30:00.000Z')) ===
      'at(2026-08-15T14:30:00)',
    'scheduler at expression',
  );

  const start = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  start.setUTCHours(0, 0, 0, 0);
  assert(
    shouldScheduleContractActivate({
      id: 'c',
      isActive: true,
      contractStartDate: start,
    }),
    'upcoming activate future start',
  );
  assert(
    !shouldScheduleContractActivate({
      id: 'c',
      isActive: true,
      contractStartDate: null,
    }),
    'no start skips activate',
  );
  assert(
    !shouldScheduleContractExpire(
      {
        id: 'c',
        status: 'active',
        contractEndDate: start,
        hasUpcomingLinked: true,
      },
      'active',
    ),
    'upcoming linked skips expire',
  );
  assert(
    !shouldScheduleContractExpire(
      {
        id: 'c',
        status: 'upcoming',
        contractEndDate: start,
      },
      'active',
    ),
    'upcoming status skips expire',
  );

  const rfpDeadline = new Date('2026-08-20T00:00:00.000Z');
  assert(
    rfpCloseAt(rfpDeadline)?.toISOString() === '2026-08-21T00:00:00.000Z',
    'rfp close at day after deadline',
  );
  const noon = new Date('2026-08-19T12:00:00.000Z');
  assert(
    shouldScheduleRfpClose(
      {
        id: 'r',
        isActive: true,
        rfpStatus: 'open',
        submissionStartDate: null,
        submissionDeadline: rfpDeadline,
      },
      noon,
    ),
    'future deadline schedules close',
  );
  assert(
    shouldScheduleRfpClose(
      {
        id: 'r',
        isActive: true,
        rfpStatus: 'open',
        submissionStartDate: null,
        submissionDeadline: rfpDeadline,
      },
      new Date('2026-08-20T12:00:00.000Z'),
    ),
    'deadline day still schedules close',
  );
  assert(
    !shouldScheduleRfpClose(
      {
        id: 'r',
        isActive: true,
        rfpStatus: 'open',
        submissionStartDate: null,
        submissionDeadline: rfpDeadline,
      },
      new Date('2026-08-21T00:00:00.000Z'),
    ),
    'close fire time does not schedule close',
  );
  assert(
    shouldScheduleRfpOpen(
      {
        id: 'r',
        isActive: true,
        rfpStatus: 'published',
        submissionStartDate: new Date('2026-08-25T00:00:00.000Z'),
        submissionDeadline: rfpDeadline,
      },
      noon,
    ),
    'future start schedules open',
  );

  const approvalId = '019f5ebf-45e2-7b54-baa6-ebbee44e6e59';
  assert(
    scheduleName('acme', SCHEDULED_JOB.RFP_SLA_AUTO_APPROVE, approvalId) !==
      scheduleName('acme', SCHEDULED_JOB.SLA_AUTO_APPROVE, approvalId),
    'rfp auto-approve schedule name is separate from the form job',
  );
  assert(
    scheduleName('acme', SCHEDULED_JOB.RFP_SLA_ESCALATE, approvalId) !==
      scheduleName('acme', SCHEDULED_JOB.SLA_ESCALATE, approvalId),
    'rfp escalate schedule name is separate from the form job',
  );

  console.log('scheduled-jobs.helpers: ok');
}
