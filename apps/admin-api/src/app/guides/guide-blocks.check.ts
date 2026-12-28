import assert from 'node:assert/strict';
import { normalizeGuideBlocks } from './guide-blocks.js';

const rows = normalizeGuideBlocks([
  { id: 'one', blockType: 'richtext', body: '<p>Hello</p><script>alert(1)</script>' },
  { id: 'two', blockType: 'separator', config: { style: 'line', width: 'half' } },
  { id: 'three', blockType: 'callout', body: '<p>Tip</p>', config: { tone: 'tip' } },
  {
    id: 'img',
    blockType: 'image',
    config: {
      alt: 'Flow',
      description: 'flowchart TD; A-->B',
      file: {
        fileKey: 'guides/a.png',
        originalFileName: 'a.png',
        contentType: 'image/png',
        sizeBytes: 12,
      },
    },
  },
]);

assert.equal(rows.length, 4);
assert.deepEqual(
  rows.map((row) => row.blockType),
  ['richtext', 'separator', 'callout', 'image'],
);
assert.deepEqual(
  rows.map((row) => row.sortOrder),
  [0, 1, 2, 3],
);
assert.deepEqual(
  rows.map((row) => row.id),
  ['one', 'two', 'three', 'img'],
);
assert.equal(rows[0]?.body?.includes('script'), true);
assert.equal(rows[3]?.config.description, 'flowchart TD; A-->B');

console.log('guide-blocks.check ok');
