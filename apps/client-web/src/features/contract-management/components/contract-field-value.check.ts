/**
 * Run: pnpm exec tsx apps/client-web/src/features/contract-management/components/contract-field-value.check.ts
 */
import assert from 'node:assert/strict';
import { fieldCellClass, richtextHtml } from './contract-field-value.js';

assert.equal(richtextHtml('text', '<p>Hi</p>'), null);
assert.equal(richtextHtml('richtext', '<p></p>'), null);
assert.equal(richtextHtml('richtext', '<p>Hello</p>'), '<p>Hello</p>');
assert.equal(fieldCellClass(true), 'min-w-0 sm:col-span-2 lg:col-span-3');
assert.equal(fieldCellClass(false), 'min-w-0');

console.log('contract-field-value.check.ts: ok');
