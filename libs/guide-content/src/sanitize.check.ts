import assert from 'node:assert/strict';
import { sanitizeGuideHtml, videoEmbedUrl } from './sanitize.js';

const dirty =
  '<p>Hello</p><script>alert(1)</script><a href="javascript:alert(1)">x</a>';
const clean = sanitizeGuideHtml(dirty);
assert.equal(clean.includes('<script'), false);
assert.equal(clean.includes('javascript:'), false);
assert.equal(clean.includes('Hello'), true);

assert.equal(
  videoEmbedUrl('https://www.youtube.com/watch?v=abcdefghijk'),
  'https://www.youtube-nocookie.com/embed/abcdefghijk',
);
assert.equal(videoEmbedUrl('https://evil.example/watch?v=abc'), null);

console.log('sanitize.check ok');
