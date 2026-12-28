import { formatDisplayDate } from '../workflow-notifications/build-notification-context.js';

/** Placeholders for DB template code `proposal_declined`. */
export function buildProposalDeclinedNotificationContext(input: {
  recipientName: string;
  vendorName: string;
  rfpName: string;
  rfpNumber: string | null;
  declineReason: string;
  submissionDeadline: Date | null;
}): Record<string, unknown> {
  const rfpLabel =
    input.rfpNumber?.trim() || input.rfpName.trim() || 'RFP';
  return {
    recipient_name: input.recipientName.trim(),
    vendor_name: input.vendorName.trim(),
    rfp_name: input.rfpName.trim(),
    rfp_number: input.rfpNumber?.trim() ?? '',
    rfp_label: rfpLabel,
    decline_reason: input.declineReason.trim(),
    submission_deadline: input.submissionDeadline
      ? formatDisplayDate(input.submissionDeadline)
      : '',
  };
}
