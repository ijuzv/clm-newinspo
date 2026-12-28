/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/rfp-deadline.check.ts
 */
import assert from 'node:assert/strict';
import { RFP_STATUS } from './rfp-status.js';
import {
  closeAfterDeadlineNextStatus,
  isExtendableRfpStatus,
  isValidExtensionDate,
  nextStatusAfterDeadlineExtend,
  parseUtcDateOnly,
  shouldExpireInvitationsOnClose,
  toUtcDateOnly,
} from './rfp-deadline.js';
import {
  rfpCloseAt,
  shouldScheduleRfpClose,
  shouldScheduleRfpOpen,
} from '../scheduled-jobs/scheduled-jobs.helpers.js';

const today = new Date('2026-08-21T12:00:00.000Z');
const todayOnly = toUtcDateOnly(today);
assert.equal(todayOnly.toISOString(), '2026-08-21T00:00:00.000Z');

assert.equal(parseUtcDateOnly('2026-09-01')?.toISOString(), '2026-09-01T00:00:00.000Z');
assert.equal(parseUtcDateOnly('not-a-date'), null);
assert.equal(parseUtcDateOnly(''), null);

const oldDeadline = new Date('2026-08-20T00:00:00.000Z');
assert.equal(
  isValidExtensionDate(new Date('2026-08-22T00:00:00.000Z'), today, oldDeadline),
  true,
);
assert.equal(
  isValidExtensionDate(new Date('2026-08-21T00:00:00.000Z'), today, oldDeadline),
  false,
  'must be strictly after today',
);
assert.equal(
  isValidExtensionDate(new Date('2026-08-20T00:00:00.000Z'), today, oldDeadline),
  false,
  'must be strictly after old deadline',
);

assert.equal(isExtendableRfpStatus(RFP_STATUS.OPEN), true);
assert.equal(isExtendableRfpStatus(RFP_STATUS.NO_PROPOSALS_RECEIVED), true);
assert.equal(isExtendableRfpStatus(RFP_STATUS.PUBLISHED), false);
assert.equal(isExtendableRfpStatus(RFP_STATUS.UNDER_EVALUATION), false);
assert.equal(
  nextStatusAfterDeadlineExtend(RFP_STATUS.NO_PROPOSALS_RECEIVED),
  RFP_STATUS.PUBLISHED,
);
assert.equal(nextStatusAfterDeadlineExtend(RFP_STATUS.OPEN), RFP_STATUS.OPEN);

assert.equal(
  closeAfterDeadlineNextStatus([]),
  RFP_STATUS.NO_PROPOSALS_RECEIVED,
);
assert.equal(
  closeAfterDeadlineNextStatus(['open', 'withdrawn', 'declined']),
  RFP_STATUS.NO_PROPOSALS_RECEIVED,
);
assert.equal(
  closeAfterDeadlineNextStatus(['open', 'draft']),
  RFP_STATUS.NO_PROPOSALS_RECEIVED,
);
assert.equal(
  closeAfterDeadlineNextStatus(['open', 'submitted']),
  RFP_STATUS.UNDER_EVALUATION,
);
assert.equal(
  closeAfterDeadlineNextStatus(['pending_approval']),
  RFP_STATUS.UNDER_EVALUATION,
);
assert.equal(shouldExpireInvitationsOnClose(RFP_STATUS.UNDER_EVALUATION), true);
assert.equal(
  shouldExpireInvitationsOnClose(RFP_STATUS.NO_PROPOSALS_RECEIVED),
  false,
);

const nowNoon = new Date('2026-08-21T12:00:00.000Z');
const deadline = new Date('2026-08-20T00:00:00.000Z');
assert.equal(rfpCloseAt(deadline)?.toISOString(), '2026-08-21T00:00:00.000Z');
assert.equal(
  shouldScheduleRfpClose(
    {
      id: 'r',
      isActive: true,
      rfpStatus: 'open',
      submissionStartDate: null,
      submissionDeadline: deadline,
    },
    new Date('2026-08-20T12:00:00.000Z'),
  ),
  true,
);
assert.equal(
  shouldScheduleRfpClose(
    {
      id: 'r',
      isActive: true,
      rfpStatus: 'open',
      submissionStartDate: null,
      submissionDeadline: deadline,
    },
    new Date('2026-08-21T00:00:00.000Z'),
  ),
  false,
);
assert.equal(
  shouldScheduleRfpOpen(
    {
      id: 'r',
      isActive: true,
      rfpStatus: 'published',
      submissionStartDate: new Date('2026-08-25T00:00:00.000Z'),
      submissionDeadline: deadline,
    },
    nowNoon,
  ),
  true,
);
assert.equal(
  shouldScheduleRfpOpen(
    {
      id: 'r',
      isActive: true,
      rfpStatus: 'published',
      submissionStartDate: new Date('2026-08-21T00:00:00.000Z'),
      submissionDeadline: deadline,
    },
    nowNoon,
  ),
  false,
);
const extended = new Date('2026-09-15T00:00:00.000Z');
assert.equal(rfpCloseAt(extended)?.toISOString(), '2026-09-16T00:00:00.000Z');

console.log('rfp-deadline.check.ts: ok');
