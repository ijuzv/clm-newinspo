/**
 * Run: pnpm exec tsx apps/client-web/src/features/form-builder/lib/date-field-cascade.check.ts
 */
import assert from 'node:assert/strict';
import {
  applyClearFieldKeysOnChange,
  handleConditionalFormChange,
} from './form-conditions.js';
import type { FormField } from './form-types.js';

const fields = [
  {
    id: 'rfp-submission-start-date',
    type: 'date',
    label: 'Start',
    fieldKey: 'submission_start_date',
    clearFieldKeysOnChange: [
      'submission_deadline',
      'vendor_question_deadline',
    ],
  },
  {
    id: 'rfp-submission-deadline',
    type: 'date',
    label: 'Deadline',
    fieldKey: 'submission_deadline',
    minDateFromFieldKey: 'submission_start_date',
  },
  {
    id: 'rfp-vendor-question-deadline',
    type: 'date',
    label: 'Vendor Q',
    fieldKey: 'vendor_question_deadline',
    enabledWhenAllFilled: ['submission_start_date', 'submission_deadline'],
    minDateOnOrAfterFieldKey: 'submission_start_date',
    maxDateFromFieldKey: 'submission_deadline',
  },
] as FormField[];

const filled = {
  'rfp-submission-start-date': '2026-03-01',
  'rfp-submission-deadline': '2026-03-20',
  'rfp-vendor-question-deadline': '2026-03-10',
};

const cleared = applyClearFieldKeysOnChange(
  fields,
  { ...filled, 'rfp-submission-start-date': '2026-03-05' },
  'rfp-submission-start-date',
  filled,
);
assert.equal(cleared['rfp-submission-deadline'], '');
assert.equal(cleared['rfp-vendor-question-deadline'], '');

const viaHandler = handleConditionalFormChange(
  fields,
  filled,
  'rfp-submission-start-date',
  '2026-04-01',
);
assert.equal(viaHandler['rfp-submission-deadline'], '');
assert.equal(viaHandler['rfp-vendor-question-deadline'], '');
assert.equal(viaHandler['rfp-submission-start-date'], '2026-04-01');

const unchanged = applyClearFieldKeysOnChange(
  fields,
  filled,
  'rfp-submission-start-date',
  filled,
);
assert.equal(unchanged['rfp-submission-deadline'], '2026-03-20');

console.log('date-field-cascade.check.ts: ok');
