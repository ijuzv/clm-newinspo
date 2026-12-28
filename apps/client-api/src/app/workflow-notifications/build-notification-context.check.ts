/**
 * Run: npx tsx apps/client-api/src/app/workflow-notifications/build-notification-context.check.ts
 */
import assert from 'node:assert/strict';
import {
  buildSlaSentence,
  buildWorkflowNotificationContext,
} from './build-notification-context.js';

const ctx = buildWorkflowNotificationContext({
  formId: 'sub-1',
  formSubmissionsCode: 'ACME-00042',
  formTitle: 'QA TEST 1',
  requestorName: 'Alex',
  approverName: 'Mohan',
  rejectionReason: 'Missing doc',
  submittedDate: new Date('2026-07-15T00:00:00.000Z'),
  vendorName: 'Acme Supplies Ltd',
});

assert.equal(ctx.vendor_name, 'Acme Supplies Ltd');
assert.equal(ctx.contract_id, 'ACME-00042');
assert.equal(ctx.reason, 'Missing doc');
assert.equal(ctx.requester_name, 'Alex');
assert.equal(ctx.approver_name, 'Mohan');
assert.equal(ctx.sla, '');
assert.equal(ctx.redirect_link, ctx.action_link);
assert.match(String(ctx.action_link), /^https?:\/\/.+\/contracts\/sub-1\?tabType=myApprovals$/);
const requestorDone = buildWorkflowNotificationContext({
  formId: 'sub-1',
  formTitle: 'QA TEST 1',
  requestorName: 'Alex',
  approverName: null,
  rejectionReason: null,
  submittedDate: new Date('2026-07-15T00:00:00.000Z'),
  tab: 'myRequest',
});
assert.match(String(requestorDone.action_link), /tabType=myRequest$/);
assert.match(String(ctx.action_link_html), /Review contract/);
assert.match(String(ctx.action_link_html), /href="https?:\/\//);
assert.equal(ctx.requestor_name, undefined);
assert.equal(ctx.rejection_reason, undefined);

assert.equal(buildSlaSentence({ slaEnabled: false }), '');
assert.equal(
  buildSlaSentence({
    slaEnabled: true,
    slaExceedsAt: null,
    slaAutoApproveEnabled: true,
  }),
  '',
);

const exceeds = new Date('2026-07-20T14:30:00.000Z');
assert.equal(
  buildSlaSentence({
    slaEnabled: true,
    slaExceedsAt: exceeds,
    slaAutoApproveEnabled: true,
  }),
  'If no action is taken by 20/07/2026 14:30 UTC, this request will be automatically approved.',
);
assert.equal(
  buildSlaSentence({
    slaEnabled: true,
    slaExceedsAt: exceeds,
    slaEsclateToManager: true,
  }),
  'If this request is not approved by 20/07/2026 14:30 UTC, it will be escalated to your reporting manager.',
);
assert.equal(
  buildSlaSentence({
    slaEnabled: true,
    slaExceedsAt: exceeds,
    slaAutoApproveEnabled: true,
    slaEsclateToManager: true,
  }),
  'If no action is taken by 20/07/2026 14:30 UTC, this request will be automatically approved. If this request is not approved by 20/07/2026 14:30 UTC, it will be escalated to your reporting manager.',
);

const withSla = buildWorkflowNotificationContext({
  formId: 'sub-1',
  formSubmissionsCode: 'ACME-00042',
  formTitle: 'QA TEST 1',
  requestorName: 'Alex',
  approverName: null,
  rejectionReason: null,
  submittedDate: new Date('2026-07-15T00:00:00.000Z'),
  vendorName: 'Acme',
  slaEnabled: true,
  slaExceedsAt: exceeds,
  slaAutoApproveEnabled: true,
});
assert.match(String(withSla.sla), /automatically approved/);

console.log('build-notification-context.check: ok');
