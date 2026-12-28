import assert from 'node:assert/strict';
import { RFP_STATUS, RFP_VENDOR_INVITATION_STATUS } from '../rfp-status.js';
import { RFP_DETAIL_TAB_TYPES } from './constants/tab-types.js';
import { resolveInviteVendorWarning } from './invite-vendor-access.js';

const base = {
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  actorProfileId: 'user-1',
  createdBy: 'user-1',
  rfpStatus: RFP_STATUS.PUBLISHED,
  submissionStartDate: new Date('2026-09-05T00:00:00.000Z'),
  submissionDeadline: new Date('2026-09-30T00:00:00.000Z'),
  invitationStatuses: [RFP_VENDOR_INVITATION_STATUS.OPEN],
};

const noWarning = resolveInviteVendorWarning({
  ...base,
  publishedAt: new Date('2026-09-03T00:00:00.000Z'),
});
assert.equal(noWarning.canInviteVendor, true);
assert.equal(noWarning.isInviteVendorWarning, false);
assert.equal(noWarning.inviteVendorWarningMessage, null);

const withWarning = resolveInviteVendorWarning({
  ...base,
  publishedAt: new Date('2026-09-10T00:00:00.000Z'),
});
assert.equal(withWarning.canInviteVendor, true);
assert.equal(withWarning.isInviteVendorWarning, true);
assert.equal(
  withWarning.inviteVendorWarningMessage?.includes('difference gap is 5 day(s)'),
  true,
);

const noPermission = resolveInviteVendorWarning({
  ...base,
  actorProfileId: 'other-user',
  publishedAt: new Date('2026-09-10T00:00:00.000Z'),
});
assert.equal(noPermission.canInviteVendor, false);
assert.equal(noPermission.isInviteVendorWarning, false);
assert.equal(noPermission.inviteVendorWarningMessage, null);

const noOpenInvites = resolveInviteVendorWarning({
  ...base,
  invitationStatuses: [RFP_VENDOR_INVITATION_STATUS.INVITED, null],
  publishedAt: new Date('2026-09-10T00:00:00.000Z'),
});
assert.equal(noOpenInvites.canInviteVendor, false);

console.log('invite-vendor-access.check.ts: ok');
