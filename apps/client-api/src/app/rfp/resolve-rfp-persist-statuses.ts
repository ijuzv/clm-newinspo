import {
  RFP_SAVE_INTENT,
  RFP_STATUS,
  RFP_VENDOR_INVITATION_STATUS,
  type RfpSaveIntent,
  type RfpVendorInvitationStatus,
} from './rfp-status.js';
import type { RfpSaveStatus } from './rfp.mapper.js';

/**
 * Submit with workflow: write `submitted` first (history), then promote to
 * `pending_approval`. Bypass / draft unchanged.
 */
export function resolveRfpPersistStatuses(input: {
  intent: RfpSaveIntent;
  bypassWorkflow: boolean;
}): {
  writeStatus: RfpSaveStatus;
  finalStatus: RfpSaveStatus;
  mapWorkflow: boolean;
} {
  if (input.intent === RFP_SAVE_INTENT.DRAFT) {
    return {
      writeStatus: RFP_STATUS.DRAFT,
      finalStatus: RFP_STATUS.DRAFT,
      mapWorkflow: false,
    };
  }
  if (input.bypassWorkflow) {
    return {
      writeStatus: RFP_STATUS.PUBLISHED,
      finalStatus: RFP_STATUS.PUBLISHED,
      mapWorkflow: false,
    };
  }
  return {
    writeStatus: RFP_STATUS.SUBMITTED,
    finalStatus: RFP_STATUS.PENDING_APPROVAL,
    mapWorkflow: true,
  };
}

/** Invite rows ready for manual/cron open: workflow pending or bypass published. */
export function initialVendorInvitationStatus(
  rfpStatus: RfpSaveStatus,
): RfpVendorInvitationStatus | null {
  return rfpStatus === RFP_STATUS.PENDING_APPROVAL ||
    rfpStatus === RFP_STATUS.PUBLISHED
    ? RFP_VENDOR_INVITATION_STATUS.OPEN
    : null;
}
