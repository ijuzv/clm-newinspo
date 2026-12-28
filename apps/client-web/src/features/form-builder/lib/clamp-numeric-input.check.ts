/**
 * Run: pnpm exec tsx apps/client-web/src/features/form-builder/lib/clamp-numeric-input.check.ts
 */
import assert from 'node:assert/strict';
import {
  clampNumericInput,
  clampNumericValue,
} from './clamp-numeric-input.js';

assert.equal(clampNumericInput('50', 3), '50');
assert.equal(clampNumericInput('1234', 3), '123');
assert.equal(clampNumericInput('12.34', 3), '12.3');
assert.equal(clampNumericInput('555-1234', 3), '555-');
assert.equal(clampNumericInput('', 3), '');
assert.equal(clampNumericInput('12.', 3), '12.');
assert.equal(clampNumericInput('99', undefined), '99');
assert.equal(clampNumericInput('5', 0), '');

assert.equal(clampNumericValue('50', 100), '50');
assert.equal(clampNumericValue('150', 100), '100');
assert.equal(clampNumericValue('12.', 100), '12.');

console.log('clamp-numeric-input.check.ts: ok');
