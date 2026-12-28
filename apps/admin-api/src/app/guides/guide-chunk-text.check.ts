/**
 * Run: npx tsx apps/admin-api/src/app/guides/guide-chunk-text.check.ts
 */
import assert from 'node:assert/strict';
import { buildGuideChunkDrafts, stripGuideHtml } from './guide-chunk-text.js';

assert.equal(stripGuideHtml('<p>Hello <b>world</b></p>'), 'Hello world');
assert.equal(stripGuideHtml('<p></p>'), '');

const drafts = buildGuideChunkDrafts([
  {
    id: '11111111-1111-1111-1111-111111111111',
    blockType: 'richtext',
    sortOrder: 1,
    body: '<p>Create an RFP</p>',
    config: {},
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    blockType: 'image',
    sortOrder: 2,
    body: null,
    config: { description: 'flowchart TD; A-->B' },
  },
  {
    id: '33333333-3333-3333-3333-333333333333',
    blockType: 'image',
    sortOrder: 3,
    body: null,
    config: {},
  },
  {
    id: '44444444-4444-4444-4444-444444444444',
    blockType: 'video',
    sortOrder: 4,
    body: null,
    config: {},
  },
]);

assert.equal(drafts.length, 2);
assert.equal(drafts[0]?.chunkKind, 'richtext');
assert.equal(drafts[0]?.content, 'Create an RFP');
assert.equal(drafts[1]?.chunkKind, 'image_description');
assert.equal(drafts[1]?.content, 'flowchart TD; A-->B');
assert.equal(drafts[0]?.chunkIndex, 0);
assert.equal(drafts[1]?.chunkIndex, 1);

console.log('guide-chunk-text.check: ok');
