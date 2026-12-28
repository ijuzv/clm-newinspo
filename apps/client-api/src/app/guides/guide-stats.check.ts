import assert from 'node:assert/strict';
import { hasMedia, latestDate, readingMinutes } from './guide-stats.js';

assert.equal(hasMedia([{ blockType: 'richtext' }, { blockType: 'separator' }]), false);
assert.equal(hasMedia([{ blockType: 'richtext' }, { blockType: 'video' }]), true);

assert.equal(readingMinutes([]), 1);
assert.equal(readingMinutes([{ blockType: 'richtext', body: '<p>one two</p>' }]), 1);
const longBody = `<p>${'word '.repeat(450)}</p>`;
assert.equal(readingMinutes([{ blockType: 'richtext', body: longBody }]), 3);
assert.equal(readingMinutes([{ blockType: 'image', body: longBody }]), 1);
assert.equal(
  readingMinutes([{ blockType: 'callout', body: '<b>a</b><i>b</i>' }]),
  1,
);

const a = new Date('2026-01-01');
const b = new Date('2026-03-01');
assert.equal(latestDate([a, b]).getTime(), b.getTime());

console.log('guide-stats checks passed');
