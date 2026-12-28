/**
 * Design-preview mocks must match GET /rfp and GET /rfp/:id/detail shapes.
 * Run: npx tsx apps/client-web/src/features/rfp-management/lib/rfp-design-mock.check.ts
 */
import assert from 'node:assert/strict';
import {
  RFP_DESIGN_LIST,
  rfpDesignDetail,
  rfpDesignListKeys,
} from './rfp-design-mock.js';
import { needsDecision } from './rfp-design-helpers.js';

assert.equal(RFP_DESIGN_LIST.items.length, RFP_DESIGN_LIST.total);
assert.equal(RFP_DESIGN_LIST.offset, 1);

for (const row of RFP_DESIGN_LIST.items) {
  assert.deepEqual(Object.keys(row).sort(), [...rfpDesignListKeys()].sort());
}

const detail = rfpDesignDetail('rfp-crm-001');
assert.equal(detail.rfpNumber, 'RFP-IT-2026-014');
assert.equal(detail.summary.rfpName, 'Enterprise CRM Implementation');
assert.equal(detail.vendorSummary.totalInvited, 6);
assert.equal(detail.proposals.length, 3);
assert.equal(detail.evaluationCriteria.length, 4);
assert.equal(detail.workflow.steps.length, 4);
assert.equal(detail.actions.canEvaluate, true);
assert.equal(detail.canStartEvaluationWorkflow, false);

const cloud = rfpDesignDetail('rfp-cloud-002');
assert.equal(cloud.summary.rfpName, 'Cloud Hosting Renewal');
assert.notEqual(cloud.summary.description, detail.summary.description);
assert.equal(cloud.summary.maximumBudget, '240000');
assert.equal(cloud.proposals.length, 1);
assert.equal(cloud.canStartEvaluationWorkflow, true);

const legal = rfpDesignDetail('rfp-legal-004');
assert.equal(legal.summary.rfpName, 'Legal Advisory Panel');
assert.match(legal.requirements.businessRequirements ?? '', /contract turnaround/);
assert.doesNotMatch(legal.requirements.businessRequirements ?? '', /SSO/);
assert.doesNotMatch(
  legal.evaluationCriteria[0]?.description ?? '',
  /SSO, audit/,
);
assert.equal(legal.timeline.evaluationStartDate, '2027-02-03');

const crm = RFP_DESIGN_LIST.items.find((row) => row.id === 'rfp-crm-001');
const awarded = RFP_DESIGN_LIST.items.find((row) => row.id === 'rfp-soc-006');
assert.equal(crm ? needsDecision(crm) : false, true);
assert.equal(awarded ? needsDecision(awarded) : true, false);
