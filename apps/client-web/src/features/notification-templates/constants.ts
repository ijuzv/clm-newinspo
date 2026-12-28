/** Sample values for template preview — keyed by placeholder name. */
export const SAMPLE_VALUES: Record<string, string> = {
  contract_id: 'CTR-2026-0042',
  vendor_name: 'Acme Supplies Ltd',
  rejection_reason: 'Missing counterparty signature',
  reason: 'Missing counterparty signature',
  action_link: 'https://clm.example.com/actions/approve/CTR-2026-0042',
  redirect_link: 'https://clm.example.com/actions/approve/CTR-2026-0042',
  submitted_date: '15/07/2026',
  request_date: '15/07/2026',
  declined_date: '16/07/2026',
  disabled_date: '29/07/2026',
  fulfilled_date: '30/07/2026',
  auto_approval_date: '15/07/2026',
  expiration_date: '20/07/2026',
  sla: 'If no action is taken by 20/07/2026 14:30 UTC, this request will be automatically approved.',
  requester_name: 'Alex Requestor',
  approver_name: 'Jordan Approver',
  signer_name: 'Sam Signer',
  decline_reason: 'Incorrect party details',
  actual_user_name: 'Ada Owner',
  delegate_user_name: 'Sam Delegate',
  start_date: '01/01/2026',
  end_date: '31/12/2026',
  recipient_name: 'Vignesh U',
  rfp_name: 'Cloud Infrastructure RFP',
  rfp_number: 'RFP-2026-0018',
  organization_name: 'Acme Corporation',
  organisation_name: 'Acme Corporation',
  submission_deadline: '18/08/2026',
  action_link_html: '<a href="https://clm.example.com/proposals">View RFP</a>',
};

/** Short help text for variable chips (tooltip). */
const VARIABLE_HELP: Record<string, string> = {
  contract_id: 'Unique ID of the contract or request.',
  vendor_name: 'Name of the vendor or counterparty.',
  rejection_reason: 'Why the request was rejected.',
  reason: 'Reason for the action (reject, refer back, etc.).',
  action_link: 'Link to open and act on the request.',
  redirect_link: 'Link that takes the user to the relevant page.',
  submitted_date: 'Date the request was submitted.',
  request_date: 'Date the e-sign or action was requested.',
  declined_date: 'Date the signer declined the e-sign.',
  disabled_date: 'Date the delegate access was disabled.',
  fulfilled_date: 'Date the process was fulfilled.',
  auto_approval_date: 'Date the request was auto-approved.',
  expiration_date: 'Deadline before escalation or expiry.',
  sla: 'SLA deadline message shown to the approver when SLA is enabled on the level.',
  requester_name: 'Person who submitted or started the request.',
  approver_name: 'Person who approved or was escalated to.',
  signer_name: 'Person invited to sign the document.',
  decline_reason: 'Why the signer declined e-sign.',
  actual_user_name: 'Account owner who set or cleared the delegate.',
  delegate_user_name: 'User acting as the delegate.',
  start_date: 'When delegate access starts.',
  end_date: 'When delegate access ends (if set).',
};

/** Tooltip: short description + example value for chip hover. */
export function variableTooltip(key: string): string {
  const help = VARIABLE_HELP[key] ?? `Inserts the ${key} value into the template.`;
  const example = SAMPLE_VALUES[key];
  return example ? `${help} Example: ${example}` : help;
}

export function variableToken(key: string): string {
  return `{{${key}}}`;
}

/** Chips from API `type.parameters` (keys without braces). */
export function chipsFromParameters(
  parameters?: string[] | null,
): Array<{ key: string }> {
  if (!parameters?.length) return [];
  return parameters.map((key) => ({ key }));
}
