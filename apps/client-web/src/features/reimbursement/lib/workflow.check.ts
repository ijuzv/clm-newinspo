/**
 * ponytail: assert workflow progression for reimbursement approvals.
 * Run: pnpm exec tsx apps/client-web/src/features/reimbursement/lib/workflow.check.ts
 */
import { buildWorkflowSteps, getWorkflowDefinition } from './workflows.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const travel = getWorkflowDefinition('TRAVEL');
assert(travel.steps.length === 2, 'Travel has Manager → Finance');
assert(travel.steps[0]!.code === 'MANAGER', 'first step Manager');
assert(travel.steps[1]!.code === 'FINANCE', 'second step Finance');

const training = getWorkflowDefinition('TRAINING_CERTIFICATION');
assert(training.steps.length === 3, 'Training has 3 steps');
assert(training.steps[1]!.code === 'DEPT_HEAD', 'middle is Dept Head');

const steps = buildWorkflowSteps('TRAVEL');
assert(steps[0]!.status === 'CURRENT', 'first step current on submit');
assert(steps[1]!.status === 'PENDING', 'second step pending');

console.log('reimbursement workflow.check: ok');
