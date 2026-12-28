/**
 * ponytail: shared response select must stay aligned with responseRowToValue inputs.
 */
import assert from 'node:assert/strict';
import { FORM_RESPONSE_VALUE_SELECT } from './response-row.select.js';

const keys = Object.keys(FORM_RESPONSE_VALUE_SELECT).sort();
assert.deepEqual(keys, [
  'currencyCode',
  'dateFrom',
  'dateTo',
  'dialCode',
  'fieldId',
  'lookupOptionRef',
  'optionValueRef',
  'phoneNumber',
  'valueBool',
  'valueDate',
  'valueNum',
  'valueText',
  'valueTs',
]);
assert.equal('valueAttachmentId' in FORM_RESPONSE_VALUE_SELECT, false);
assert.equal('id' in FORM_RESPONSE_VALUE_SELECT, false);

console.log('response-row.select.check.ts: ok');
