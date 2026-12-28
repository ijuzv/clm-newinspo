import { RFP_STATUS, RFP_VENDOR_INVITATION_STATUS } from '../rfp-status.js';
import { RFP_DETAIL_TAB_TYPES, type RfpDetailTabType } from './constants/tab-types.js';
import { dateOnlyIso, toUtcDateOnly } from '../rfp-deadline.js';

type InviteVendorWarningInput = {
  tabType: RfpDetailTabType;
  actorProfileId: string;
  createdBy: string | null;
  rfpStatus: string | null;
  submissionStartDate: Date | null;
  submissionDeadline: Date | null;
  publishedAt: Date | null;
  invitationStatuses: Array<string | null>;
};

export type InviteVendorWarningOutput = {
  canInviteVendor: boolean;
  isInviteVendorWarning: boolean;
  inviteVendorWarningMessage: string | null;
};

export function resolveInviteVendorWarning(
  input: InviteVendorWarningInput,
): InviteVendorWarningOutput {
  const canInviteVendor =
    input.tabType === RFP_DETAIL_TAB_TYPES.MY_REQUEST &&
    input.createdBy === input.actorProfileId &&
    input.rfpStatus === RFP_STATUS.PUBLISHED &&
    input.invitationStatuses.some(
      (status) => status === RFP_VENDOR_INVITATION_STATUS.OPEN,
    );

  if (!canInviteVendor) {
    return {
      canInviteVendor: false,
      isInviteVendorWarning: false,
      inviteVendorWarningMessage: null,
    };
  }

  const start = input.submissionStartDate
    ? toUtcDateOnly(input.submissionStartDate)
    : null;
  const completedAt = input.publishedAt ? toUtcDateOnly(input.publishedAt) : null;
  if (!start || !completedAt || completedAt.getTime() <= start.getTime()) {
    return {
      canInviteVendor: true,
      isInviteVendorWarning: false,
      inviteVendorWarningMessage: null,
    };
  }

  const gapDays = Math.floor(
    (completedAt.getTime() - start.getTime()) / (24 * 60 * 60 * 1000),
  );
  const endText = input.submissionDeadline
    ? dateOnlyIso(input.submissionDeadline)
    : 'not_set';
  return {
    canInviteVendor: true,
    isInviteVendorWarning: true,
    inviteVendorWarningMessage:
      `Actual start date=${dateOnlyIso(start)}, but RFP workflow completed by=${dateOnlyIso(completedAt)}, ` +
      `Actual end date=${endText}, so the difference gap is ${gapDays} day(s). ` +
      'Do you want to continue sending the invitation or extend the deadline (end date)?',
  };
}
