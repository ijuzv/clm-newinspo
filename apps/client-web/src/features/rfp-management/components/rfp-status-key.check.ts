import assert from 'node:assert/strict';

function statusKey(status: string): string {
  return status.trim().toLowerCase().replace(/ /g, '_');
}

assert.equal(statusKey('Under_evaluation'), 'under_evaluation');
assert.equal(statusKey('Under Review'), 'under_review');
assert.equal(statusKey('Awarded'), 'awarded');
assert.equal(statusKey('pending_approval'), 'pending_approval');

console.log('rfp-status-key.check: ok');
