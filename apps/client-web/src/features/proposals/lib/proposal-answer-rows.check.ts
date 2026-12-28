import assert from 'node:assert/strict';
/**
 * Run: pnpm exec tsx apps/client-web/src/features/proposals/lib/proposal-answer-rows.check.ts
 */
import {
  criteriaRows,
  evaluationCriteriaFromPayload,
  parseJsonValue,
} from './proposal-answer-rows.js';

const parsed = parseJsonValue(
  '{"rows":[{"id":"1","item":"Widget","quantity":2,"unitPrice":10}]}',
);
assert.equal(criteriaRows(parsed).length, 1);
assert.equal(criteriaRows(parsed)[0]?.item, 'Widget');
assert.equal(criteriaRows('not-json').length, 0);
assert.deepEqual(parseJsonValue({ rows: [] }), { rows: [] });

const mapped = evaluationCriteriaFromPayload(
  {
    evaluation_criteria: {
      rows: [
        {
          id: '01a07fd7-0982-702e-B5a7-Acbea0c13f2d',
          criteria: 'Technical Capability',
          description: 'Technical Capability',
          weight: 30,
          score: 100,
        },
      ],
    },
  },
  {
    fields: [{ id: 'c1', type: 'evaluationCriteria', fieldKey: 'evaluation_criteria' }],
  },
);
assert.equal(mapped.length, 1);
assert.equal(mapped[0]?.criteria, 'Technical Capability');
assert.equal(mapped[0]?.weight, 30);
assert.equal(mapped[0]?.score, 100);

console.log('proposal-answer-rows.check.ts: ok');
