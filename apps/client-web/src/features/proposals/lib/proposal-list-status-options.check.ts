/**
 * Run: pnpm exec tsx apps/client-web/src/features/proposals/lib/proposal-list-status-options.check.ts
 */
import assert from 'node:assert/strict';
import { PROPOSAL_STATUS } from '@clm/workflow';
import { proposalListStatusValues } from './proposal-list-status-options.js';

assert.deepEqual(proposalListStatusValues(true), [
  PROPOSAL_STATUS.OPEN,
  PROPOSAL_STATUS.DRAFT,
  PROPOSAL_STATUS.SUBMITTED,
  PROPOSAL_STATUS.UNDER_REVIEW,
  PROPOSAL_STATUS.NEED_CLARIFICATION,
  PROPOSAL_STATUS.CANCELLED,
]);
assert.deepEqual(proposalListStatusValues(false), [
  PROPOSAL_STATUS.SUBMITTED,
  PROPOSAL_STATUS.UNDER_REVIEW,
  PROPOSAL_STATUS.NEED_CLARIFICATION,
  PROPOSAL_STATUS.CANCELLED,
]);
assert.ok(!proposalListStatusValues(false).includes(PROPOSAL_STATUS.DRAFT));
assert.ok(!proposalListStatusValues(false).includes(PROPOSAL_STATUS.OPEN));
assert.ok(!proposalListStatusValues(true).includes(PROPOSAL_STATUS.SELECTED));

console.log('proposal-list-status-options.check: ok');
