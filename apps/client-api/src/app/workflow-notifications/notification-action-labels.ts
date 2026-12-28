/**
 * Button text for a notification template code.
 * fromLabel = previous label. toLabel = label sent on the email.
 * toLabel null = no button (do not fall back to "Review contract").
 */
const NOTIFICATION_ACTION_LABELS: Record<
  string,
  { fromLabel: string; toLabel: string | null }
> = {
  approved: { fromLabel: 'View contract', toLabel: 'View Request' },
  auto_approved: { fromLabel: 'View contract', toLabel: 'View Request' },
  clarification_raised: { fromLabel: 'Respond', toLabel: 'View Clarification' },
  clarification_responded: {
    fromLabel: 'View response',
    toLabel: 'View Clarification',
  },
  completed: {
    fromLabel: 'Upload contract',
    toLabel: 'View Details',
  },
  contract_creation_required: {
    fromLabel: 'Create contract',
    toLabel: 'Create Contract',
  },
  delegate_user_disabled: { fromLabel: '-', toLabel: null },
  delegate_user_enabled_always: {
    fromLabel: 'Open approvals',
    toLabel: 'Open approvals',
  },
  delegate_user_enabled_until: {
    fromLabel: 'Open approvals',
    toLabel: 'Open approvals',
  },
  escalated: { fromLabel: 'Review approval', toLabel: 'Review Request' },
  esign_declined: { fromLabel: 'View contract', toLabel: 'View Request' },
  esign_expired: { fromLabel: 'Resend signature', toLabel: 'Resend signature' },
  esign_invite: { fromLabel: 'Sign document', toLabel: 'Sign document' },
  esign_trigger: { fromLabel: 'Sign document', toLabel: 'Sign document' },
  evaluation_final_award_escalation: {
    fromLabel: 'Review award',
    toLabel: 'Review Award',
  },
  evaluation_pending: {
    fromLabel: 'Start evaluation',
    toLabel: 'Start Evaluation / Review Proposals',
  },
  evaluator_clarification_requested: {
    fromLabel: 'Respond',
    toLabel: 'View Clarification',
  },
  evaluator_clarification_responded: {
    fromLabel: 'View response',
    toLabel: 'View Response',
  },
  executed: { fromLabel: 'View contract', toLabel: 'View contract' },
  pending: { fromLabel: 'Review request', toLabel: 'Review Request' },
  proposal_awarded: { fromLabel: 'View award', toLabel: 'View award' },
  proposal_declined: { fromLabel: 'View RFP', toLabel: 'View RFP' },
  proposal_not_selected: { fromLabel: 'View result', toLabel: 'View Proposal' },
  proposal_submission_closed: {
    fromLabel: 'View proposals',
    toLabel: 'View RFP',
  },
  referback: { fromLabel: 'Revise request', toLabel: 'Review Request' },
  rejected: { fromLabel: 'View request', toLabel: 'View Request' },
  rfp_auto_approved: { fromLabel: 'View RFP', toLabel: 'View RFP' },
  rfp_cancelled: { fromLabel: 'View RFP', toLabel: 'View RFP' },
  rfp_escalated: { fromLabel: 'Review RFP', toLabel: 'Review RFP' },
  rfp_deadline_extended: { fromLabel: 'View RFP', toLabel: 'View RFP' },
  rfp_manual_invite_deadline_passed: {
    fromLabel: 'Extend deadline',
    toLabel: 'View RFP',
  },
  rfp_manual_invite_reminder: {
    fromLabel: 'Invite vendors',
    toLabel: 'Invite Vendors',
  },
  rfp_no_proposals: { fromLabel: 'View RFP', toLabel: 'View RFP' },
  rfp_pending: { fromLabel: 'Review RFP', toLabel: 'Review RFP' },
  rfp_published: { fromLabel: 'View RFP', toLabel: 'View RFP' },
  rfp_refer_back: { fromLabel: 'Revise RFP', toLabel: 'Review RFP' },
  rfp_rejected: { fromLabel: 'View RFP', toLabel: 'View RFP' },
  organisation_nda_updated: { fromLabel: 'Review NDA', toLabel: 'Review NDA' },
  organisation_nda_uploaded: { fromLabel: 'Review NDA', toLabel: 'Review NDA' },
  vendor_evaluation_window_closed: { fromLabel: '-', toLabel: 'View RFP' },
  vendor_nda_rejected: { fromLabel: 'Upload NDA', toLabel: 'Upload NDA' },
  vendor_nda_uploaded: { fromLabel: 'Review NDA', toLabel: 'Review NDA' },
  vendor_invite: { fromLabel: 'Sign in', toLabel: 'View RFP' },
  vendor_onboard: { fromLabel: 'Sign in', toLabel: 'Sign In' },
  vendor_reminder: { fromLabel: 'Submit proposal', toLabel: 'Submit proposal' },
  vendor_submission_closed: { fromLabel: '-', toLabel: 'View RFP' },
  welcome: { fromLabel: 'Sign in', toLabel: 'Sign In' },
};

/**
 * Body has no link. The shell button must sit above "Regards",
 * and only for these codes — other mails keep the button after the body.
 */
const CTA_BEFORE_SIGNOFF = new Set([
  'delegate_user_enabled_always',
  'delegate_user_enabled_until',
  'esign_declined',
  'escalated',
  'proposal_declined',
  'referback',
  'rejected',
  'rfp_deadline_extended',
  'rfp_no_proposals',
  'vendor_invite',
]);

/** Body link is the button. Do not add a second one from action_link. */
const SKIP_SHELL_CTA = new Set(['vendor_onboard']);

export function clientNotificationTypeCodes(): string[] {
  return Object.keys(NOTIFICATION_ACTION_LABELS);
}

/** Stamp context so the email shell uses this type's toLabel, or none. */
export function applyNotificationActionLabel(
  context: Record<string, unknown>,
  templateCode: string,
): void {
  if (!Object.prototype.hasOwnProperty.call(NOTIFICATION_ACTION_LABELS, templateCode)) {
    return;
  }
  const { toLabel } = NOTIFICATION_ACTION_LABELS[templateCode];
  if (!toLabel) {
    delete context.actionLabel;
    delete context.ctaBeforeSignoff;
    delete context.skipShellCta;
    context.hideActionButton = true;
    return;
  }
  context.actionLabel = toLabel;
  delete context.hideActionButton;
  if (CTA_BEFORE_SIGNOFF.has(templateCode)) {
    context.ctaBeforeSignoff = true;
  } else {
    delete context.ctaBeforeSignoff;
  }
  if (SKIP_SHELL_CTA.has(templateCode)) {
    context.skipShellCta = true;
  } else {
    delete context.skipShellCta;
  }
}
