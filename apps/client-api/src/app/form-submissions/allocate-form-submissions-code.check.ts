/**
 * ponytail: sequence cursor + pad width + module code format.
 * Run: npx tsx apps/client-api/src/app/form-submissions/allocate-form-submissions-code.check.ts
 */
import assert from 'node:assert/strict';
import {
  formatModuleCode,
  formatTimestampToken,
  growSequenceWidth,
  isZeroPadTemplate,
  nextSequenceNumber,
  normalizeSequenceCode,
  padSequence,
  parseSequenceCursor,
  sequenceFitsWidth,
  sequenceWidth,
} from '../configurations/configurations.types.js';

assert.equal(parseSequenceCursor(null), 0);
assert.equal(parseSequenceCursor('0089'), 89);
assert.equal(parseSequenceCursor(89), 89);
assert.equal(parseSequenceCursor(0), 0);
assert.equal(nextSequenceNumber(null), 1);
assert.equal(nextSequenceNumber('0089'), 90);
assert.equal(nextSequenceNumber(89), 90);
assert.equal(padSequence(1, 4), '0001');
assert.equal(padSequence(90, 4), '0090');
assert.equal(padSequence(90, 5), '00090');
assert.equal(normalizeSequenceCode('0001'), '0000');
assert.equal(sequenceWidth('00000'), 5);
assert.equal(sequenceFitsWidth(90, 3), true);
assert.equal(sequenceFitsWidth(5678, 3), false);
assert.equal(sequenceFitsWidth(1000, 3), false);
assert.equal(growSequenceWidth(4, 9999), 4);
assert.equal(growSequenceWidth(4, 10000), 5);
assert.equal(growSequenceWidth(3, 10000), 5);
assert.equal(isZeroPadTemplate('0000'), true);
assert.equal(isZeroPadTemplate('0001'), false);
assert.equal(formatModuleCode('CTR', 'ACNE', '0001'), 'CTR-ACNE-0001');

const frozen = new Date(Date.UTC(2026, 7, 19, 5, 7, 8));
assert.equal(formatTimestampToken('YYYYMMDDHHmmss', frozen), '20260819050708');
assert.equal(formatTimestampToken('DDMMYYYYHHmmss', frozen), '19082026050708');

console.log('allocate-form-submissions-code.check.ts: ok');
