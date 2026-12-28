/**
 * Runnable check for detail action flags after subset vote.
 * Run: npx tsx apps/client-api/src/app/form-detail/mappers/actions.builder.check.ts
 */
import {
  FORM_SUBMISSION_STATUS,
  GROUP_APPROVAL_RESOLUTION,
  SUBMISSION_APPROVAL_STATUS,
} from '@clm/workflow';
import { CONTRACT_DETAIL_TAB_TYPES } from '../constants/tab-types.js';
import {
  buildStuckSnapshot,
  computeEsignRecoveryFlags,
} from '../../form-actions/esign-recovery/stuck-esign.js';
import {
  buildDetailActions,
  type PendingApprovalOptions,
} from './actions.builder.js';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

const actor = {
  profileId: 'user-1',
  isAdmin: false,
  roleIds: ['role-ceo'],
  departmentIds: ['dept-1'],
};

const pendingEveryone: PendingApprovalOptions = {
  id: 'approval-1',
  roleId: 'role-ceo',
  userId: null,
  delegateUserId: null,
  departmentId: 'dept-1',
  approvalStatus: SUBMISSION_APPROVAL_STATUS.PENDING,
  esignEnabled: false,
  esignInitiatedAt: null,
  esignCompletedAt: null,
  levelOrder: 1,
  setupLevelOrder: 2,
  witnessEsignEnabled: false,
  approveCommentsRequired: false,
  approveQuestionairePopup: false,
  approveQuestionnaireFormTemplateId: null,
  rejectCommentsRequired: false,
  rejectQuestionnairePopup: false,
  rejectQuestionnaireFormTemplateId: null,
  referbackCommentsRequired: false,
  groupApprovalResolution: GROUP_APPROVAL_RESOLUTION.EVERYONE,
  envelopeId: null,
};

const baseInput = {
  tabType: CONTRACT_DETAIL_TAB_TYPES.MY_APPROVALS,
  formStatus: FORM_SUBMISSION_STATUS.PENDING,
  actor,
  approvals: [pendingEveryone],
};

const canAct = buildDetailActions(baseInput);
assert(canAct.isApprover === true, 'non-voter: isApprover true');
assert(canAct.isRejection === true, 'non-voter: isRejection true');
assert(canAct.isReferBack === true, 'non-voter: isReferBack true');
assert(canAct.isCompleteStep === false, 'non-admin: isCompleteStep false');
assert(canAct.currentLevelOrder === 1, 'runtime levelOrder');
assert(canAct.currentSetupLevelOrder === 2, 'setupLevelOrder from template');
assert(canAct.isApproveComments === false, 'default: comments not required');
assert(
  canAct.isApproveQuestionnaire === false,
  'default: questionnaire not required',
);

const needsModal = buildDetailActions({
  ...baseInput,
  approvals: [
    {
      ...pendingEveryone,
      approveCommentsRequired: true,
      approveQuestionairePopup: true,
      approveQuestionnaireFormTemplateId: 'q-form-1',
    },
  ],
});
assert(needsModal.isApproveComments === true, 'comments required flag');
assert(needsModal.isApproveQuestionnaire === true, 'questionnaire required flag');
assert(
  needsModal.approveQuestionnaireId === 'q-form-1',
  'questionnaire form id passed through',
);

const alreadyVoted = buildDetailActions({
  ...baseInput,
  actorAlreadyVotedOnPendingLevel: true,
});
assert(alreadyVoted.isApprover === false, 'voter: isApprover false');
assert(alreadyVoted.isRejection === false, 'voter: isRejection false');
assert(alreadyVoted.isReferBack === false, 'voter: isReferBack false');
assert(alreadyVoted.isEsignRequired === false, 'voter: isEsignRequired false');
assert(
  alreadyVoted.currentApprovalId === 'approval-1',
  'voter: keep currentApprovalId',
);

const midSign = buildDetailActions({
  ...baseInput,
  approvals: [
    {
      ...pendingEveryone,
      esignEnabled: true,
      witnessEsignEnabled: true,
    },
  ],
  actorAlreadyVotedOnPendingLevel: true,
});
assert(midSign.isApprover === false, 'mid-sign: isApprover false');
assert(midSign.isWitnessRequired === false, 'mid-sign: witness flag off');

const peerSigning = buildDetailActions({
  ...baseInput,
  approvals: [
    {
      ...pendingEveryone,
      esignEnabled: true,
    },
  ],
  groupPeerEsignInProgress: true,
});
assert(peerSigning.isApprover === false, 'peer mid-sign: isApprover false');
assert(peerSigning.isRejection === false, 'peer mid-sign: isRejection false');
assert(peerSigning.isReferBack === false, 'peer mid-sign: isReferBack false');
assert(
  peerSigning.isEsignRequired === false,
  'peer mid-sign: isEsignRequired false',
);

const myRequestDownload = buildDetailActions({
  tabType: CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST,
  formStatus: FORM_SUBMISSION_STATUS.EXECUTED,
  actor,
  approvals: [],
  msaAttachmentId: 'att-msa-1',
});
assert(myRequestDownload.msaDocument === true, 'my-request: msaDocument when MSA present');
assert(myRequestDownload.msaUpload === false, 'my-request: no msaUpload when executed');

const myRequestUpload = buildDetailActions({
  tabType: CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST,
  formStatus: FORM_SUBMISSION_STATUS.COMPLETED,
  actor,
  approvals: [],
  counterPartySignRequired: true,
  counterpartySignType: 'Offline',
});
assert(myRequestUpload.msaUpload === true, 'my-request: msaUpload offline completed');
assert(myRequestUpload.msaDocument === false, 'my-request: no msaDocument without MSA');

const myRequestGenerated = buildDetailActions({
  tabType: CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST,
  formStatus: FORM_SUBMISSION_STATUS.PENDING,
  actor,
  approvals: [],
  msaGeneratedAttachmentId: 'att-msa-gen-1',
});
assert(
  myRequestGenerated.msaDocument === true,
  'my-request: msaDocument when generated MSA present',
);

const myRequestOnline = buildDetailActions({
  tabType: CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST,
  formStatus: FORM_SUBMISSION_STATUS.COMPLETED,
  actor,
  approvals: [],
  counterPartySignRequired: true,
  counterpartySignType: 'Online',
});
assert(myRequestOnline.msaUpload === false, 'my-request: no msaUpload for Online');
assert(
  myRequestOnline.counterPartyRetrigger === false,
  'my-request: counterPartyRetrigger false unless flagged',
);

const myRequestRetrigger = buildDetailActions({
  tabType: CONTRACT_DETAIL_TAB_TYPES.MY_REQUEST,
  formStatus: FORM_SUBMISSION_STATUS.COMPLETED,
  actor,
  approvals: [],
  counterPartySignRequired: true,
  counterpartySignType: 'Online',
  counterPartyRetrigger: true,
});
assert(
  myRequestRetrigger.counterPartyRetrigger === true,
  'my-request: counterPartyRetrigger when eligible',
);

const myApprovalsNoRetrigger = buildDetailActions({
  ...baseInput,
  counterPartyRetrigger: true,
});
assert(
  myApprovalsNoRetrigger.counterPartyRetrigger === false,
  'my-approvals: never expose counterPartyRetrigger',
);

const offTab = computeEsignRecoveryFlags({
  tabIsEsign: false,
  snapshot: buildStuckSnapshot({
    parents: [
      {
        id: 'p1',
        submissionId: 'f1',
        workflowLevelId: 'wl1',
        levelOrder: 1,
        userId: 'u1',
        delegateUserId: null,
        approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
        esignInitiatedAt: new Date(),
        esignCompletedAt: null,
      },
    ],
    subsets: [],
    parentLevelOrderByWorkflowLevelId: new Map([['wl1', 1]]),
  }),
  actorProfileId: 'u1',
  isAdmin: true,
});
assert(!offTab.isResendEsign && !offTab.isRestartWorkflow, 'non-esign tab false');

const esignTabFlags = buildDetailActions({
  tabType: CONTRACT_DETAIL_TAB_TYPES.ESIGN_APPROVALS,
  formStatus: FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
  actor: { ...actor, isAdmin: true },
  approvals: [
    {
      ...pendingEveryone,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
      esignEnabled: true,
    },
  ],
  esignStuckSnapshot: buildStuckSnapshot({
    parents: [
      {
        id: 'p1',
        submissionId: 'f1',
        workflowLevelId: 'wl1',
        levelOrder: 1,
        userId: 'u1',
        delegateUserId: null,
        approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
        esignInitiatedAt: new Date(),
        esignCompletedAt: null,
      },
    ],
    subsets: [],
    parentLevelOrderByWorkflowLevelId: new Map([['wl1', 1]]),
  }),
});
assert(esignTabFlags.isResendEsign === true, 'esign tab admin isResendEsign');
assert(esignTabFlags.isRestartWorkflow === true, 'esign tab admin isRestartWorkflow');
assert(esignTabFlags.isCompleteStep === true, 'esign tab admin isCompleteStep');
assert(esignTabFlags.isApprover === false, 'esign tab: no approve');

const esignTabNonAdmin = buildDetailActions({
  tabType: CONTRACT_DETAIL_TAB_TYPES.ESIGN_APPROVALS,
  formStatus: FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
  actor,
  approvals: [
    {
      ...pendingEveryone,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
      esignEnabled: true,
    },
  ],
});
assert(esignTabNonAdmin.isCompleteStep === false, 'esign tab non-admin isCompleteStep false');

const adminActor = { ...actor, isAdmin: true };
const adminPending = buildDetailActions({
  ...baseInput,
  actor: adminActor,
});
assert(adminPending.isCompleteStep === true, 'admin pending: isCompleteStep true');
assert(adminPending.isApprover === true, 'admin in-bucket: isApprover true');

const adminOutOfBucket = buildDetailActions({
  ...baseInput,
  actor: {
    profileId: 'admin-1',
    isAdmin: true,
    roleIds: ['role-admin-only'],
    departmentIds: ['dept-other'],
  },
  approvals: [
    {
      ...pendingEveryone,
      roleId: 'role-ceo',
      departmentId: 'dept-1',
    },
  ],
});
assert(
  adminOutOfBucket.isCompleteStep === true,
  'admin out-of-bucket: isCompleteStep true',
);
assert(adminOutOfBucket.isApprover === false, 'admin out-of-bucket: isApprover false');
assert(adminOutOfBucket.isRejection === false, 'admin out-of-bucket: isRejection false');
assert(adminOutOfBucket.isReferBack === false, 'admin out-of-bucket: isReferBack false');
assert(
  adminOutOfBucket.currentApprovalId === 'approval-1',
  'admin out-of-bucket: keep currentApprovalId',
);

const adminVoted = buildDetailActions({
  ...baseInput,
  actor: adminActor,
  actorAlreadyVotedOnPendingLevel: true,
});
assert(adminVoted.isCompleteStep === true, 'admin after vote: isCompleteStep true');
assert(adminVoted.isApprover === false, 'admin after vote: isApprover false');
assert(adminVoted.isRejection === false, 'admin after vote: isRejection false');
assert(adminVoted.isReferBack === false, 'admin after vote: isReferBack false');

const adminEsignMyApprovals = buildDetailActions({
  tabType: CONTRACT_DETAIL_TAB_TYPES.MY_APPROVALS,
  formStatus: FORM_SUBMISSION_STATUS.ESIGN_INITIATED,
  actor: adminActor,
  approvals: [
    {
      ...pendingEveryone,
      approvalStatus: SUBMISSION_APPROVAL_STATUS.ESIGN_INITIATED,
      esignEnabled: true,
    },
  ],
});
assert(
  adminEsignMyApprovals.isCompleteStep === true,
  'admin my-approvals esign-initiated: isCompleteStep true',
);
assert(
  adminEsignMyApprovals.isApprover === false,
  'admin my-approvals esign-initiated: isApprover false',
);

const otherTab = buildDetailActions({
  tabType: CONTRACT_DETAIL_TAB_TYPES.TEAM_APPROVALS,
  formStatus: FORM_SUBMISSION_STATUS.PENDING,
  actor: adminActor,
  approvals: [pendingEveryone],
});
assert(otherTab.isCompleteStep === false, 'team tab: isCompleteStep false');

const delegateBothOut = buildDetailActions({
  ...baseInput,
  actor: {
    profileId: 'delegate-1',
    isAdmin: false,
    roleIds: ['role-delegate-only'],
    departmentIds: ['dept-other'],
    hasDelegateUserRole: true,
  },
  completeStepAllowed: true,
  approvals: [
    {
      ...pendingEveryone,
      roleId: 'role-ceo',
      departmentId: 'dept-1',
    },
  ],
});
assert(
  delegateBothOut.isCompleteStep === true,
  'delegate both out: isCompleteStep true',
);
assert(
  delegateBothOut.isApprover === false,
  'delegate both out: isApprover false',
);

const delegateInBucket = buildDetailActions({
  ...baseInput,
  actor: {
    ...actor,
    hasDelegateUserRole: true,
  },
  completeStepAllowed: true,
});
assert(
  delegateInBucket.isCompleteStep === true,
  'admin-delegate: isCompleteStep true when allowed',
);
assert(delegateInBucket.isApprover === true, 'delegate in bucket: isApprover true');

const delegateCompleteStepNoCanAct = buildDetailActions({
  ...baseInput,
  actor: {
    profileId: 'delegate-1',
    isAdmin: false,
    roleIds: ['role-other'],
    departmentIds: ['dept-other'],
    hasDelegateUserRole: true,
  },
  completeStepAllowed: true,
  approvals: [
    {
      ...pendingEveryone,
      roleId: 'role-ceo',
      departmentId: 'dept-1',
    },
  ],
  delegationCanActOverride: false,
});
assert(
  delegateCompleteStepNoCanAct.isCompleteStep === true,
  'admin-delegate out of bucket: isCompleteStep true',
);
assert(
  delegateCompleteStepNoCanAct.isApprover === false,
  'admin-delegate out of bucket: isApprover false',
);

console.log('actions.builder.check: ok');
