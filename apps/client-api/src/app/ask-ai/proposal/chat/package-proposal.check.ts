/**
 * Smoke: proposal Ask AI packaging.
 * Run: npx tsx apps/client-api/src/app/ask-ai/proposal/chat/package-proposal.check.ts
 */
import assert from 'node:assert/strict';
import {
  compactProposalFields,
  formatProposalCountProse,
  formatProposalDetailProse,
  formatProposalListProse,
  formatProposalVendorNames,
  packageProposalDetail,
  packageProposalSummaryRow,
  proposalListRoleFocus,
} from './package-proposal.js';
import type { ProposalFormAiRowDto } from '../data/dto/list-proposals-ask-ai.response.dto.js';

const baseRow = {
  proposalSubmissionId: '11111111-1111-1111-1111-111111111111',
  proposalCode: 'PRP-100',
  proposalStatus: 'selected',
  proposalSubmissionDate: '2026-09-01',
  withdrawDate: null,
  declinedDate: null,
  withdrawReason: null,
  proposalAmount: 1000,
  currency: 'USD',
  showPricingCriteria: false,
  vendorRepresentativeName: 'Pat Vendor',
  vendorRepresentativeEmail: null,
  vendorName: 'Acme',
  vendorCode: 'V1',
  rfpNumber: 'RFP-1',
  rfpName: 'Widgets',
  invitationStatus: 'responded',
  invitationAt: null,
  viewedAt: null,
  respondedAt: null,
  declinedAt: null,
  declineReason: null,
  clarificationEndDate: '2026-10-01',
  vendorInvitationSent: 'manual',
  proposalEvaluationStarted: 'system',
  pricingCriteria: { a: 1 },
  evaluationStatus: 'completed',
  recommendation: 'yes',
  evaluationSubmittedDate: null,
  evaluationCompletedAt: null,
  evaluationStartDate: null,
  levelCompletedDate: null,
  proposalEvaluationApproverName: 'Sofia',
  proposalEvaluationApproverEmail: 'sofia@example.com',
  evaluatorDepartmentName: 'Ops',
  evaluatorDepartmentCode: null,
  approvalStatus: 'pending',
  isProposalEvaluation: true,
  roleName: 'EGM',
  levelOrder: 2,
  isFinalApprover: false,
  hasDelegation: false,
  isDelegated: false,
  delegateUserName: null,
  delegateUserEmail: null,
  isCurrentApprover: false,
  evaluationScores: { s: 9 },
  score: 9,
  evaluationApprovalCount: 1,
  isAwarded: false,
  awardedDate: null,
  contractCode: null,
  proposalCodeEndsWith: '100',
  proposalDocumentCount: 2,
  hasProposalDocuments: true,
  clarificationCount: 3,
  openClarificationCount: 1,
  answeredClarificationCount: 2,
  clarifications: [{ id: 'c1' }],
  workflowLevels: [
    { levelOrder: 1, roleName: 'Finance', approvalStatus: 'approved' },
    { levelOrder: 2, roleName: 'Legal', approvalStatus: 'pending' },
  ],
} as ProposalFormAiRowDto;

assert.equal(proposalListRoleFocus({}).includeRoleFields, false);
assert.equal(
  proposalListRoleFocus({ isFinalApprover: 'true' }).includeRoleFields,
  true,
);

{
  const summary = packageProposalSummaryRow(baseRow);
  assert.equal(summary.proposalCode, 'PRP-100');
  assert.equal(summary.proposalStatus, 'selected');
  assert.equal(summary.invitationStatus, 'responded');
  assert.equal(summary.evaluationStatus, 'completed');
  assert.equal(summary.approvalStatus, 'pending');
  assert.equal(summary.vendorInvitationSent, 'manual');
  assert.equal(summary.clarifications, undefined);
  assert.equal(summary.roleName, undefined);
}

{
  // Unused status enums hidden from the model
  const hidden = packageProposalSummaryRow({
    ...baseRow,
    proposalStatus: 'shortlisted',
    invitationStatus: 'open',
    evaluationStatus: 'draft',
  });
  assert.equal(hidden.proposalStatus, undefined);
  assert.equal(hidden.invitationStatus, undefined);
  assert.equal(hidden.evaluationStatus, undefined);
}

{
  // Workflow with ladder: no single-level role snapshot; same card + blank before Workflow
  const workflow = packageProposalDetail(baseRow, 'workflow');
  assert.equal(workflow.roleName, undefined);
  assert.equal(workflow.levelOrder, undefined);
  assert.ok(Array.isArray(workflow.workflowLevels));
  const prose = formatProposalDetailProse(workflow, 'workflow');
  assert.match(prose, /• Vendor code: V1\n• Vendor representative: Pat Vendor/);
  assert.match(prose, /• Amount: USD 1,000\n• Status: Selected/);
  assert.match(prose, /• Score: 9/);
  assert.doesNotMatch(prose, /Invitation:/);
  assert.doesNotMatch(prose, /Evaluation:/);
  assert.doesNotMatch(prose, /Approval: pending/);
  assert.match(prose, /\n\nWorkflow:/);
  assert.match(prose, /1\. Finance is approved/);
  assert.match(prose, /2\. Legal is pending/);
}

{
  const summary = formatProposalDetailProse(
    packageProposalDetail(baseRow, 'summary'),
    'summary',
  );
  assert.match(summary, /• Vendor representative: Pat Vendor/);
  assert.match(summary, /• Amount: USD 1,000/);
  assert.match(summary, /• Score: 9/);
  assert.doesNotMatch(summary, /Invitation:/);
  assert.doesNotMatch(summary, /Workflow:/);
  assert.doesNotMatch(summary, /• Awarded:/);
  assert.doesNotMatch(summary, /• Contract:/);
}

{
  const bare = formatProposalDetailProse(
    packageProposalDetail(
      { ...baseRow, score: 0, proposalAmount: 0, awardedDate: null, contractCode: null },
      'summary',
    ),
    'summary',
  );
  assert.doesNotMatch(bare, /• Score:/);
  assert.doesNotMatch(bare, /• Amount:/);
  assert.doesNotMatch(bare, /• Awarded:/);
  assert.doesNotMatch(bare, /• Contract:/);
}

{
  const scores = packageProposalDetail(baseRow, 'scores');
  assert.equal(scores.score, 9);
}

{
  const packed = compactProposalFields(
    {
      proposalCode: 'PRP-1',
      isCurrentApprover: false,
      isAwarded: true,
      empty: '',
      missing: null,
    } as Record<string, unknown>,
    ['proposalCode', 'isCurrentApprover', 'isAwarded', 'empty', 'missing'],
  );
  assert.deepEqual(packed, { proposalCode: 'PRP-1', isAwarded: true });
}

assert.equal(formatProposalCountProse(0), 'Total 0 proposals. No matching proposals.');

{
  const list = formatProposalListProse(1, [
    packageProposalSummaryRow(baseRow),
  ]);
  assert.match(
    list,
    /Total 1 proposal\.\n1\. PRP-100 is Selected under Acme with a value of USD 1,000\. RFP is Widgets \(RFP-1\)\./,
  );
  assert.equal(
    formatProposalVendorNames([
      packageProposalSummaryRow(baseRow),
      packageProposalSummaryRow({ ...baseRow, proposalCode: 'PRP-200', vendorName: 'SST' }),
      packageProposalSummaryRow(baseRow),
    ]),
    '2 vendors.\n1. Acme\n2. SST',
  );
}

{
  const viewed = packageProposalSummaryRow({
    ...baseRow,
    proposalCode: 'PRP-200',
    invitationStatus: 'viewed',
  });
  const responded = packageProposalSummaryRow(baseRow);
  const sectioned = formatProposalListProse(
    2,
    [viewed, responded],
    { includeRoleFields: false },
    'invitationStatus',
  );
  assert.match(sectioned, /viewed \(1\):/);
  assert.match(sectioned, /responded \(1\):/);
  assert.match(sectioned, /viewed \(1\):[\s\S]*\n\nresponded \(1\):/);
  assert.match(sectioned, /PRP-200/);
}

{
  const focus = { includeRoleFields: true };
  const finalRow = packageProposalSummaryRow(
    {
      ...baseRow,
      roleName: 'Legal',
      isFinalApprover: true,
      isCurrentApprover: false,
    },
    focus,
  );
  assert.equal(finalRow.isFinalApprover, true);
  const list = formatProposalListProse(1, [finalRow], focus);
  assert.match(list, /Final approver role: Legal/);
}

console.log('package-proposal.check.ts: ok');
