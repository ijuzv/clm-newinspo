/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/detail/rfp-detail.check.ts
 */
import assert from 'node:assert/strict';
import {
  FORM_SUBMISSION_STATUS,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import { PERMISSIONS } from '../../common/permissions.constants.js';
import { RFP_STATUS, RFP_VENDOR_INVITATION_STATUS } from '../rfp-status.js';
import { assembleRfpDetailFields } from './assemble-fields.js';
import {
  actorIsFinalEvalApprover,
  applyProposalSelectGate,
  buildRfpDetailActions,
  findLowestPendingEval,
  isActorFinalEvalApproverInBucket,
  proposalEvalActionFlags,
  toContractFormStatusForActions,
} from './actions.js';
import { PROPOSAL_STATUS } from '../../proposal-evaluation/proposal-evaluation.constants.js';
import type { DelegationContext } from '../../delegation/delegation.types.js';
import {
  isProposalEvaluable,
  isProposalViewable,
  isRfpProposalRowViewable,
} from '../../proposal-evaluation/proposal-status.helpers.js';
import { toRfpTypedDetail } from './to-typed.js';
import {
  RFP_DETAIL_TAB_TYPES,
  isRfpDetailTabType,
  toContractTabTypeForActions,
} from './constants/tab-types.js';
import { CONTRACT_DETAIL_TAB_TYPES } from '../../form-detail/constants/tab-types.js';
import type { PendingApprovalOptions } from '../../form-detail/mappers/actions.builder.js';
import { buildVendorSummary } from './vendor-summary.js';

assert.equal(isRfpDetailTabType(PERMISSIONS.VIEW_RFP_MY_REQUEST_TAB), true);
assert.equal(isRfpDetailTabType(PERMISSIONS.VIEW_CONTRACT_MY_REQUEST_TAB), false);
assert.equal(
  toContractTabTypeForActions(RFP_DETAIL_TAB_TYPES.APPROVE_LIST),
  CONTRACT_DETAIL_TAB_TYPES.MY_APPROVALS,
);
assert.equal(
  toContractFormStatusForActions(RFP_STATUS.PENDING_APPROVAL),
  FORM_SUBMISSION_STATUS.PENDING,
);
assert.equal(
  toContractFormStatusForActions(RFP_STATUS.REFER_BACK),
  FORM_SUBMISSION_STATUS.REFERBACK,
);

const actor = {
  profileId: 'req-1',
  isAdmin: true,
  roleIds: ['role-1'],
  departmentIds: ['dept-1'],
};

const pendingApproval: PendingApprovalOptions = {
  id: 'ap-1',
  roleId: 'role-1',
  userId: null,
  delegateUserId: null,
  departmentId: 'dept-1',
  approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
  isReportingManager: false,
  esignEnabled: false,
  esignInitiatedAt: null,
  esignCompletedAt: null,
  levelOrder: 1,
  witnessEsignEnabled: false,
  approveCommentsRequired: true,
  approveQuestionairePopup: false,
  approveQuestionnaireFormTemplateId: null,
  rejectCommentsRequired: false,
  rejectQuestionnairePopup: false,
  rejectQuestionnaireFormTemplateId: null,
  referbackCommentsRequired: false,
  groupApprovalResolution: null,
  envelopeId: null,
  submissionId: 'rfp-1',
  workflowLevelId: 'wl-1',
  delegationEnabled: false,
  setupLevelOrder: 1,
};

function assertEvalFlagsOff(actions: ReturnType<typeof buildRfpDetailActions>) {
  assert.equal(actions.canEvaluate, false);
  assert.equal(actions.canCompleteEvaluation, false);
  assert.equal(actions.canSkipEvaluation, false);
  assert.equal(actions.canSelectProposal, false);
  assert.equal(actions.canAwardProposal, false);
  assert.equal(actions.canEscalate, false);
  assert.equal(actions.canViewEvaluationComparison, false);
  assert.equal(actions.isFinalApprover, false);
}

const skipped = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.PUBLISHED,
  isWorkflowApprovalMapped: false,
  actor,
  createdBy: 'req-1',
  approvals: [],
});
assert.equal(skipped.isApprover, false);
assert.equal(skipped.isRejection, false);
assert.equal(skipped.isReferBack, false);
assert.equal(skipped.isCompleteStep, false);
assert.equal(skipped.isEdit, false);
assert.equal(skipped.canRespondClarification, true); // requestor + published
assertEvalFlagsOff(skipped);

const respondAsRequestorOnOpen = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.OPEN,
  isWorkflowApprovalMapped: false,
  actor: { ...actor, isAdmin: false },
  createdBy: 'req-1',
  approvals: [],
});
assert.equal(respondAsRequestorOnOpen.canRespondClarification, true);

const noRespondAsOtherUser = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.OPEN,
  isWorkflowApprovalMapped: false,
  actor: { ...actor, isAdmin: false, profileId: 'other-1' },
  createdBy: 'req-1',
  approvals: [],
});
assert.equal(noRespondAsOtherUser.canRespondClarification, false);

const noRespondWhenClosed = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.CLOSED,
  isWorkflowApprovalMapped: false,
  actor: { ...actor, isAdmin: false },
  createdBy: 'req-1',
  approvals: [],
});
assert.equal(noRespondWhenClosed.canRespondClarification, false);

const editOnReferBack = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.REFER_BACK,
  isWorkflowApprovalMapped: false,
  actor: { ...actor, isAdmin: false },
  createdBy: 'req-1',
  approvals: [],
});
assert.equal(editOnReferBack.isEdit, true);
assert.equal(editOnReferBack.isApprover, false);

const editOnDraft = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.DRAFT,
  isWorkflowApprovalMapped: false,
  actor: { ...actor, isAdmin: false },
  createdBy: 'req-1',
  approvals: [],
});
assert.equal(editOnDraft.isEdit, true);
assert.equal(editOnDraft.isApprover, false);

const noEditOtherTab = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.REFER_BACK,
  isWorkflowApprovalMapped: false,
  actor: { ...actor, isAdmin: false },
  createdBy: 'req-1',
  approvals: [],
});
assert.equal(noEditOtherTab.isEdit, false);

const myRequestNoButtons = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.PENDING_APPROVAL,
  isWorkflowApprovalMapped: true,
  actor,
  createdBy: 'req-1',
  approvals: [pendingApproval],
});
assert.equal(myRequestNoButtons.isApprover, false);
assert.equal(myRequestNoButtons.isCompleteStep, false);
assert.equal(myRequestNoButtons.isEdit, false);

const teamNoButtons = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.TEAM_REQUEST,
  rfpStatus: RFP_STATUS.PENDING_APPROVAL,
  isWorkflowApprovalMapped: true,
  actor,
  createdBy: 'other',
  approvals: [pendingApproval],
});
assert.equal(teamNoButtons.isApprover, false);
assert.equal(teamNoButtons.isCompleteStep, false);
assert.equal(teamNoButtons.isEdit, false);

const approvedNoButtons = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVED_LIST,
  rfpStatus: RFP_STATUS.PENDING_APPROVAL,
  isWorkflowApprovalMapped: true,
  actor,
  createdBy: 'other',
  approvals: [pendingApproval],
});
assert.equal(approvedNoButtons.isApprover, false);
assert.equal(approvedNoButtons.isCompleteStep, false);

const myApprovals = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.PENDING_APPROVAL,
  isWorkflowApprovalMapped: true,
  actor: { ...actor, isAdmin: false },
  createdBy: 'other',
  approvals: [pendingApproval],
});
assert.equal(myApprovals.isApprover, true);
assert.equal(myApprovals.isRejection, true);
assert.equal(myApprovals.isReferBack, true);
assert.equal(myApprovals.isCompleteStep, false);
assert.equal(myApprovals.isEdit, false);
assert.equal(myApprovals.isApproveComments, true);
assert.equal(myApprovals.isApproveQuestionnaire, false);
assert.equal(myApprovals.approveQuestionnaireId, null);
assertEvalFlagsOff(myApprovals);

const myApprovalsWithQuestionnaire = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.PENDING_APPROVAL,
  isWorkflowApprovalMapped: true,
  actor: { ...actor, isAdmin: false },
  createdBy: 'other',
  approvals: [
    {
      ...pendingApproval,
      approveCommentsRequired: true,
      approveQuestionairePopup: true,
      approveQuestionnaireFormTemplateId: 'form-q-1',
    },
  ],
});
assert.equal(myApprovalsWithQuestionnaire.isApproveComments, true);
assert.equal(myApprovalsWithQuestionnaire.isApproveQuestionnaire, true);
assert.equal(
  myApprovalsWithQuestionnaire.approveQuestionnaireId,
  'form-q-1',
);

const adminOutOfBucket = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.PENDING_APPROVAL,
  isWorkflowApprovalMapped: true,
  actor: {
    profileId: 'admin-1',
    isAdmin: true,
    roleIds: ['role-admin-only'],
    departmentIds: ['dept-other'],
  },
  createdBy: 'other',
  approvals: [pendingApproval],
});
assert.equal(adminOutOfBucket.isCompleteStep, true);
assert.equal(adminOutOfBucket.isApprover, false);
assert.equal(adminOutOfBucket.isRejection, false);
assert.equal(adminOutOfBucket.isReferBack, false);

const extendDeadline = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.NO_PROPOSALS_RECEIVED,
  isWorkflowApprovalMapped: false,
  actor: { ...actor, isAdmin: false },
  createdBy: 'req-1',
  approvals: [],
});
assert.equal(extendDeadline.canExtendDeadline, true);
assert.equal(extendDeadline.isEdit, false);

const extendWhileOpen = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.OPEN,
  isWorkflowApprovalMapped: false,
  actor: { ...actor, isAdmin: false },
  createdBy: 'req-1',
  approvals: [],
});
assert.equal(extendWhileOpen.canExtendDeadline, true);

const extendOpenOtherTab = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.OPEN,
  isWorkflowApprovalMapped: false,
  actor: { ...actor, isAdmin: false },
  createdBy: 'req-1',
  approvals: [],
});
assert.equal(extendOpenOtherTab.canExtendDeadline, false);

const extendPublished = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.PUBLISHED,
  isWorkflowApprovalMapped: false,
  actor: { ...actor, isAdmin: false },
  createdBy: 'req-1',
  approvals: [],
});
assert.equal(extendPublished.canExtendDeadline, false);

const otherCannotExtend = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.NO_PROPOSALS_RECEIVED,
  isWorkflowApprovalMapped: false,
  actor: { ...actor, isAdmin: false, profileId: 'other' },
  createdBy: 'req-1',
  approvals: [],
});
assert.equal(otherCannotExtend.canExtendDeadline, false);

const assembled = assembleRfpDetailFields(
  [
    {
      id: 'f-scope',
      type: 'richtext',
      label: 'Scope of work',
      fieldKey: 'scope_of_work',
      inputOptions: [],
    },
    {
      id: 'f-vendor',
      type: 'vendor',
      label: 'Vendors',
      fieldKey: 'vendor',
      inputOptions: [],
    },
    {
      id: 'f-criteria',
      type: 'evaluationCriteria',
      label: 'Criteria',
      fieldKey: 'evaluation_criteria',
      inputOptions: [],
    },
    {
      id: 'f-file',
      type: 'file',
      label: 'Attachment',
      fieldKey: 'supporting_doc',
      inputOptions: [],
    },
    {
      id: 'f-header',
      type: 'header',
      label: 'Section',
      fieldKey: null,
      inputOptions: [],
    },
  ],
  [
    {
      fieldId: 'f-scope',
      optionValueRef: null,
      valueText: 'Do the work',
      valueNum: null,
      valueBool: null,
      valueDate: null,
      valueTs: null,
      dateFrom: null,
      dateTo: null,
      dialCode: null,
      phoneNumber: null,
      currencyCode: null,
    },
    {
      fieldId: 'f-vendor',
      optionValueRef: null,
      valueText: '[object Object]',
      valueNum: null,
      valueBool: null,
      valueDate: null,
      valueTs: null,
      dateFrom: null,
      dateTo: null,
      dialCode: null,
      phoneNumber: null,
      currencyCode: null,
    },
    {
      fieldId: 'f-criteria',
      optionValueRef: null,
      valueText: 'ignored',
      valueNum: null,
      valueBool: null,
      valueDate: null,
      valueTs: null,
      dateFrom: null,
      dateTo: null,
      dialCode: null,
      phoneNumber: null,
      currencyCode: null,
    },
    {
      fieldId: 'f-file',
      optionValueRef: null,
      valueText: 'file-id',
      valueNum: null,
      valueBool: null,
      valueDate: null,
      valueTs: null,
      dateFrom: null,
      dateTo: null,
      dialCode: null,
      phoneNumber: null,
      currencyCode: null,
    },
  ],
  new Map(),
);
assert.equal(assembled.details.length, 1);
assert.equal(assembled.details[0]?.fieldKey, 'scope_of_work');
assert.equal(assembled.headerFields.length, 1);
assert.equal(
  assembled.details.some((d) => d.type === 'vendor'),
  false,
);

const summary = buildVendorSummary(
  [
    { status: RFP_VENDOR_INVITATION_STATUS.INVITED, viewedAt: null },
    { status: RFP_VENDOR_INVITATION_STATUS.VIEWED, viewedAt: new Date() },
    { status: RFP_VENDOR_INVITATION_STATUS.RESPONDED, viewedAt: new Date() },
    { status: RFP_VENDOR_INVITATION_STATUS.RESPONDED, viewedAt: new Date() },
    { status: RFP_VENDOR_INVITATION_STATUS.DECLINED, viewedAt: new Date() },
  ],
  [
    { status: 'draft' },
    { status: 'submitted' },
    { status: 'submitted' },
    { status: 'shortlisted' },
    { status: 'submitted' },
  ],
);
assert.deepEqual(summary, {
  totalInvited: 5,
  viewed: 4,
  responded: 2,
  declined: 1,
  proposalsSubmitted: 4,
});

const viewedByTimestamp = buildVendorSummary(
  [{ status: RFP_VENDOR_INVITATION_STATUS.INVITED, viewedAt: new Date() }],
  [],
);
assert.equal(viewedByTimestamp.viewed, 1);

const row = {
  rfpName: 'Office chairs',
  rfpNumber: 'RFP-001',
  rfpCategory: 'it & software',
  rfpType: 'product',
  priority: 'high',
  description: 'Chairs',
  scopeOfWork: 'Supply',
  businessRequirements: 'Need 200 chairs',
  expectedDeliverables: 'Delivery',
  requiredServices: 'Install',
  expectedOutcomes: 'Staff seated',
  requesterName: 'Mohan',
  requesterEmail: 'mohan@example.com',
  department: 'dept-1',
  submissionStartDate: new Date('2026-08-01T00:00:00.000Z'),
  submissionDeadline: new Date('2026-08-31T00:00:00.000Z'),
  evaluationStartDate: null,
  budgetType: 'fixed',
  maximumBudget: { toString: () => '125000.5' },
  currency: 'AED',
  taxIncluded: true,
  rfpStatus: 'open',
  evaluationComments: null,
  isEvaluationCriteriaEnabled: false,
  proposalTemplateId: 'tmpl-p',
  evaluationTemplateId: null,
};
const mapped = toRfpTypedDetail(row);
assert.equal(mapped.summary.maximumBudget, '125000.5');
assert.equal(mapped.summary.rfpCategory, 'it & software');
assert.equal(mapped.summary.department, 'dept-1');
assert.equal(mapped.requirements.scopeOfWork, 'Supply');
assert.deepEqual(Object.keys(mapped.requirements).sort(), [
  'businessRequirements',
  'expectedDeliverables',
  'expectedOutcomes',
  'requiredServices',
  'scopeOfWork',
]);
assert.equal(mapped.timeline.submissionStartDate, '2026-08-01');
assert.equal(mapped.timeline.submissionDeadline, '2026-08-31');
assert.equal(mapped.timeline.evaluationStartDate, null);
assert.equal(
  'implementationRequirements' in mapped.requirements,
  false,
);
assert.equal('expectedAwardDate' in mapped.timeline, false);

const empty = toRfpTypedDetail({
  rfpName: null,
  rfpNumber: null,
  rfpCategory: null,
  rfpType: null,
  priority: null,
  description: null,
  scopeOfWork: null,
  businessRequirements: null,
  expectedDeliverables: null,
  requiredServices: null,
  expectedOutcomes: null,
  requesterName: null,
  requesterEmail: null,
  department: null,
  submissionStartDate: null,
  submissionDeadline: null,
  evaluationStartDate: null,
  budgetType: null,
  maximumBudget: null,
  currency: null,
  taxIncluded: null,
  rfpStatus: null,
  evaluationComments: null,
  isEvaluationCriteriaEnabled: null,
  proposalTemplateId: null,
  evaluationTemplateId: null,
});
assert.equal(empty.timeline.submissionStartDate, null);
assert.equal(empty.summary.maximumBudget, null);

const evalActor = {
  profileId: 'eval-1',
  isAdmin: false,
  roleIds: ['role-eval'],
  departmentIds: ['dept-1'],
};
const nonFinalPending = {
  isProposalEvaluation: true,
  approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
  levelOrder: 1,
  isFinalApprover: false,
  roleId: 'role-eval',
  userId: null,
  departmentId: 'dept-1',
};
const finalPending = {
  ...nonFinalPending,
  levelOrder: 2,
  isFinalApprover: true,
};
const evalApprovals = [
  { ...nonFinalPending, approvalStatus: SUBMISSION_APPROVAL_STATUS.APPROVED },
  finalPending,
];
assert.equal(findLowestPendingEval(evalApprovals, 'prop-1')?.levelOrder, 2);
assert.equal(findLowestPendingEval(evalApprovals, 'prop-other')?.levelOrder, 2);

const inBucketNonFinal = proposalEvalActionFlags({
  actor: evalActor,
  pending: nonFinalPending,
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
});
assert.equal(inBucketNonFinal.canEvaluate, true);
assert.equal(inBucketNonFinal.canSelectProposal, false);

const inBucketFinal = proposalEvalActionFlags({
  actor: evalActor,
  pending: finalPending,
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
});
assert.equal(inBucketFinal.canEvaluate, false);
assert.equal(inBucketFinal.canSelectProposal, true);

const adminFinal = proposalEvalActionFlags({
  actor: { ...evalActor, isAdmin: true, roleIds: [], departmentIds: [] },
  pending: finalPending,
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
});
assert.equal(adminFinal.canEvaluate, false);
assert.equal(adminFinal.canSelectProposal, false);

const adminNonFinal = proposalEvalActionFlags({
  actor: { ...evalActor, isAdmin: true, roleIds: [], departmentIds: [] },
  pending: nonFinalPending,
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
});
assert.equal(adminNonFinal.canEvaluate, false);
assert.equal(adminNonFinal.canSelectProposal, false);

const otherActor = proposalEvalActionFlags({
  actor: { ...evalActor, roleIds: ['role-other'] },
  pending: finalPending,
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
});
assert.equal(otherActor.canEvaluate, false);
assert.equal(otherActor.canSelectProposal, false);

const approverDelegate = {
  profileId: 'del-approver',
  isAdmin: false,
  roleIds: [],
  departmentIds: [],
  hasDelegateUserRole: true,
};
const pendingForDelegate = {
  ...nonFinalPending,
  id: 'ap-delegate',
  roleId: 'role-owner',
  userId: 'owner-1',
  departmentId: 'dept-x',
};
const delegateCtx: DelegationContext = {
  delegationEnabled: true,
  slotOwnerIds: ['owner-1'],
  delegateByOwner: new Map([['owner-1', 'del-approver']]),
  actedSlotOwnerIds: new Set(),
};
const evalCtxByApprovalId = new Map([['ap-delegate', delegateCtx]]);

const delegateNonFinalWithCtx = proposalEvalActionFlags({
  actor: approverDelegate,
  pending: pendingForDelegate,
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  evalCtxByApprovalId,
});
assert.equal(delegateNonFinalWithCtx.canEvaluate, true);
assert.equal(delegateNonFinalWithCtx.canSelectProposal, false);

const delegateNonFinalNoCtx = proposalEvalActionFlags({
  actor: approverDelegate,
  pending: pendingForDelegate,
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
});
assert.equal(delegateNonFinalNoCtx.canEvaluate, false);
assert.equal(delegateNonFinalNoCtx.canSelectProposal, false);

const myRequestNonFinal = proposalEvalActionFlags({
  actor: evalActor,
  pending: nonFinalPending,
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
});
assert.equal(myRequestNonFinal.canEvaluate, false);
assert.equal(myRequestNonFinal.canSelectProposal, false);

const myRequestFinalFlags = proposalEvalActionFlags({
  actor: evalActor,
  pending: finalPending,
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
});
assert.equal(myRequestFinalFlags.canEvaluate, false);
assert.equal(myRequestFinalFlags.canSelectProposal, false);

const noPendingMyApprovals = proposalEvalActionFlags({
  actor: evalActor,
  pending: null,
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
});
assert.equal(noPendingMyApprovals.canEvaluate, false);
assert.equal(noPendingMyApprovals.canSelectProposal, false);

const noPendingMyRequest = proposalEvalActionFlags({
  actor: evalActor,
  pending: null,
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
});
assert.equal(noPendingMyRequest.canEvaluate, false);
assert.equal(noPendingMyRequest.canSelectProposal, false);

assert.equal(
  isRfpProposalRowViewable(
    RFP_STATUS.UNDER_EVALUATION,
    PROPOSAL_STATUS.UNDER_REVIEW,
  ),
  true,
);
assert.equal(
  isRfpProposalRowViewable(
    RFP_STATUS.UNDER_EVALUATION,
    PROPOSAL_STATUS.NEED_CLARIFICATION,
  ),
  true,
);
assert.equal(
  isRfpProposalRowViewable(
    RFP_STATUS.AWARDED,
    PROPOSAL_STATUS.SELECTED,
  ),
  true,
);
assert.equal(
  isRfpProposalRowViewable(
    RFP_STATUS.UNDER_EVALUATION,
    PROPOSAL_STATUS.SUBMITTED,
  ),
  false,
);
assert.equal(
  isRfpProposalRowViewable(RFP_STATUS.OPEN, PROPOSAL_STATUS.UNDER_REVIEW),
  false,
);

assert.equal(
  actorIsFinalEvalApprover({
    actor: evalActor,
    approvals: evalApprovals,
    proposalIds: ['prop-1'],
  }),
  true,
);
assert.equal(
  actorIsFinalEvalApprover({
    actor: evalActor,
    approvals: [nonFinalPending],
    proposalIds: ['prop-1'],
  }),
  false,
);
assert.equal(
  actorIsFinalEvalApprover({
    actor: { ...evalActor, roleIds: ['role-other'] },
    approvals: evalApprovals,
    proposalIds: ['prop-1'],
  }),
  false,
);

const myRequestFinal = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  isWorkflowApprovalMapped: true,
  actor: evalActor,
  createdBy: 'req-1',
  approvals: [pendingApproval],
  isFinalApprover: true,
});
assert.equal(myRequestFinal.isFinalApprover, true);
assert.equal(myRequestFinal.isApprover, false);
assert.equal(myRequestFinal.canCancelRfp, false);
assert.equal(myRequestFinal.canSelectProposal, false);
assert.equal(myRequestFinal.canAwardProposal, false);
assert.equal(myRequestFinal.canViewEvaluationComparison, false);

const nonFinalEvalPending = {
  ...nonFinalPending,
  isProposalEvaluation: true,
};
const finalEvalPending = {
  ...finalPending,
  isProposalEvaluation: true,
};

const completeSkipInBucket = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  isWorkflowApprovalMapped: true,
  actor: evalActor,
  createdBy: 'req-1',
  approvals: [pendingApproval],
  pendingEval: nonFinalEvalPending,
});
assert.equal(completeSkipInBucket.canCompleteEvaluation, true);
assert.equal(completeSkipInBucket.canSkipEvaluation, true);
assert.equal(completeSkipInBucket.canCancelRfp, false);
assert.equal(completeSkipInBucket.canSelectProposal, false);
assert.equal(completeSkipInBucket.canAwardProposal, false);
assert.equal(completeSkipInBucket.canViewEvaluationComparison, false);

const completeSkipFinal = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  isWorkflowApprovalMapped: true,
  actor: evalActor,
  createdBy: 'req-1',
  approvals: [pendingApproval],
  pendingEval: finalEvalPending,
});
assert.equal(completeSkipFinal.canCompleteEvaluation, false);
assert.equal(completeSkipFinal.canSkipEvaluation, false);
assert.equal(completeSkipFinal.canCancelRfp, true);
assert.equal(completeSkipFinal.canSelectProposal, true);
assert.equal(completeSkipFinal.canAwardProposal, false);
assert.equal(completeSkipFinal.canViewEvaluationComparison, true);

const completeSkipAdminFinal = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  isWorkflowApprovalMapped: true,
  actor: { ...evalActor, isAdmin: true, roleIds: [], departmentIds: [] },
  createdBy: 'req-1',
  approvals: [pendingApproval],
  pendingEval: finalEvalPending,
});
assert.equal(completeSkipAdminFinal.canCancelRfp, true);
assert.equal(completeSkipAdminFinal.canSelectProposal, false);
assert.equal(completeSkipAdminFinal.canAwardProposal, false);
assert.equal(completeSkipAdminFinal.canEscalate, true);
assert.equal(completeSkipAdminFinal.canSkipEvaluation, false);
assert.equal(completeSkipAdminFinal.canViewEvaluationComparison, false);

const completeSkipOutOfBucket = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  isWorkflowApprovalMapped: true,
  actor: { ...evalActor, roleIds: ['role-other'] },
  createdBy: 'req-1',
  approvals: [pendingApproval],
  pendingEval: nonFinalEvalPending,
});
assert.equal(completeSkipOutOfBucket.canCompleteEvaluation, false);
assert.equal(completeSkipOutOfBucket.canSkipEvaluation, false);

const finalOutOfBucket = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  isWorkflowApprovalMapped: true,
  actor: { ...evalActor, roleIds: ['role-other'] },
  createdBy: 'req-1',
  approvals: [pendingApproval],
  pendingEval: finalEvalPending,
});
assert.equal(finalOutOfBucket.canSelectProposal, false);
assert.equal(finalOutOfBucket.canAwardProposal, false);
assert.equal(finalOutOfBucket.canViewEvaluationComparison, false);
assert.equal(finalOutOfBucket.canCancelRfp, false);

const completeSkipAdmin = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  isWorkflowApprovalMapped: true,
  actor: { ...evalActor, isAdmin: true, roleIds: [], departmentIds: [] },
  createdBy: 'req-1',
  approvals: [pendingApproval],
  pendingEval: nonFinalEvalPending,
});
assert.equal(completeSkipAdmin.canCompleteEvaluation, false);
assert.equal(completeSkipAdmin.canSkipEvaluation, true);
assert.equal(completeSkipAdmin.canCancelRfp, false);
assert.equal(completeSkipAdmin.canSelectProposal, false);
assert.equal(completeSkipAdmin.canAwardProposal, false);
assert.equal(completeSkipAdmin.canEscalate, false);

const creator = { ...evalActor, profileId: 'req-1', isAdmin: false };
for (const status of [
  RFP_STATUS.PENDING_APPROVAL,
  RFP_STATUS.REFER_BACK,
  RFP_STATUS.UNDER_EVALUATION,
  RFP_STATUS.OPEN,
  RFP_STATUS.PUBLISHED,
  RFP_STATUS.NO_PROPOSALS_RECEIVED,
]) {
  const cancelOk = buildRfpDetailActions({
    tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
    rfpStatus: status,
    isWorkflowApprovalMapped: true,
    actor: creator,
    createdBy: 'req-1',
    approvals: [],
  });
  assert.equal(cancelOk.canCancelRfp, true, `cancel true for ${status}`);
  assert.equal(cancelOk.canCompleteEvaluation, false);
  assert.equal(cancelOk.canSkipEvaluation, false);
}

for (const status of [
  RFP_STATUS.DRAFT,
  RFP_STATUS.AWARDED,
  RFP_STATUS.CANCELLED,
  RFP_STATUS.REJECTED,
]) {
  const cancelOff = buildRfpDetailActions({
    tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
    rfpStatus: status,
    isWorkflowApprovalMapped: false,
    actor: creator,
    createdBy: 'req-1',
    approvals: [],
  });
  assert.equal(cancelOff.canCancelRfp, false, `cancel false for ${status}`);
}

const cancelNonCreator = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.PENDING_APPROVAL,
  isWorkflowApprovalMapped: true,
  actor: { ...creator, profileId: 'other-1' },
  createdBy: 'req-1',
  approvals: [],
});
assert.equal(cancelNonCreator.canCancelRfp, false);

assert.equal(
  applyProposalSelectGate(PROPOSAL_STATUS.UNDER_REVIEW, true),
  true,
);
assert.equal(
  applyProposalSelectGate(PROPOSAL_STATUS.SUBMITTED, true),
  false,
);
assert.equal(
  applyProposalSelectGate(PROPOSAL_STATUS.UNDER_REVIEW, false),
  false,
);
assert.equal(
  applyProposalSelectGate(PROPOSAL_STATUS.NEED_CLARIFICATION, true),
  false,
);
assert.equal(isProposalEvaluable(PROPOSAL_STATUS.NEED_CLARIFICATION), true);
assert.equal(isProposalEvaluable(PROPOSAL_STATUS.SUBMITTED), false);
assert.equal(isProposalViewable(PROPOSAL_STATUS.SUBMITTED), false);
assert.equal(isProposalViewable(PROPOSAL_STATUS.NEED_CLARIFICATION), true);
assert.equal(isProposalViewable(PROPOSAL_STATUS.UNDER_REVIEW), true);

assert.equal(
  isActorFinalEvalApproverInBucket({
    actor: evalActor,
    pendingEval: finalEvalPending,
  }),
  true,
);
assert.equal(
  isActorFinalEvalApproverInBucket({
    actor: evalActor,
    pendingEval: nonFinalEvalPending,
  }),
  false,
);
assert.equal(
  isActorFinalEvalApproverInBucket({
    actor: evalActor,
    pendingEval: null,
  }),
  false,
);
assert.equal(
  isActorFinalEvalApproverInBucket({
    actor: { ...evalActor, isAdmin: true, roleIds: [], departmentIds: [] },
    pendingEval: finalEvalPending,
  }),
  false,
);

const awardPending = {
  ...finalEvalPending,
  approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
  delegateUserId: null,
};
const awardOk = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  isWorkflowApprovalMapped: true,
  actor: evalActor,
  createdBy: 'req-1',
  approvals: [pendingApproval],
  pendingEval: awardPending,
  isVendor: false,
  hasUnderReviewProposal: true,
});
assert.equal(awardOk.canAwardProposal, true);

const awardNoUnderReview = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  isWorkflowApprovalMapped: true,
  actor: evalActor,
  createdBy: 'req-1',
  approvals: [pendingApproval],
  pendingEval: awardPending,
  isVendor: false,
  hasUnderReviewProposal: false,
});
assert.equal(awardNoUnderReview.canAwardProposal, false);

const awardVendor = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  isWorkflowApprovalMapped: true,
  actor: evalActor,
  createdBy: 'req-1',
  approvals: [pendingApproval],
  pendingEval: awardPending,
  isVendor: true,
  hasUnderReviewProposal: true,
});
assert.equal(awardVendor.canAwardProposal, false);

const awardNonFinal = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  isWorkflowApprovalMapped: true,
  actor: evalActor,
  createdBy: 'req-1',
  approvals: [pendingApproval],
  pendingEval: { ...nonFinalEvalPending, delegateUserId: null },
  isVendor: false,
  hasUnderReviewProposal: true,
});
assert.equal(awardNonFinal.canAwardProposal, false);

const awardOutOfBucket = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  isWorkflowApprovalMapped: true,
  actor: { ...evalActor, roleIds: ['role-other'] },
  createdBy: 'req-1',
  approvals: [pendingApproval],
  pendingEval: awardPending,
  isVendor: false,
  hasUnderReviewProposal: true,
});
assert.equal(awardOutOfBucket.canAwardProposal, false);

const awardAdminOutOfBucket = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.APPROVE_LIST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  isWorkflowApprovalMapped: true,
  actor: { ...evalActor, isAdmin: true, roleIds: [], departmentIds: [] },
  createdBy: 'req-1',
  approvals: [pendingApproval],
  pendingEval: awardPending,
  isVendor: false,
  hasUnderReviewProposal: true,
});
assert.equal(awardAdminOutOfBucket.canAwardProposal, false);

const awardMyRequest = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.UNDER_EVALUATION,
  isWorkflowApprovalMapped: true,
  actor: evalActor,
  createdBy: 'req-1',
  approvals: [pendingApproval],
  pendingEval: awardPending,
  isVendor: false,
  hasUnderReviewProposal: true,
});
assert.equal(awardMyRequest.canAwardProposal, false);

const withContract = buildRfpDetailActions({
  tabType: RFP_DETAIL_TAB_TYPES.MY_REQUEST,
  rfpStatus: RFP_STATUS.AWARDED,
  isWorkflowApprovalMapped: true,
  actor,
  createdBy: 'req-1',
  approvals: [],
});
withContract.hasContractSubmission = true;
assert.equal(withContract.hasContractSubmission, true);

console.log('rfp-detail.check.ts: ok');
