/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/detail/workflow-steps.check.ts
 */
import assert from 'node:assert/strict';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import { RFP_STATUS } from '../rfp-status.js';
import {
  buildRfpWorkflowSteps,
  type WorkflowApprovalInput,
} from './workflow-steps.js';

const rfpApprovals: WorkflowApprovalInput[] = [
  {
    id: 'a1',
    levelOrder: 1,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
    isFinalApprover: false,
    roleName: 'Approver 1',
  },
  {
    id: 'a2',
    levelOrder: 2,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
    isFinalApprover: true,
    roleName: 'Approver 2',
  },
];

const pending = buildRfpWorkflowSteps({
  rfpStatus: RFP_STATUS.PENDING_APPROVAL,
  submissionStartDate: new Date('2026-08-01'),
  today: new Date('2026-08-10'),
  rfpApprovals,
  evaluationApprovals: [],
});
assert.equal(pending[0]!.status, 'completed');
assert.equal(pending[1]!.status, 'in_progress');
assert.equal(pending[2]!.kind, 'vendors');
assert.equal(pending[2]!.status, 'pending');
assert.equal(pending[3]!.kind, 'evaluation');
assert.equal(pending[3]!.status, 'pending');
assert.equal(pending[4]!.kind, 'award');
assert.equal(pending[4]!.status, 'pending');

const published = buildRfpWorkflowSteps({
  rfpStatus: RFP_STATUS.PUBLISHED,
  submissionStartDate: new Date('2026-08-20'),
  today: new Date('2026-08-10'),
  rfpApprovals: rfpApprovals.map((r) => ({
    ...r,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
  })),
  evaluationApprovals: [],
});
assert.equal(published.find((s) => s.kind === 'vendors')!.status, 'pending');

const open = buildRfpWorkflowSteps({
  rfpStatus: RFP_STATUS.OPEN,
  submissionStartDate: new Date('2026-08-01'),
  today: new Date('2026-08-10'),
  rfpApprovals: rfpApprovals.map((r) => ({
    ...r,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
  })),
  evaluationApprovals: [],
});
assert.equal(open.find((s) => s.kind === 'vendors')!.status, 'in_progress');
assert.equal(open.find((s) => s.kind === 'evaluation')!.status, 'pending');

const closed = buildRfpWorkflowSteps({
  rfpStatus: RFP_STATUS.CLOSED,
  submissionStartDate: new Date('2026-08-01'),
  today: new Date('2026-08-20'),
  rfpApprovals: rfpApprovals.map((r) => ({
    ...r,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
  })),
  evaluationApprovals: [],
});
assert.equal(closed.find((s) => s.kind === 'vendors')!.status, 'completed');

const evalApprovals: WorkflowApprovalInput[] = [
  {
    id: 'e1',
    levelOrder: 1,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
    isFinalApprover: false,
    roleName: 'Evaluator 1',
    isProposalEvaluation: true,
  },
  {
    id: 'e2',
    levelOrder: 2,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.UPCOMING,
    isFinalApprover: true,
    roleName: 'Final Approver',
    isProposalEvaluation: true,
  },
];

const underEval = buildRfpWorkflowSteps({
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  submissionStartDate: new Date('2026-08-01'),
  today: new Date('2026-08-20'),
  rfpApprovals: rfpApprovals.map((r) => ({
    ...r,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
  })),
  evaluationApprovals: evalApprovals,
});
const evalNodes = underEval.filter((s) => s.kind === 'evaluation');
const award = underEval.find((s) => s.kind === 'award')!;
assert.equal(evalNodes.length, 1);
assert.equal(evalNodes[0]!.label, 'Evaluator 1');
assert.equal(evalNodes[0]!.status, 'in_progress');
assert.equal(award.label, 'Final Approver');
assert.equal(award.status, 'pending');
assert.equal(award.isFinalApprover, true);

const awarded = buildRfpWorkflowSteps({
  rfpStatus: RFP_STATUS.AWARDED,
  submissionStartDate: new Date('2026-08-01'),
  today: new Date('2026-08-20'),
  rfpApprovals: rfpApprovals.map((r) => ({
    ...r,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
  })),
  evaluationApprovals: evalApprovals.map((r) => ({
    ...r,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
  })),
});
assert.ok(awarded.every((s) => s.status === 'completed'));

const rejected = buildRfpWorkflowSteps({
  rfpStatus: RFP_STATUS.REJECTED,
  submissionStartDate: new Date('2026-08-01'),
  today: new Date('2026-08-10'),
  rfpApprovals: [
    { ...rfpApprovals[0]!, approvalStatus: SUBMISSION_APPROVAL_STATUS.REJECT },
  ],
  evaluationApprovals: [],
});
assert.equal(rejected[0]!.status, 'rejected');
assert.equal(rejected.find((s) => s.kind === 'vendors')!.status, 'pending');
assert.equal(rejected.find((s) => s.kind === 'evaluation')!.status, 'pending');

const noProposals = buildRfpWorkflowSteps({
  rfpStatus: RFP_STATUS.NO_PROPOSALS_RECEIVED,
  submissionStartDate: new Date('2026-08-01'),
  today: new Date('2026-08-20'),
  rfpApprovals: rfpApprovals.map((r) => ({
    ...r,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
  })),
  evaluationApprovals: [],
});
assert.equal(noProposals.find((s) => s.kind === 'vendors')!.status, 'completed');
assert.equal(
  noProposals.find((s) => s.kind === 'evaluation')!.status,
  'pending',
);

console.log('workflow-steps.check.ts: ok');
