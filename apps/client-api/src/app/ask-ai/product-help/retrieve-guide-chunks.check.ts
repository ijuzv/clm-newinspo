/**
 * Run: npx tsx apps/client-api/src/app/ask-ai/product-help/retrieve-guide-chunks.check.ts
 */
import assert from 'node:assert/strict';
import { vectorLiteral } from './embed-text.js';
import {
  buildProductHelpContextBlock,
  PRODUCT_HELP_NO_MATCH,
} from './product-help.prompt.js';
import type { GuideChunkRetrievalDebug } from './retrieve-guide-chunks.js';

assert.equal(vectorLiteral([0.1, -0.2, 0.3]), '[0.1,-0.2,0.3]');
assert.equal(PRODUCT_HELP_NO_MATCH.includes('matching product help'), true);
assert.equal(
  buildProductHelpContextBlock([]),
  'Guide excerpts: none.',
);
assert.match(
  buildProductHelpContextBlock([
    {
      id: '1',
      content: 'flowchart TD; A-->B',
      moduleCode: 'rfp_management',
      score: 0.91,
    },
  ]),
  /flowchart TD/,
);

const reasons: GuideChunkRetrievalDebug['noMatchReason'][] = [
  'ok',
  'no_seed',
  'seed_below_threshold',
  'no_hits_in_module',
];
assert.equal(reasons.length, 4);

console.log('retrieve-guide-chunks.check: ok');
