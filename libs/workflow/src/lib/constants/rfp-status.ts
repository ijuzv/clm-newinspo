/**
 * RFP parent statuses. Values match Prisma `rfp_status` (DB enum uses spaces).
 * Cross-layer mapping: docs/status-vocabulary.md
 * Canonical source: `@clm/workflow` (`libs/workflow/src/lib/constants/rfp-status.ts`).
 */
export const RFP_STATUS = {
  DRAFT: 'draft',
  /** Transient before pending_approval so history can emit initiated/reinitiated. */
  SUBMITTED: 'submitted',
  PENDING_APPROVAL: 'pending_approval',
  PUBLISHED: 'published',
  OPEN: 'open',
  REFER_BACK: 'refer_back',
  CLOSED: 'closed',
  NO_PROPOSALS_RECEIVED: 'no_proposals_received',
  UNDER_EVALUATION: 'under_evaluation',
  AWARDED: 'awarded',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
  PREAWARDAPPROVAL: 'preaward_approval',
} as const;

export type RfpStatus = (typeof RFP_STATUS)[keyof typeof RFP_STATUS];

/** Persist path — not an `rfp_status` value. */
export const RFP_SAVE_INTENT = {
  DRAFT: 'draft',
  SUBMIT: 'submit',
} as const;

export type RfpSaveIntent =
  (typeof RFP_SAVE_INTENT)[keyof typeof RFP_SAVE_INTENT];

/** Prisma `vendor_invitation_status`. Null on save until the open cron. */
export const RFP_VENDOR_INVITATION_STATUS = {
  OPEN: 'open',
  INVITED: 'invited',
  VIEWED: 'viewed',
  RESPONDED: 'responded',
  DECLINED: 'declined',
  EXPIRED: 'expired',
} as const;

export type RfpVendorInvitationStatus =
  (typeof RFP_VENDOR_INVITATION_STATUS)[keyof typeof RFP_VENDOR_INVITATION_STATUS];

/** Prisma `rfp_start_source` on rfpSubmissions. NULL in DB = not started. */
export const RFP_START_SOURCE = {
  MANUAL: 'manual',
  SYSTEM: 'system',
} as const;

export type RfpStartSource =
  (typeof RFP_START_SOURCE)[keyof typeof RFP_START_SOURCE];
