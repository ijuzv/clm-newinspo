import assert from 'node:assert/strict';
import { consensusStarFill } from './consensus-star-fill.js';

assert.equal(
  consensusStarFill([
    { cellStatus: 'recommend' },
    { cellStatus: 'recommend' },
  ]),
  5,
  '2/2 recommend → 5 stars',
);

assert.equal(
  consensusStarFill([
    { cellStatus: 'recommend' },
    { cellStatus: 'do_not_recommend' },
  ]),
  2.5,
  '1 recommend + 1 do-not → 2.5 stars',
);

assert.equal(
  consensusStarFill([
    { cellStatus: 'skipped' },
    { cellStatus: 'recommend' },
  ]),
  2.5,
  'skipped + recommend → 2.5 stars',
);

assert.equal(
  consensusStarFill([
    { cellStatus: 'pending' },
    { cellStatus: 'recommend' },
  ]),
  2.5,
  'pending + recommend → 2.5 stars',
);

assert.equal(
  consensusStarFill([
    { cellStatus: 'do_not_recommend' },
    { cellStatus: 'do_not_recommend' },
  ]),
  0,
  '0 recommend → 0 stars',
);

assert.equal(
  consensusStarFill([{ cellStatus: 'recommend_with_conditions' }]),
  2.5,
  'conditions alone → 2.5 stars',
);

console.log('consensus-star-fill.check.ts: ok');
