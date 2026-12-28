/**
 * Run: npx tsx apps/client-api/src/app/ask-ai/asked-page-size.check.ts
 */
import assert from 'node:assert/strict';
import { askedAskAiPageSize } from './asked-page-size.js';

assert.equal(askedAskAiPageSize('is there any item with IT & Software'), 10);
assert.equal(askedAskAiPageSize('top 5'), 5);
assert.equal(askedAskAiPageSize('give 30'), 30);
assert.equal(askedAskAiPageSize('20 RFPs'), 20);
assert.equal(askedAskAiPageSize('show me 20 contracts'), 20);
assert.equal(askedAskAiPageSize('give all'), 100);
assert.equal(askedAskAiPageSize('give fully'), 100);
assert.equal(askedAskAiPageSize('everything'), 100);
assert.equal(askedAskAiPageSize('give 120'), 100);

console.log('asked-page-size.check: ok');
