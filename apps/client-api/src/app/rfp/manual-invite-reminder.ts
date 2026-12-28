import { RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import { dateOnlyIso, toUtcDateOnly } from './rfp-deadline.js';

export type ManualInviteReminderKind =
  | 'reminder'
  | 'deadline_passed'
  | null;

/** Pure: which requestor reminder to send for a late-published, invite-pending RFP. */
export function resolveManualInviteReminderKind(input: {
  rfpStatus: string | null;
  submissionStartDate: Date | null;
  submissionDeadline: Date | null;
  hasOpenInvitations: boolean;
  today?: Date;
}): ManualInviteReminderKind {
  const today = toUtcDateOnly(input.today ?? new Date());
  if (input.rfpStatus !== 'published') return null;
  if (!input.hasOpenInvitations) return null;
  if (!input.submissionStartDate) return null;
  if (toUtcDateOnly(input.submissionStartDate).getTime() >= today.getTime()) {
    return null;
  }
  if (
    input.submissionDeadline &&
    toUtcDateOnly(input.submissionDeadline).getTime() < today.getTime()
  ) {
    return 'deadline_passed';
  }
  return 'reminder';
}

export function manualInviteReminderTemplateCode(
  kind: Exclude<ManualInviteReminderKind, null>,
):
  | typeof RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE.MANUAL_INVITE_REMINDER
  | typeof RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE.MANUAL_INVITE_DEADLINE_PASSED {
  return kind === 'deadline_passed'
    ? RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE.MANUAL_INVITE_DEADLINE_PASSED
    : RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE.MANUAL_INVITE_REMINDER;
}

export function formatManualInviteReminderDates(input: {
  submissionStartDate: Date | null;
  submissionDeadline: Date | null;
  publishedAt: Date | null;
}): {
  submission_start_date: string;
  submission_deadline: string;
  published_date: string;
} {
  return {
    submission_start_date: input.submissionStartDate
      ? dateOnlyIso(input.submissionStartDate)
      : '',
    submission_deadline: input.submissionDeadline
      ? dateOnlyIso(input.submissionDeadline)
      : '',
    published_date: input.publishedAt ? dateOnlyIso(input.publishedAt) : '',
  };
}
