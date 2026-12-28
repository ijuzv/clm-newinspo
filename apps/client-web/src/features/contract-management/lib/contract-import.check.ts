/**
 * ponytail: requestor preview shows name; API still gets user id.
 * Target status label maps to completed | executed.
 * Run: npx tsx apps/client-web/src/features/contract-management/lib/contract-import.check.ts
 */
import assert from 'node:assert/strict';
import {
  displayOptionLabel,
  resolveOptionValue,
  valuesToApiItem,
  TARGET_STATUS_KEY,
  type ImportColumn,
} from './contract-import.js';

const options = [
  { label: 'Ada Lovelace (E1)', value: 'user-ada' },
  { label: 'Grace Hopper (E2)', value: 'user-grace' },
];

assert.equal(resolveOptionValue('Ada Lovelace (E1)', options), 'user-ada');
assert.equal(resolveOptionValue('user-grace', options), 'user-grace');
assert.equal(resolveOptionValue('unknown', options), 'unknown');
assert.equal(displayOptionLabel('user-ada', options), 'Ada Lovelace (E1)');
assert.equal(
  displayOptionLabel('Grace Hopper (E2)', options),
  'Grace Hopper (E2)',
);
assert.equal(displayOptionLabel('missing', options), 'missing');

const statusCol: ImportColumn = {
  header: 'Target status',
  fieldKey: TARGET_STATUS_KEY,
  type: 'select',
  required: true,
  part: 'targetStatus',
  options: [
    { label: 'Completed', value: 'completed' },
    { label: 'Executed', value: 'executed' },
  ],
};
assert.equal(
  valuesToApiItem({ [TARGET_STATUS_KEY]: 'Executed' }, [statusCol], [])
    .targetStatus,
  'executed',
);
assert.equal(
  valuesToApiItem({ [TARGET_STATUS_KEY]: 'Completed' }, [statusCol], [])
    .targetStatus,
  'completed',
);
assert.equal(valuesToApiItem({}, [statusCol], []).targetStatus, undefined);
assert.equal(
  displayOptionLabel('executed', statusCol.options),
  'Executed',
);

console.log('contract-import.check.ts: ok');
