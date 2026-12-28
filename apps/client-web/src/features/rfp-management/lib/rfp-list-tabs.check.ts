/**
 * Run: pnpm exec tsx apps/client-web/src/features/rfp-management/lib/rfp-list-tabs.check.ts
 */
import assert from 'node:assert/strict';
import {
  canShowRfpApprovalActions,
  canShowRfpEditAction,
  isRfpAwardedViewOnlyTab,
  parseRfpListTab,
} from './rfp-list-tabs.js';

assert.equal(parseRfpListTab('myApprovals'), 'myApprovals');
assert.equal(parseRfpListTab('nope'), undefined);
assert.equal(canShowRfpEditAction('myRequest'), true);
assert.equal(canShowRfpEditAction('myApprovals'), false);
assert.equal(canShowRfpEditAction(undefined), false);
assert.equal(canShowRfpApprovalActions('myApprovals'), true);
assert.equal(canShowRfpApprovalActions('myRequest'), false);
assert.equal(isRfpAwardedViewOnlyTab('myRequest'), true);
assert.equal(isRfpAwardedViewOnlyTab('teamApprovals'), true);
assert.equal(isRfpAwardedViewOnlyTab('myApprovedList'), true);
assert.equal(isRfpAwardedViewOnlyTab('myApprovals'), false);
assert.equal(isRfpAwardedViewOnlyTab(undefined), false);

console.log('rfp-list-tabs.check: ok');
