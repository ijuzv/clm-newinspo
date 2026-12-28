/**
 * Placeholders for notification builder templates ({{contract_id}}, {{vendor_name}}, …).
 * Keys must match seeded notificationParams / template bodies.
 */

export type WorkflowSlaContextInput = {
  slaEnabled?: boolean | null;
  slaExceedsAt?: Date | null;
  slaAutoApproveEnabled?: boolean | null;
  slaEsclateToManager?: boolean | null;
};

export type ContractMailTab = 'myApprovals' | 'myRequest';

export function buildWorkflowNotificationContext(input: {
  formId: string;
  formSubmissionsCode?: string | null;
  formTitle: string | null;
  requestorName: string | null;
  approverName: string | null;
  rejectionReason: string | null;
  submittedDate: Date;
  vendorName?: string | null;
  /** Requestor terminal mails open My request. Approver mails stay on My approvals. */
  tab?: ContractMailTab;
} & WorkflowSlaContextInput): Record<string, unknown> {
  const submitted = formatDisplayDate(input.submittedDate);
  const tab = input.tab ?? 'myApprovals';
  const actionLink = buildActionLink(input.formId, tab);
  const actionLinkHtml = buildActionLinkButton(input.formId, 'Review contract', tab);
  return {
    contract_id: input.formSubmissionsCode?.trim() || '',
    title: input.formTitle ?? input.formId,
    contract_name: input.formTitle ?? '',
    requester_name: input.requestorName ?? '',
    approver_name: input.approverName ?? '',
    vendor_name: input.vendorName?.trim() ?? '',
    reason: input.rejectionReason ?? '',
    submitted_date: submitted,
    /** Absolute URL (Slack / plain text). */
    action_link: actionLink,
    redirect_link: actionLink,
    /**
     * Button HTML for DB email templates that interpolate {{action_link}} into
     * rich text — use this key in templates when possible; emit also swaps
     * bare URLs for the button when the body is HTML.
     */
    action_link_html: actionLinkHtml,
    sla: buildSlaSentence(input),
    workflowName: input.formTitle ?? 'Workflow',
    approvedBy: input.approverName ?? '',
  };
}

/** Empty when SLA is off or deadline missing — do not mention configuration. */
export function buildSlaSentence(input: WorkflowSlaContextInput): string {
  if (!input.slaEnabled || !input.slaExceedsAt) return '';
  const datetime = formatDisplayDateTime(input.slaExceedsAt);
  const parts: string[] = [];
  if (input.slaAutoApproveEnabled) {
    parts.push(
      `If no action is taken by ${datetime}, this request will be automatically approved.`,
    );
  }
  if (input.slaEsclateToManager) {
    parts.push(
      `If this request is not approved by ${datetime}, it will be escalated to your reporting manager.`,
    );
  }
  return parts.join(' ');
}

export function formatDisplayDate(d: Date): string {
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

export function formatDisplayDateTime(d: Date): string {
  const date = formatDisplayDate(d);
  const hours = String(d.getUTCHours()).padStart(2, '0');
  const minutes = String(d.getUTCMinutes()).padStart(2, '0');
  return `${date} ${hours}:${minutes} UTC`;
}

/** Absolute app URL for email CTAs — never return a bare id. */
export function buildActionLink(
  formId: string,
  tab: ContractMailTab = 'myApprovals',
): string {
  const base =
    process.env.CLIENT_WEB_ORIGIN?.replace(/\/$/, '') ||
    process.env.CLM_APP_BASE_URL?.replace(/\/$/, '') ||
    process.env.VITE_APP_URL?.replace(/\/$/, '') ||
    'http://localhost:4200';
  const id = encodeURIComponent(formId.trim());
  return `${base}/contracts/${id}?tabType=${tab}`;
}

/** HTML button for {{action_link}} in rich-text email templates. */
export function buildActionLinkButton(
  formId: string,
  label = 'Review contract',
  tab: ContractMailTab = 'myApprovals',
): string {
  const href = buildActionLink(formId, tab);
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
