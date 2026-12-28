/**
 * Run: pnpm exec tsx apps/client-api/src/app/proposals/proposal-workflow-steps.check.ts
 */
import assert from 'node:assert/strict';
import { SUBMISSION_APPROVAL_STATUS } from '@clm/workflow';
import {
  EVALUATION_APPROVAL_STATUS,
  PROPOSAL_STATUS,
} from '../proposal-evaluation/proposal-evaluation.constants.js';
import {
  buildProposalWorkflowSteps,
  isProposalOrEvalApproval,
  type ProposalWorkflowApprovalInput,
} from './proposal-workflow-steps.js';

const rfpApproval: ProposalWorkflowApprovalInput = {
  id: 'rfp-1',
  levelOrder: 1,
  approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
  isFinalApprover: true,
  isProposalEvaluation: false,
  formTypeCode: 'rfp',
};

const proposalLevels: ProposalWorkflowApprovalInput[] = [
  {
    id: 'p1',
    levelOrder: 1,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
    isFinalApprover: false,
    isProposalEvaluation: false,
    formTypeCode: 'proposals',
  },
  {
    id: 'p2',
    levelOrder: 2,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.REJECT,
    isFinalApprover: true,
    isProposalEvaluation: false,
    formTypeCode: 'proposals',
  },
];

const evalLevels: ProposalWorkflowApprovalInput[] = [
  {
    id: 'e1',
    levelOrder: 1,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
    isFinalApprover: false,
    isProposalEvaluation: true,
    formTypeCode: 'proposals',
  },
  {
    id: 'e2',
    levelOrder: 2,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.UPCOMING,
    isFinalApprover: true,
    isProposalEvaluation: true,
    formTypeCode: 'proposals',
  },
];

assert.equal(isProposalOrEvalApproval(rfpApproval), false);
assert.equal(isProposalOrEvalApproval(proposalLevels[0]!), true);
assert.equal(isProposalOrEvalApproval(evalLevels[0]!), true);

const mixed = buildProposalWorkflowSteps({
  proposalStatus: PROPOSAL_STATUS.UNDER_REVIEW,
  approvals: [rfpApproval, ...proposalLevels, ...evalLevels],
});
assert.deepEqual(
  mixed.map((s) => [s.kind, s.label, s.status]),
  [
    ['proposal', 'Level 1', 'completed'],
    ['proposal', 'Level 2', 'rejected'],
    ['evaluation', 'Level 1', 'in_progress'],
    ['award', 'Award', 'pending'],
  ],
);

const noEval = buildProposalWorkflowSteps({
  proposalStatus: PROPOSAL_STATUS.SUBMITTED,
  approvals: [rfpApproval],
});
assert.deepEqual(
  noEval.map((s) => [s.kind, s.label, s.status]),
  [
    ['evaluation', 'Evaluation', 'pending'],
    ['award', 'Award', 'pending'],
  ],
);

const overlayRejected = buildProposalWorkflowSteps({
  proposalStatus: PROPOSAL_STATUS.REJECTED,
  approvals: evalLevels,
  evaluationRows: [
    {
      submissionApprovalId: 'e1',
      status: EVALUATION_APPROVAL_STATUS.COMPLETED,
    },
    {
      submissionApprovalId: 'e2',
      status: EVALUATION_APPROVAL_STATUS.REJECTED,
    },
  ],
});
assert.equal(overlayRejected[0]!.kind, 'evaluation');
assert.equal(overlayRejected[0]!.status, 'completed');
assert.equal(overlayRejected[1]!.kind, 'award');
assert.equal(overlayRejected[1]!.status, 'rejected');
assert.equal(overlayRejected[1]!.label, 'Award');

const lastRejected = buildProposalWorkflowSteps({
  proposalStatus: PROPOSAL_STATUS.REJECTED,
  approvals: evalLevels.map((r) => ({
    ...r,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
  })),
});
assert.equal(lastRejected[0]!.status, 'completed');
assert.equal(lastRejected[1]!.kind, 'award');
assert.equal(lastRejected[1]!.status, 'rejected');

const selected = buildProposalWorkflowSteps({
  proposalStatus: PROPOSAL_STATUS.SELECTED,
  approvals: evalLevels,
});
assert.ok(selected.every((s) => s.status === 'completed'));
assert.equal(selected.at(-1)!.kind, 'award');

const threeEvalLevels: ProposalWorkflowApprovalInput[] = [
  {
    id: 'e1',
    levelOrder: 1,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
    isFinalApprover: false,
    isProposalEvaluation: true,
    formTypeCode: 'evaluation',
  },
  {
    id: 'e2',
    levelOrder: 2,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED,
    isFinalApprover: false,
    isProposalEvaluation: true,
    formTypeCode: 'evaluation',
  },
  {
    id: 'e3',
    levelOrder: 3,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
    isFinalApprover: false,
    isProposalEvaluation: true,
    formTypeCode: 'evaluation',
  },
  {
    id: 'e4',
    levelOrder: 4,
    approvalStatus: SUBMISSION_APPROVAL_STATUS.UPCOMING,
    isFinalApprover: true,
    isProposalEvaluation: true,
    formTypeCode: 'evaluation',
  },
];

// Withdrawn after Level 1+2 completed: hide Level 3 pending + Award.
const withdrawnMid = buildProposalWorkflowSteps({
  proposalStatus: PROPOSAL_STATUS.WITHDRAWN,
  approvals: threeEvalLevels,
  evaluationRows: [
    {
      submissionApprovalId: 'e1',
      status: EVALUATION_APPROVAL_STATUS.COMPLETED,
    },
    {
      submissionApprovalId: 'e2',
      status: EVALUATION_APPROVAL_STATUS.COMPLETED,
    },
    {
      submissionApprovalId: 'e3',
      status: EVALUATION_APPROVAL_STATUS.WITHDRAWN,
    },
    {
      submissionApprovalId: 'e4',
      status: EVALUATION_APPROVAL_STATUS.WITHDRAWN,
    },
  ],
});
assert.deepEqual(
  withdrawnMid.map((s) => [s.kind, s.label, s.status]),
  [
    ['evaluation', 'Level 1', 'completed'],
    ['evaluation', 'Level 2', 'completed'],
  ],
);

// Withdrawn before first eval (no eval rows): empty strip.
const withdrawnBeforeEval = buildProposalWorkflowSteps({
  proposalStatus: PROPOSAL_STATUS.WITHDRAWN,
  approvals: threeEvalLevels,
});
assert.deepEqual(withdrawnBeforeEval, []);

// Sibling vendor (not withdrawn) still sees full ladder.
const siblingOpen = buildProposalWorkflowSteps({
  proposalStatus: PROPOSAL_STATUS.UNDER_REVIEW,
  approvals: threeEvalLevels,
  evaluationRows: [
    {
      submissionApprovalId: 'e1',
      status: EVALUATION_APPROVAL_STATUS.COMPLETED,
    },
    {
      submissionApprovalId: 'e2',
      status: EVALUATION_APPROVAL_STATUS.COMPLETED,
    },
    {
      submissionApprovalId: 'e3',
      status: EVALUATION_APPROVAL_STATUS.PENDING,
    },
    {
      submissionApprovalId: 'e4',
      status: EVALUATION_APPROVAL_STATUS.UPCOMING,
    },
  ],
});
assert.equal(siblingOpen.length, 4);
assert.equal(siblingOpen.at(-1)!.kind, 'award');

console.log('proposal-workflow-steps.check.ts: ok');
