/**
 * Run: pnpm exec tsx apps/client-web/src/features/rfp-management/lib/rfp-detail-payload.check.ts
 */
import assert from 'node:assert/strict';
import type { GetRfpFormDetailResult } from '../api/rfp-form-api.js';
import { buildPayloadFromRfpDetail } from './rfp-detail-payload.js';

const stubActions = {
  isApprover: false,
  isRejection: false,
  isReferBack: false,
  isCompleteStep: false,
  isEdit: true,
  isFinalApprover: false,
  canExtendDeadline: false,
  canRespondClarification: false,
  canEvaluate: false,
  canCompleteEvaluation: false,
  canSkipEvaluation: false,
  canSelectProposal: false,
  canAwardProposal: false,
  canCancelRfp: false,
  canEscalate: false,
  hasContractSubmission: false,
} as const;

const detail = {
  id: '1',
  formTemplateId: 'tpl',
  name: 'API Name',
  rfpNumber: 'RFP-001',
  status: 'pending_approval',
  isActive: true,
  isWorkflowApprovalMapped: true,
  createdAt: null,
  updatedAt: null,
  createdBy: null,
  updatedBy: null,
  canExtendDeadline: false,
  summary: {
    rfpName: 'Typed Name',
    rfpNumber: 'RFP-001',
    rfpCategory: 'it & software',
    rfpType: 'service',
    priority: 'high',
    description: '<p>Desc</p>',
    requesterName: 'Jane',
    requesterEmail: 'jane@example.com',
    department: 'dept-1',
    budgetType: 'fixed',
    maximumBudget: '1000',
    currency: 'USD',
    taxIncluded: true,
    rfpStatus: 'pending_approval',
    evaluationComments: null,
    isEvaluationCriteriaEnabled: false,
    proposalTemplateId: null,
    evaluationTemplateId: null,
  },
  requirements: {
    scopeOfWork: '<p>Scope</p>',
    businessRequirements: null,
    expectedDeliverables: null,
    requiredServices: null,
    expectedOutcomes: null,
  },
  timeline: {
    submissionStartDate: '2026-01-01',
    submissionDeadline: '2026-02-01',
    evaluationStartDate: null,
  },
  details: [
    {
      fieldKey: 'rfp_name',
      label: 'RFP Name',
      type: 'text',
      value: 'From responses',
      displayValue: 'From responses',
    },
  ],
  headerFields: [],
  invitations: [
    {
      id: 'inv1',
      vendorId: 'v1',
      name: 'Acme',
      code: 'ACME',
      invitationStatus: 'open',
      viewedAt: null,
      respondedAt: null,
      declinedAt: null,
      clarifications: { unanswered: 0, answered: 0 },
    },
  ],
  proposals: [],
  vendorSummary: {
    totalInvited: 1,
    viewed: 0,
    responded: 0,
    declined: 0,
    proposalsSubmitted: 0,
  },
  evaluationCriteria: [],
  attachments: [
    {
      id: 'att1',
      kind: 'field',
      fieldKey: 'rfp_document',
      originalFileName: 'spec.pdf',
      downloadUrl: 'https://example.com/spec.pdf',
    },
  ],
  workflow: { steps: [] },
  activity: [],
  questionnaires: [],
  actions: stubActions,
  contractSubmission: null,
} satisfies GetRfpFormDetailResult;

const payload = buildPayloadFromRfpDetail(detail);
assert.equal(payload.rfp_name, 'From responses', 'details win over typed summary');
assert.equal(payload.scope_of_work, '<p>Scope</p>');
assert.equal(payload.submission_deadline, '2026-02-01');
assert.equal(payload.payment_includes_tax, 'yes');
assert.deepEqual(payload.vendor, [{ id: 'v1', code: 'ACME', name: 'Acme' }]);
assert.equal(Array.isArray(payload.rfp_document), true);
assert.equal(
  (payload.rfp_document as Array<{ name: string }>)[0]?.name,
  'spec.pdf',
);

console.log('rfp-detail-payload.check.ts: ok');
