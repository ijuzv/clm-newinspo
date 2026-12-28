/**
 * Run: pnpm exec tsx apps/client-web/src/features/rfp-management/lib/rfp-lifecycle-sim.check.ts
 */
import {
  allEvaluatorsCompleted,
  approveRfp,
  averageScore,
  awardSelectedVendor,
  activityForRole,
  canCompleteEvaluation,
  completeEvaluation,
  createLifecycleState,
  inviteVendors,
  raiseEvaluatorClarification,
  raiseVendorClarification,
  recommendationCount,
  rejectRfp,
  requestRfpClarification,
  resetLifecycleState,
  reviewedCount,
  selectVendor,
  SIM_VENDOR_SELF_ID,
  startEvaluation,
  submitRfpForApproval,
  submitVendorProposal,
  simWorkflowSteps,
  tabsForRole,
  totalScore,
  upsertEvaluation,
  vendorOwnClarifications,
  vendorRowStatus,
} from './rfp-lifecycle-sim.js';

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function advanceToEvaluation() {
  let state = createLifecycleState();
  state = submitRfpForApproval(state, '2026-08-02');
  state = approveRfp(state, 'approver_1', '2026-08-03');
  state = approveRfp(state, 'approver_2', '2026-08-04');
  state = inviteVendors(state, '2026-08-05');
  state = submitVendorProposal(state, '2026-08-12T10:35:00.000Z');
  return startEvaluation(state, '2026-08-16');
}

assert(tabsForRole('rfp_owner').join() === 'overview,evaluation', 'owner tabs');
assert(tabsForRole('approver_1').join() === 'overview', 'approver 1 tabs');
assert(tabsForRole('evaluator_1').join() === 'overview,evaluation', 'evaluator tabs');
assert(
  tabsForRole('final_approver').join() === 'overview,evaluation,final_approver',
  'final approver tabs',
);
assert(tabsForRole('vendor').join() === 'overview', 'vendor tabs');

const draftSteps = simWorkflowSteps(createLifecycleState());
assert(draftSteps[0]?.status === 'current', 'owner is current in draft');
assert(draftSteps[1]?.status === 'pending', 'approver waits in draft');

const seed = createLifecycleState();
assert(seed.rfpStatus === 'draft', 'starts draft');
assert(seed.approvals.approver_1 === 'pending' && seed.approvals.approver_2 === 'pending', 'approvals pending');
assert(seed.vendors.every((vendor) => vendor.invitationStatus === 'not_invited'), 'not invited');
assert(seed.vendors.every((vendor) => vendorRowStatus(vendor) === 'not_invited'), 'row status not invited');
assert(seed.clarifications.length === 0, 'no clarifications');
assert(seed.selectedVendorId == null, 'no selected proposal');
assert(!canCompleteEvaluation(seed, 'evaluator_1'), 'cannot evaluate before start');
assert(submitVendorProposal(seed, 'x').vendorSelf.proposalStatus === 'none', 'cannot submit before invite');

const pending = submitRfpForApproval(createLifecycleState(), '2026-08-02');
assert(rejectRfp(pending, 'approver_1', '2026-08-03').rfpStatus === 'rejected', 'approver 1 reject');
assert(
  requestRfpClarification(pending, 'approver_1', '2026-08-03').rfpStatus === 'refer_back',
  'approver 1 clarification',
);
assert(
  submitRfpForApproval(
    requestRfpClarification(pending, 'approver_1', '2026-08-03'),
    '2026-08-04',
  ).rfpStatus === 'pending_approval',
  'owner can resubmit after clarification',
);
assert(rejectRfp(pending, 'approver_2', 'x').rfpStatus === 'pending_approval', 'approver 2 waits');

const ready = advanceToEvaluation();
assert(ready.rfpStatus === 'under_evaluation', 'under evaluation');
assert(
  ready.vendors.filter((vendor) => vendorRowStatus(vendor) === 'submitted').length === 3,
  'submitted vendors',
);
assert(totalScore(ready.evaluations.evaluator_1.v_cloud) === 92, 'cloud e1 total');
assert(reviewedCount(ready, 'evaluator_1') === 4, 'e1 reviewed');
assert(canCompleteEvaluation(ready, 'evaluator_1'), 'e1 can complete');
assert(canCompleteEvaluation(ready, 'evaluator_3'), 'e3 no-rec can complete');

const afterE1 = completeEvaluation(ready, 'evaluator_1', '2026-08-16');
assert(afterE1.progress.evaluator_1.completed, 'e1 completed');
assert(!canCompleteEvaluation(afterE1, 'evaluator_1'), 'e1 locked after complete');

const incomplete = upsertEvaluation(ready, 'evaluator_1', 'v_tech', {
  recommendation: null,
});
assert(!canCompleteEvaluation(incomplete, 'evaluator_1'), 'missing rec blocks complete');

let all = ready;
for (const role of ['evaluator_1', 'evaluator_2', 'evaluator_3', 'evaluator_4'] as const) {
  all = completeEvaluation(all, role, '2026-08-19');
}
assert(allEvaluatorsCompleted(all), 'all evaluators done');
assert(averageScore(all, 'v_cloud') === 92.3, 'cloud average');
assert(averageScore(all, 'v_tech') === 85.5, 'tech average');
assert(averageScore(all, 'v_digital') === 78.2, 'digital average');
assert(averageScore(all, 'v_enterprise') === 76.5, 'enterprise average');
assert(recommendationCount(all, 'v_cloud').count === 3, 'cloud recs');
assert(recommendationCount(all, 'v_enterprise').count === 0, 'enterprise recs');

const selected = selectVendor(all, 'v_cloud');
const awarded = awardSelectedVendor(selected, 'Best score and fit', '2026-08-20', 'Final Approver');
assert(awarded.rfpStatus === 'awarded', 'awarded');
assert(awarded.vendors.find((v) => v.id === 'v_cloud')?.proposalStatus === 'selected', 'selected');
assert(vendorRowStatus(awarded.vendors.find((v) => v.id === 'v_cloud')!) === 'selected', 'row selected');
assert(
  awarded.vendors.filter((v) => v.proposalStatus === 'not_selected').length === 3,
  'others not selected',
);
assert(
  awardSelectedVendor(all, 'x', '2026-08-20', 'Final Approver').rfpStatus !== 'awarded',
  'cannot award without selection',
);

const reset = resetLifecycleState();
assert(reset.rfpStatus === 'draft', 'reset to draft');
assert(reset.approvals.approver_1 === 'pending', 'reset approvals');
assert(reset.clarifications.length === 0, 'reset clarifications');
assert(reset.awardJustification === '', 'reset award');
assert(Object.keys(reset.evaluations.evaluator_1).length === 0, 'reset scores');

const invited = inviteVendors(
  approveRfp(
    approveRfp(submitRfpForApproval(createLifecycleState(), 'd'), 'approver_1', 'd2'),
    'approver_2',
    'd3',
  ),
  'd4',
);
assert(invited.vendorSelf.invitationStatus === 'responded', 'vendor invited');
assert(
  invited.vendors.filter((vendor) => vendorRowStatus(vendor) === 'viewed').length === 3,
  'accepted vendors show viewed',
);
assert(
  invited.vendors.some((vendor) => vendorRowStatus(vendor) === 'declined'),
  'declined vendor shows declined',
);
assert(
  activityForRole(invited.activity, 'vendor').every(
    (item) => item.vendorId === SIM_VENDOR_SELF_ID,
  ),
  'vendor activity is scoped',
);
assert(
  !activityForRole(invited.activity, 'rfp_owner').some(
    (item) => item.vendorId === SIM_VENDOR_SELF_ID,
  ),
  'owner activity unchanged',
);
const afterSubmit = submitVendorProposal(invited, '2026-08-12T10:35:00.000Z');
assert(afterSubmit.vendorSelf.proposalStatus === 'submitted', 'vendor submitted');
assert(
  submitVendorProposal(afterSubmit, '2026-08-12T11:00:00.000Z').vendorSelf.submittedAt ===
    '2026-08-12T10:35:00.000Z',
  'submit is idempotent',
);
const afterRaise = raiseVendorClarification(
  invited,
  { subject: 'Sandbox URL', question: 'Please share a sandbox?' },
  '2026-08-14T09:00:00.000Z',
);
assert(
  vendorOwnClarifications(afterRaise).some((item) => item.subject === 'Sandbox URL'),
  'raised clarification appears',
);
assert(
  raiseVendorClarification(invited, { subject: '  ', question: 'x' }, '2026-08-14').clarifications
    .length === invited.clarifications.length,
  'empty subject ignored',
);
const afterEvalAsk = raiseEvaluatorClarification(
  ready,
  'v_cloud',
  'evaluator_1',
  { subject: 'Sandbox URL', question: 'Please share a sandbox?' },
  '2026-08-16T09:00:00.000Z',
);
assert(
  afterEvalAsk.clarifications.some(
    (item) => item.subject === 'Sandbox URL' && item.direction === 'evaluator_to_vendor',
  ),
  'evaluator clarification added',
);

console.log('rfp-lifecycle-sim.check.ts: ok');
