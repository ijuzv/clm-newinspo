/**
 * Run: npx tsx apps/client-api/src/app/ask-ai/proposal/data/package-proposal-list.check.ts
 */
import assert from 'node:assert/strict';
import { packageProposalRows } from './package-proposal-list.js';

const packed = packageProposalRows(
  [
    {
      totalRowCount: 4,
      proposalSubmissionId: '019f7135-2e57-7630-8cd7-af4f355204c2',
      proposalCode: 'PRP-0018',
      proposalStatus: 'selected',
      proposalAmount: '12500.50',
      showPricingCriteria: true,
      proposalSubmissionDate: new Date('2026-09-24T00:00:00.000Z'),
      clarificationEndDate: new Date('2026-10-01T00:00:00.000Z'),
      vendorInvitationSent: 'manual',
      proposalEvaluationStarted: 'system',
      roleName: 'Finance',
      isCurrentApprover: false,
      isFinalApprover: false,
      levelOrder: 1,
      approvalStatus: 'approved',
      evaluationScores: '{"a":1}',
      clarifications: [{ status: 'open', subject: 'test' }],
      declaration: true,
      evaluationDate: new Date(),
    },
    {
      totalRowCount: 4,
      proposalSubmissionId: '019f7135-2e57-7630-8cd7-af4f355204c2',
      proposalCode: 'PRP-0018',
      proposalStatus: 'selected',
      proposalAmount: '12500.50',
      roleName: 'EGM',
      isCurrentApprover: true,
      isFinalApprover: false,
      levelOrder: 2,
      approvalStatus: 'pending',
    },
    {
      totalRowCount: 4,
      proposalSubmissionId: '019f7135-2e57-7630-8cd7-af4f355204c2',
      proposalCode: 'PRP-0018',
      proposalStatus: 'selected',
      proposalAmount: '12500.50',
      roleName: 'Legal',
      isCurrentApprover: false,
      isFinalApprover: true,
      levelOrder: 3,
      approvalStatus: 'upcoming',
    },
  ],
  { isCurrentApprover: true, roleName: 'EGM' },
);

assert.equal(packed.totalSubmissions, 4);
assert.equal(packed.items.length, 1);
const item = packed.items[0]!;
assert.equal(item.proposalSubmissionId, '019f7135-2e57-7630-8cd7-af4f355204c2');
assert.equal(item.proposalCode, 'PRP-0018');
assert.equal(item.proposalAmount, 12500.5);
assert.equal(item.proposalSubmissionDate, '2026-09-24');
assert.equal(item.clarificationEndDate, '2026-10-01');
assert.equal(item.vendorInvitationSent, 'manual');
assert.equal(item.showPricingCriteria, true);
assert.deepEqual(item.evaluationScores, { a: 1 });
assert.equal('declaration' in item, false);
assert.equal('evaluationDate' in item, false);
const levels = item.workflowLevels as Array<{
  levelOrder: number | null;
  roleName: string | null;
  matchesAsk: boolean;
}>;
assert.equal(levels.length, 3);
assert.equal(levels[0]!.matchesAsk, false);
assert.equal(levels[1]!.matchesAsk, true);
assert.equal(levels[2]!.matchesAsk, false);

const two = packageProposalRows([
  { totalRowCount: 2, proposalSubmissionId: 'a', proposalCode: 'PRP-A', levelOrder: 1 },
  { totalRowCount: 2, proposalSubmissionId: 'b', proposalCode: 'PRP-B', levelOrder: 1 },
  { totalRowCount: 2, proposalSubmissionId: 'a', proposalCode: 'PRP-A', levelOrder: 2 },
]);
assert.equal(two.items.length, 2);
assert.equal(two.items[0]!.proposalCode, 'PRP-A');
assert.equal(two.items[1]!.proposalCode, 'PRP-B');
assert.equal((two.items[0]!.workflowLevels as unknown[]).length, 2);

console.log('package-proposal-list.check.ts: ok');
