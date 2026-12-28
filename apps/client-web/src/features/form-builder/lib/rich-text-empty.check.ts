/**
 * Run: pnpm exec tsx apps/client-web/src/features/form-builder/lib/rich-text-empty.check.ts
 */
import assert from 'node:assert/strict';
import { isRichTextEmpty } from './rich-text-empty.js';
import { isFieldFilled, type FormField } from './form-types.js';

assert.equal(isRichTextEmpty(undefined), true);
assert.equal(isRichTextEmpty(''), true);
assert.equal(isRichTextEmpty('<p></p>'), true);
assert.equal(isRichTextEmpty('<p><br></p>'), true);
assert.equal(isRichTextEmpty('<p><br/></p>'), true);
assert.equal(isRichTextEmpty('<p>&nbsp;</p>'), true);
assert.equal(isRichTextEmpty('<p>\u200b</p>'), true);
assert.equal(isRichTextEmpty('<p><br class="ProseMirror-trailingBreak"></p>'), true);
assert.equal(isRichTextEmpty('<p>Hello</p>'), false);

const rich = {
  id: 'r1',
  type: 'richtext',
  label: 'Description',
  required: true,
} as FormField;

assert.equal(isFieldFilled(rich, '<p></p>'), false);
assert.equal(isFieldFilled(rich, '<p>Scope</p>'), true);

console.log('rich-text-empty.check.ts: ok');
