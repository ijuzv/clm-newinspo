/**
 * Seeded codes in notifications.notificationTemplateTypes.
 * Must match notification builder type codes for DB template lookup.
 *
 * SLA types: change `name` / `code` here only — emit + cron jobs read from these.
 */
export const SLA_NOTIFICATION_TEMPLATE = {
  AUTO_APPROVED: {
    name: 'Auto Approved',
    code: 'auto_approved',
  },
  ESCALATED: {
    name: 'Escalated',
    code: 'escalated',
  },
} as const;

export type SlaNotificationTemplateKey =
  keyof typeof SLA_NOTIFICATION_TEMPLATE;

export const WORKFLOW_NOTIFICATION_TEMPLATE_CODE = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  REFER_BACK: 'referback',
  COMPLETED: 'completed',
  EXECUTED: 'executed',
  AUTO_APPROVED: SLA_NOTIFICATION_TEMPLATE.AUTO_APPROVED.code,
  ESCALATED: SLA_NOTIFICATION_TEMPLATE.ESCALATED.code,
  ESIGN_INVITE: 'esign_invite',
  ESIGN_DECLINED: 'esign_declined',
  ESIGN_EXPIRED: 'esign_expired',
  ESIGN_TRIGGER: 'esign_trigger',
} as const;

export type WorkflowNotificationTemplateCode =
  (typeof WORKFLOW_NOTIFICATION_TEMPLATE_CODE)[keyof typeof WORKFLOW_NOTIFICATION_TEMPLATE_CODE];

/** Profile delegate assignment — same DB table as workflow template types. */
export const DELEGATE_NOTIFICATION_TEMPLATE_CODE = {
  ENABLED_ALWAYS: 'delegate_user_enabled_always',
  ENABLED_UNTIL: 'delegate_user_enabled_until',
  DISABLED: 'delegate_user_disabled',
} as const;

export type DelegateNotificationTemplateCode =
  (typeof DELEGATE_NOTIFICATION_TEMPLATE_CODE)[keyof typeof DELEGATE_NOTIFICATION_TEMPLATE_CODE];

/** User lifecycle — type/keywords seeded by data team in notificationTemplateTypes. */
export const USER_NOTIFICATION_TEMPLATE_CODE = {
  WELCOME: 'welcome',
} as const;

export const VENDOR_NOTIFICATION_TEMPLATE_CODE = {
  ONBOARD: 'vendor_onboard',
  INVITE: 'vendor_invite',
  PROPOSAL_DECLINED: 'proposal_declined',
  PROPOSAL_WITHDRAWN: 'proposal_withdrawn',
  NO_PROPOSALS: 'rfp_no_proposals',
  DEADLINE_EXTENDED: 'rfp_deadline_extended',
  /** Data team seeds the template; emit skips when missing. */
  RFP_CANCELLED: 'rfp_cancelled',
  CLARIFICATION_RAISED: 'clarification_raised',
  CLARIFICATION_RESPONDED: 'clarification_responded',
  EVALUATOR_CLARIFICATION_RESPONDED: 'evaluator_clarification_responded',
  REMINDER: 'vendor_reminder',
  SUBMISSION_CLOSED: 'vendor_submission_closed',
  /**
   * Requestor early-starts evaluation while vendor invitation is still invited/viewed.
   * Seeded in V140.
   */
  EVALUATION_WINDOW_CLOSED: 'vendor_evaluation_window_closed',
  /** Tenant admin first NDA — vendors. Seeded in V32. */
  ORGANISATION_NDA_UPLOADED: 'organisation_nda_uploaded',
  /** Tenant admin replaced the NDA — vendors. Seeded in V32. */
  ORGANISATION_NDA_UPDATED: 'organisation_nda_updated',
  /** Vendor first signed NDA — tenant admins. Seeded in V32. */
  VENDOR_NDA_UPLOADED: 'vendor_nda_uploaded',
  /** Admin rejected a vendor's signed NDA. Seeded in V37. */
  VENDOR_NDA_REJECTED: 'vendor_nda_rejected',
} as const;

export type UserNotificationTemplateCode =
  (typeof USER_NOTIFICATION_TEMPLATE_CODE)[keyof typeof USER_NOTIFICATION_TEMPLATE_CODE];

export type VendorNotificationTemplateCode =
  (typeof VENDOR_NOTIFICATION_TEMPLATE_CODE)[keyof typeof VENDOR_NOTIFICATION_TEMPLATE_CODE];

/** RFP publish-approval workflow — seeded in notifications.notificationTemplateTypes. */
export const RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE = {
  PENDING: 'rfp_pending',
  REFER_BACK: 'rfp_refer_back',
  REJECTED: 'rfp_rejected',
  PUBLISHED: 'rfp_published',
  AUTO_APPROVED: 'rfp_auto_approved',
  ESCALATED: 'rfp_escalated',
  /** Start date passed; deadline still open; requestor must manually invite. */
  MANUAL_INVITE_REMINDER: 'rfp_manual_invite_reminder',
  /** Start date passed; deadline already past; requestor must extend + invite. */
  MANUAL_INVITE_DEADLINE_PASSED: 'rfp_manual_invite_deadline_passed',
} as const;

export type RfpWorkflowNotificationTemplateCode =
  (typeof RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE)[keyof typeof RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE];

/** Post-award proposal / contract notifications — seeded in notificationTemplateTypes. */
export const PROPOSAL_AWARD_NOTIFICATION_TEMPLATE_CODE = {
  AWARDED: 'proposal_awarded',
  NOT_SELECTED: 'proposal_not_selected',
  CONTRACT_CREATION_REQUIRED: 'contract_creation_required',
} as const;

export type ProposalAwardNotificationTemplateCode =
  (typeof PROPOSAL_AWARD_NOTIFICATION_TEMPLATE_CODE)[keyof typeof PROPOSAL_AWARD_NOTIFICATION_TEMPLATE_CODE];

/** Proposal evaluation workflow — seeded in notificationTemplateTypes. */
export const EVALUATION_NOTIFICATION_TEMPLATE_CODE = {
  PENDING: 'evaluation_pending',
  CLARIFICATION_REQUESTED: 'evaluator_clarification_requested',
  FINAL_AWARD_ESCALATION: 'evaluation_final_award_escalation',
} as const;

/** Post-deadline submission summary — seeded in notificationTemplateTypes. */
export const RFP_SUBMISSION_NOTIFICATION_TEMPLATE_CODE = {
  CLOSED: 'proposal_submission_closed',
} as const;

export type RfpSubmissionNotificationTemplateCode =
  (typeof RFP_SUBMISSION_NOTIFICATION_TEMPLATE_CODE)[keyof typeof RFP_SUBMISSION_NOTIFICATION_TEMPLATE_CODE];

export type EvaluationNotificationTemplateCode =
  (typeof EVALUATION_NOTIFICATION_TEMPLATE_CODE)[keyof typeof EVALUATION_NOTIFICATION_TEMPLATE_CODE];
