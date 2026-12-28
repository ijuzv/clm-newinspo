import { formatDisplayDate } from '../workflow-notifications/build-notification-context.js';

export function buildNdaNotificationContext(input: {
  recipientName: string;
  fileName: string | null;
  uploadedAt: Date;
  actionPath: string;
  vendorName?: string | null;
}): Record<string, unknown> {
  const actionLink = `${appBaseUrl()}${input.actionPath}`;
  return {
    recipient_name: input.recipientName.trim() || 'User',
    vendor_name: input.vendorName?.trim() ?? '',
    file_name: input.fileName?.trim() || 'NDA',
    uploaded_date: formatDisplayDate(input.uploadedAt),
    action_link: actionLink,
  };
}

/** Rejection mail greets the organisation. No separate vendor name field. */
export function buildNdaRejectedNotificationContext(input: {
  recipientName: string;
  reason: string;
  actionPath: string;
}): Record<string, unknown> {
  return {
    recipient_name: input.recipientName.trim() || 'Vendor',
    reason: input.reason.trim(),
    action_link: `${appBaseUrl()}${input.actionPath}`,
  };
}

function appBaseUrl(): string {
  return (
    process.env.CLIENT_WEB_ORIGIN?.replace(/\/$/, '') ||
    process.env.CLM_APP_BASE_URL?.replace(/\/$/, '') ||
    process.env.VITE_APP_URL?.replace(/\/$/, '') ||
    'http://localhost:4200'
  );
}
