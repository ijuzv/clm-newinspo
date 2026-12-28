/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/rfp.mapper.check.ts
 */
import {
  firstInvalidRfpPayloadEnum,
  toCategory,
  toBudgetType,
  toRfpType,
  lookupIds,
  evaluationCriteriaRows,
  isToggleOn,
  toRfpStatus,
} from './rfp.mapper.js';
import { RFP_SAVE_INTENT, RFP_STATUS } from './rfp-status.js';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

function main(): void {
  assert(toCategory('it_software') === 'it___software', 'category map');
  assert(
    toCategory('marketing & advertising') === 'marketing___advertising',
    'category marketing label',
  );
  assert(
    toCategory('consulting services') === 'consulting_services',
    'category from form label',
  );
  assert(
    toCategory({ value: 'it_software' }) === toCategory('it_software'),
    'category from object',
  );
  assert(toBudgetType('not_disclosed') === 'not_disclosed', 'budget alias');
  assert(
    toBudgetType('not disclosed') === 'not_disclosed',
    'budget from form label',
  );
  assert(
    toBudgetType('to be determined') === 'to_be_determined',
    'budget TBD label',
  );
  assert(
    toBudgetType('to_be_determined') === 'to_be_determined',
    'budget TBD alias',
  );
  assert(
    toRfpType('professional service') === 'professional_service',
    'type from form label',
  );
  assert(toRfpType('professional_service') === 'professional_service', 'type alias');
  assert(toCategory('nope') === null, 'unknown category');
  assert(
    firstInvalidRfpPayloadEnum(
      { budget_type: 'to be determined', rfp_category: 'other' },
      true,
    ) === null,
    'valid payload enums',
  );
  assert(
    firstInvalidRfpPayloadEnum({ budget_type: 'invalid' }, true) ===
      'Invalid budget type',
    'invalid budget enum',
  );
  assert(
    firstInvalidRfpPayloadEnum({ budget_type: 'invalid' }, false) === null,
    'draft skips enum validation',
  );
  assert(
    lookupIds([{ id: 'a' }, { id: 'a' }, { id: 'b' }]).join(',') === 'a,b',
    'vendor ids',
  );
  assert(!isToggleOn('false'), 'toggle off');
  assert(isToggleOn('true'), 'toggle on');
  assert(
    toRfpStatus(RFP_SAVE_INTENT.DRAFT) === RFP_STATUS.DRAFT,
    'intent draft',
  );
  assert(
    toRfpStatus(RFP_SAVE_INTENT.SUBMIT) === RFP_STATUS.PENDING_APPROVAL,
    'intent submit',
  );

  const rows = evaluationCriteriaRows({
    include_evaluation_criteria: 'true',
    evaluation_criteria: {
      rows: [{ criteria: 'Price', weight: 40, score: 120 }],
    },
  });
  assert(rows.length === 1, 'criteria row');
  assert(rows[0]?.maximumScore === 100, 'score clamped to 100');
  assert(
    evaluationCriteriaRows({ include_evaluation_criteria: 'false' }).length ===
      0,
    'criteria off',
  );

  console.log('rfp.mapper.check.ts: ok');
}

main();
