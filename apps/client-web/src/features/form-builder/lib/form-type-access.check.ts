/**
 * ponytail: assert-based check for form-type select permission gating.
 * Run: pnpm exec tsx apps/client-web/src/features/form-builder/lib/form-type-access.check.ts
 */
import { canAll } from '../../../lib/permissions/check.js';
import { canSelectFormType } from './form-type-access.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const allowAll = (codes: readonly string[]) => canAll(codes, codes);
const allowNone = (_codes: readonly string[]) => false;
const allowRfp = (codes: readonly string[]) =>
  canAll(['view_rfp_page', 'add_rfp_page'], codes);
const allowProposals = (codes: readonly string[]) =>
  canAll(['view_proposals_page'], codes);
const allowRfpAndProposals = (codes: readonly string[]) =>
  canAll(
    ['view_rfp_page', 'add_rfp_page', 'view_proposals_page'],
    codes,
  );
const allowContract = (codes: readonly string[]) =>
  canAll(['view_contract_page'], codes);

assert(canSelectFormType('general', allowNone) === true, 'general always');
assert(canSelectFormType('hr', allowNone) === true, 'hr always');
assert(canSelectFormType('rfp', allowNone) === false, 'rfp gated');
assert(canSelectFormType('rfp', allowRfp) === true, 'rfp with rfp perms');
assert(
  canSelectFormType('proposals', allowRfp) === false,
  'rfp alone does not unlock proposals',
);
assert(
  canSelectFormType('proposals', allowProposals) === true,
  'proposals with proposals perm',
);
assert(
  canSelectFormType('evaluation', allowRfp) === false,
  'evaluation needs proposals too',
);
assert(
  canSelectFormType('evaluation', allowRfpAndProposals) === true,
  'evaluation with rfp + proposals',
);
assert(
  canSelectFormType('contract', allowContract) === true,
  'contract with view_contract_page',
);
assert(
  canSelectFormType('contract', allowNone) === false,
  'contract gated',
);
assert(canSelectFormType('rfp', allowAll) === true, 'full canAll allows rfp');

console.log('form-type-access.check: ok');
