import { formatEnum, formatFieldValue } from './format-field-value.js';

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

assert(formatEnum('staffing_recruitment') === 'Staffing & Recruitment', 'option label');
assert(formatEnum('it & software') === 'IT & Software', 'category label');
assert(formatEnum('high') === 'High', 'priority label');
assert(formatEnum('product') === 'Product', 'type label');
assert(formatEnum('pending_approval') === 'Pending Approval', 'title case fallback');
assert(formatFieldValue(null) === '—', 'null');
assert(formatFieldValue(true) === 'Yes', 'boolean');
assert(formatFieldValue({ name: 'Finance' }) === 'Finance', 'lookup name');
assert(formatFieldValue({ id: 'x', code: 'FIN' }) === 'FIN', 'lookup code');
assert(formatFieldValue(['a', 'b']) === 'A, B', 'array');
assert(
  formatFieldValue('mohan.m@sstcloud.com.au') === 'mohan.m@sstcloud.com.au',
  'email keeps its casing',
);

console.log('format-field-value.check.ts: ok');
