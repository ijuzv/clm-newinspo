/**
 * ponytail: resolveReinitiateFlow defaults + group-level esign meta.
 * Run: npx tsx apps/client-api/src/app/common/refer-back-resubmit/apply-referback-resubmit.check.ts
 */
import assert from 'node:assert/strict';
import {
  GROUP_APPROVAL_RESOLUTION,
  REFERBACK_REINITIATE_FLOW,
} from '@clm/workflow';
import {
  isGroupResolution,
  resolveReinitiateFlow,
} from './apply-referback-resubmit.js';

assert.equal(resolveReinitiateFlow(null), REFERBACK_REINITIATE_FLOW.RESUME);
assert.equal(
  resolveReinitiateFlow('restart'),
  REFERBACK_REINITIATE_FLOW.RESTART,
);

function referbackEsignMeta(row: {
  workflowLevelId: string;
  userId: string | null;
  groupApprovalResolution: string | null;
}) {
  return {
    workflowLevelId: row.workflowLevelId,
    userId: row.userId,
    isGroupLevel: isGroupResolution(row.groupApprovalResolution),
  };
}

const single = referbackEsignMeta({
  workflowLevelId: 'level-1',
  userId: 'user-1',
  groupApprovalResolution: null,
});
assert.equal(single.isGroupLevel, false);
assert.equal(single.workflowLevelId, 'level-1');

const group = referbackEsignMeta({
  workflowLevelId: 'level-2',
  userId: 'user-2',
  groupApprovalResolution: GROUP_APPROVAL_RESOLUTION.MAJORITY,
});
assert.equal(group.isGroupLevel, true);

console.log('apply-referback-resubmit.check.ts: ok');
