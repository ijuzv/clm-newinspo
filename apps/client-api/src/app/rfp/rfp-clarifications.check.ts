/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/rfp-clarifications.check.ts
 */
import assert from 'node:assert/strict';
import {
  CLARIFICATION_STATUS,
  canRaiseClarificationOnRfpStatus,
  canViewProposalClarifications,
  clipClarificationSubject,
  isClarificationAnswered,
  isClarificationInviteBlocked,
  isClarificationPastEvaluationStart,
  isEvalApproverOnProposal,
  isProposalClarificationAnswered,
  proposalClarificationStatus,
  requiredClarificationMessage,
  tallyClarificationCounts,
  toClarificationListItem,
  toClarificationMessages,
  toProposalClarificationListItem,
  dateOnlyOrNull,
  type ClarificationRowInput,
} from './rfp-clarifications.js';

assert.equal(clipClarificationSubject(null), '—');
assert.equal(clipClarificationSubject(''), '—');
assert.equal(clipClarificationSubject('  Azure AD SSO  '), 'Azure AD SSO');
assert.equal(clipClarificationSubject('line1\nline2'), 'line1');
const long = 'a'.repeat(81);
assert.equal(clipClarificationSubject(long), `${'a'.repeat(80)}…`);

assert.equal(isClarificationAnswered(null), false);
assert.equal(isClarificationAnswered('  '), false);
assert.equal(isClarificationAnswered('Yes'), true);

assert.deepEqual(tallyClarificationCounts([]), { unanswered: 0, answered: 0 });
assert.deepEqual(tallyClarificationCounts([false]), {
  unanswered: 1,
  answered: 0,
});
assert.deepEqual(tallyClarificationCounts([true, false, true]), {
  unanswered: 1,
  answered: 2,
});

assert.equal(requiredClarificationMessage(undefined), '');
assert.equal(requiredClarificationMessage('   '), '');
assert.equal(
  requiredClarificationMessage(' Is SSO required? '),
  'Is SSO required?',
);

assert.equal(isClarificationInviteBlocked('declined'), true);
assert.equal(isClarificationInviteBlocked('expired'), true);
assert.equal(isClarificationInviteBlocked('invited'), false);
assert.equal(isClarificationInviteBlocked('viewed'), false);
assert.equal(isClarificationInviteBlocked('responded'), false);
assert.equal(isClarificationInviteBlocked('open'), false);

assert.equal(canRaiseClarificationOnRfpStatus('published'), true);
assert.equal(canRaiseClarificationOnRfpStatus('open'), true);
assert.equal(canRaiseClarificationOnRfpStatus('closed'), false);
assert.equal(canRaiseClarificationOnRfpStatus('under_evaluation'), false);
assert.equal(canRaiseClarificationOnRfpStatus('awarded'), false);
assert.equal(canRaiseClarificationOnRfpStatus('cancelled'), false);

assert.equal(
  isClarificationPastEvaluationStart(null),
  false,
);
assert.equal(
  isClarificationPastEvaluationStart(
    new Date('2026-08-20T00:00:00.000Z'),
    new Date('2026-08-20T12:00:00.000Z'),
  ),
  false,
);
assert.equal(
  isClarificationPastEvaluationStart(
    new Date('2026-08-20T00:00:00.000Z'),
    new Date('2026-08-21T00:00:00.000Z'),
  ),
  true,
);

const pending: ClarificationRowInput = {
  id: 'q-1',
  questionText: 'Is Azure AD SSO mandatory?',
  responseText: null,
  createdAt: new Date('2026-08-12T10:00:00.000Z'),
  updatedAt: new Date('2026-08-12T10:00:00.000Z'),
  vendorId: 'v-1',
  vendorName: 'ABC Technologies',
};
const pendingItem = toClarificationListItem(pending);
assert.equal(pendingItem.status, CLARIFICATION_STATUS.PENDING_RESPONSE);
assert.equal(pendingItem.subject, 'Is Azure AD SSO mandatory?');
assert.equal(pendingItem.categoryId, null);
assert.equal(
  toClarificationListItem({ ...pending, categoryId: 'cat-1', categoryName: 'Other' })
    .categoryName,
  'Other',
);
assert.equal(toClarificationMessages(pending, 'Mohan').length, 1);

const answered: ClarificationRowInput = {
  ...pending,
  responseText: 'Yes, Azure AD SSO is mandatory.',
  updatedAt: new Date('2026-08-13T11:30:00.000Z'),
};
const answeredItem = toClarificationListItem(answered);
assert.equal(answeredItem.status, CLARIFICATION_STATUS.ANSWERED);
const messages = toClarificationMessages(answered, 'Mohan');
assert.equal(messages.length, 2);
assert.equal(messages[0]?.senderType, 'VENDOR');
assert.equal(messages[1]?.senderType, 'RFP_OWNER');
assert.equal(messages[1]?.senderName, 'Mohan');
assert.equal(messages[1]?.message, 'Yes, Azure AD SSO is mandatory.');

const evalActor = {
  profileId: 'l2',
  isAdmin: false,
  roleIds: ['role-eval'],
  departmentIds: ['dept-1'],
};
assert.equal(
  isEvalApproverOnProposal(
    { roleId: 'role-eval', userId: null, departmentId: null },
    evalActor,
  ),
  true,
);
assert.equal(
  canViewProposalClarifications({
    actor: { ...evalActor, roleIds: [] },
    vendorOrganisationId: 'v-1',
    actorOrganisationId: 'v-1',
    approvals: [],
  }),
  true,
);
const requestorActor = {
  profileId: 'req-1',
  isAdmin: false,
  roleIds: [],
  departmentIds: ['dept-1'],
};
assert.equal(
  canViewProposalClarifications({
    actor: requestorActor,
    vendorOrganisationId: 'v-1',
    actorOrganisationId: null,
    approvals: [],
    rfpCreatedBy: 'req-1',
  }),
  true,
);
assert.equal(
  canViewProposalClarifications({
    actor: requestorActor,
    vendorOrganisationId: 'v-1',
    actorOrganisationId: null,
    approvals: [],
    rfpCreatedBy: 'other-req',
  }),
  false,
);
assert.equal(
  isProposalClarificationAnswered({ vendorResponse: null, status: 'open' }),
  false,
);
assert.equal(
  proposalClarificationStatus({
    vendorResponse: 'No issues.',
    status: 'vendor responded',
  }),
  CLARIFICATION_STATUS.ANSWERED,
);
const evalPending = toProposalClarificationListItem({
  id: 'c-1',
  question: 'Is Azure AD SSO mandatory?',
  vendorResponse: null,
  status: 'open',
  requestedAt: new Date('2026-08-12T10:00:00.000Z'),
  respondedAt: null,
  createdAt: new Date('2026-08-12T10:00:00.000Z'),
  updatedAt: new Date('2026-08-12T10:00:00.000Z'),
  vendorId: 'v-1',
  vendorName: 'ABC Technologies',
  approverName: 'ABS',
});
assert.equal(evalPending.messages.length, 1);
assert.equal(evalPending.messages[0]?.senderType, 'APPROVER');

const withStoredFields = toProposalClarificationListItem({
  id: 'c-2',
  subject: 'SSO Requirements',
  question: 'Is Azure AD SSO mandatory?\nDetails here',
  closedAt: new Date('2026-09-05T00:00:00.000Z'),
  vendorResponse: null,
  status: 'open',
  requestedAt: new Date('2026-08-12T10:00:00.000Z'),
  respondedAt: null,
  createdAt: new Date('2026-08-12T10:00:00.000Z'),
  updatedAt: new Date('2026-08-12T10:00:00.000Z'),
  vendorId: 'v-1',
  vendorName: 'ABC Technologies',
  approverName: 'ABS',
  documents: [
    {
      id: 'doc-1',
      fileName: 'spec.pdf',
      fileType: 'application/pdf',
      downloadUrl: 'https://example.com/spec.pdf',
    },
  ],
});
assert.equal(withStoredFields.subject, 'SSO Requirements');
assert.equal(withStoredFields.closedAt, '2026-09-05');
assert.equal(withStoredFields.documents?.length, 1);

const legacyRow = toProposalClarificationListItem({
  id: 'c-3',
  question: 'Legacy question only',
  vendorResponse: null,
  status: 'open',
  requestedAt: new Date('2026-08-12T10:00:00.000Z'),
  respondedAt: null,
  createdAt: new Date('2026-08-12T10:00:00.000Z'),
  updatedAt: new Date('2026-08-12T10:00:00.000Z'),
  vendorId: 'v-1',
  vendorName: 'ABC Technologies',
  approverName: 'ABS',
});
assert.equal(legacyRow.subject, 'Legacy question only');
assert.equal(legacyRow.closedAt, null);
assert.equal(legacyRow.documents, undefined);

assert.equal(dateOnlyOrNull(null), null);
assert.equal(
  dateOnlyOrNull(new Date('2026-09-05T00:00:00.000Z')),
  '2026-09-05',
);

console.log('rfp-clarifications.check.ts: ok');
