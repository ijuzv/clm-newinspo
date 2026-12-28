import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  articleChanged,
  collectionChanged,
  collectionsToCopy,
  collectionVersionChanged,
  idsToDeactivate,
} from './guide-copy.js';

const rows = [
  {
    id: 'draft',
    status: 'draft',
    isActive: true,
    articles: [{ id: 'a', blocks: [{ id: 'b' }] }],
  },
  {
    id: 'live',
    status: 'published',
    isActive: true,
    articles: [{ id: 'article', blocks: [{ id: 'block' }] }],
  },
  { id: 'gone', status: 'published', isActive: false, articles: [] },
];

const copy = collectionsToCopy(rows);
assert.deepEqual(
  copy.map((row) => row.id),
  ['live'],
);
assert.deepEqual(copy[0]?.articles[0]?.blocks.map((block) => block.id), ['block']);

assert.deepEqual(idsToDeactivate(['live', 'old'], copy.map((row) => row.id)), ['old']);

const article = {
  title: 'Intro',
  summary: null,
  blocks: [
    { blockType: 'image', sortOrder: 0, body: null, config: { alt: 'a', width: 'full' } },
    { blockType: 'richtext', sortOrder: 1, body: '<p>Hi</p>', config: {} },
  ],
};
assert.equal(articleChanged(null, article), false);
assert.equal(
  articleChanged(article, {
    ...article,
    blocks: [
      { blockType: 'richtext', sortOrder: 1, body: '<p>Hi</p>', config: {} },
      { blockType: 'image', sortOrder: 0, body: null, config: { width: 'full', alt: 'a', href: undefined } },
    ],
  }),
  false,
);
assert.equal(articleChanged(article, { ...article, title: 'Intro 2' }), true);
assert.equal(
  articleChanged(article, { ...article, blocks: [...article.blocks].reverse().map((b, i) => ({ ...b, sortOrder: i })) }),
  true,
);

const collection = { title: 'Start', description: 'Basics', sortOrder: 0 };
assert.equal(collectionChanged(collection, { ...collection }), false);
assert.equal(collectionChanged(collection, { ...collection, sortOrder: 1 }), true);
assert.equal(collectionVersionChanged(collection, { ...collection, sortOrder: 1 }), false);
assert.equal(collectionVersionChanged(collection, { ...collection, title: 'Begin' }), true);
assert.equal(collectionVersionChanged(collection, { ...collection, description: null }), true);
assert.equal(
  collectionVersionChanged({ ...collection, description: null }, { ...collection, description: null }),
  false,
);

const service = readFileSync(new URL('./guides.service.ts', import.meta.url), 'utf8');
const publish = service.slice(service.indexOf('async publish'), service.indexOf('async unpublish'));
const unpublish = service.slice(service.indexOf('async unpublish'), service.indexOf('async remove'));
assert.equal(/syncGuidesDirectly|resolveDbConfig/.test(publish), false);
assert.equal(/syncGuidesDirectly|resolveDbConfig/.test(unpublish), false);
assert.equal(service.includes('syncGuidesDirectly'), true);

console.log('guide-copy.check ok');
