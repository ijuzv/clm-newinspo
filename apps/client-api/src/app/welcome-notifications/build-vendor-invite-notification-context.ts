import { formatDisplayDate } from '../workflow-notifications/build-notification-context.js';

/** Placeholders for DB template code `vendor_invite`. */
export function buildVendorInviteNotificationContext(input: {
  recipientName: string;
  email: string;
  rfpName: string;
  organisationName: string;
  submissionDeadline: Date;
}): Record<string, unknown> {
  const proposalsLink = buildProposalsLink();
  const actionLinkHtml = buildProposalsLinkButton(proposalsLink);
  const organisationName = input.organisationName.trim();
  const rfpName = input.rfpName.trim();

  return {
    recipient_name: input.recipientName.trim(),
    email: input.email.trim(),
    rfp_name: rfpName,
    organization_name: organisationName,
    organisation_name: organisationName,
    submission_deadline: formatDisplayDate(input.submissionDeadline),
    redirect_link: proposalsLink,
    action_link: proposalsLink,
    login_link: proposalsLink,
    action_link_html: actionLinkHtml,
  };
}

function buildAppBaseUrl(): string {
  return (
    process.env.CLIENT_WEB_ORIGIN?.replace(/\/$/, '') ||
    process.env.CLM_APP_BASE_URL?.replace(/\/$/, '') ||
    process.env.VITE_APP_URL?.replace(/\/$/, '') ||
    'http://localhost:4200'
  );
}

function buildProposalsLink(): string {
  return `${buildAppBaseUrl()}/proposals`;
}

function buildProposalsLinkButton(
  href: string,
  label = 'View RFP',
): string {
  return (
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:12px 0;">` +
    `<tr><td style="border-radius:6px;background-color:#6366f1;">` +
    `<a href="${href}" style="display:inline-block;padding:8px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:6px;">${escapeAttr(label)}</a>` +
    `</td></tr></table>`
  );
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
