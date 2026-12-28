/**
 * Run: pnpm exec tsx apps/client-web/src/features/rfp-management/lib/rfp-overview-fields.check.ts
 */
import assert from 'node:assert/strict';
import {
  allPayloadRows,
  leftoverPayloadRows,
  overviewRows,
  overviewSectionKeys,
} from './rfp-overview-fields.js';

const schema = {
  fields: [
    {
      id: 'f1',
      type: 'text',
      label: 'RFP Name',
      fieldKey: 'rfp_name',
    },
    {
      id: 'f2',
      type: 'header',
      label: 'Section',
    },
  ],
};

const rows = allPayloadRows(
  { rfp_name: 'Alpha', custom_note: 'extra' },
  schema,
);

assert.equal(rows.length, 2);
assert.equal(rows[0]?.key, 'rfp_name');
assert.equal(rows[0]?.value, 'Alpha');
assert.equal(rows[1]?.key, 'custom_note');
assert.equal(rows[1]?.value, 'Extra');
assert.ok(overviewSectionKeys().has('rfp_name'));
assert.ok(!overviewSectionKeys().has('custom_note'));

const withFallback = overviewRows({}, schema, 'documents');
assert.ok(
  withFallback.some((row) => /\.pdf/i.test(row.value)),
  'sim fallback should invent attachment names',
);

const actual = overviewRows({}, schema, 'documents', { fallback: false });
assert.equal(actual.length, 0);

const leftover = leftoverPayloadRows(
  { rfp_name: 'Alpha', custom_note: 'extra', empty_note: '' },
  schema,
);
assert.equal(leftover.length, 1);
assert.equal(leftover[0]?.key, 'custom_note');

console.log('rfp-overview-fields.check: ok');
