/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/manual-invite-reminder.check.ts
 */
import assert from 'node:assert/strict';
import { RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';
import {
  manualInviteReminderTemplateCode,
  resolveManualInviteReminderKind,
} from './manual-invite-reminder.js';

const today = new Date('2026-09-10T00:00:00.000Z');

assert.equal(
  resolveManualInviteReminderKind({
    rfpStatus: 'published',
    submissionStartDate: new Date('2026-09-05T00:00:00.000Z'),
    submissionDeadline: new Date('2026-09-30T00:00:00.000Z'),
    hasOpenInvitations: true,
    today,
  }),
  'reminder',
);

assert.equal(
  resolveManualInviteReminderKind({
    rfpStatus: 'published',
    submissionStartDate: new Date('2026-09-05T00:00:00.000Z'),
    submissionDeadline: new Date('2026-09-08T00:00:00.000Z'),
    hasOpenInvitations: true,
    today,
  }),
  'deadline_passed',
);

assert.equal(
  resolveManualInviteReminderKind({
    rfpStatus: 'published',
    submissionStartDate: new Date('2026-09-12T00:00:00.000Z'),
    submissionDeadline: new Date('2026-09-30T00:00:00.000Z'),
    hasOpenInvitations: true,
    today,
  }),
  null,
);

assert.equal(
  resolveManualInviteReminderKind({
    rfpStatus: 'open',
    submissionStartDate: new Date('2026-09-05T00:00:00.000Z'),
    submissionDeadline: new Date('2026-09-30T00:00:00.000Z'),
    hasOpenInvitations: true,
    today,
  }),
  null,
);

assert.equal(
  resolveManualInviteReminderKind({
    rfpStatus: 'published',
    submissionStartDate: new Date('2026-09-05T00:00:00.000Z'),
    submissionDeadline: new Date('2026-09-30T00:00:00.000Z'),
    hasOpenInvitations: false,
    today,
  }),
  null,
);

assert.equal(
  manualInviteReminderTemplateCode('reminder'),
  RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE.MANUAL_INVITE_REMINDER,
);
assert.equal(
  manualInviteReminderTemplateCode('deadline_passed'),
  RFP_WORKFLOW_NOTIFICATION_TEMPLATE_CODE.MANUAL_INVITE_DEADLINE_PASSED,
);

console.log('manual-invite-reminder.check.ts: ok');
