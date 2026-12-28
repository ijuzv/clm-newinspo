import assert from 'node:assert/strict';
import {
  fieldChromeClass,
  fieldDisabledClass,
  fieldFloatingShellClass,
  fieldFocusClass,
  fieldHoverClass,
  fieldSearchInputClass,
} from './field-styles.js';

assert.match(fieldHoverClass, /hover:border-brand\/40/);
assert.match(fieldHoverClass, /hover:bg-brand-hover\/40/);
assert.match(fieldFocusClass, /focus:ring-2/);
assert.match(fieldDisabledClass, /disabled:bg-brand-hover/);
assert.match(fieldDisabledClass, /disabled:hover:bg-brand-hover/);
assert.match(fieldChromeClass, /hover:border-brand/);
assert.match(fieldFloatingShellClass, /has-\[:disabled\]:hover:bg-brand-hover/);
assert.match(fieldSearchInputClass, /contract-search/);
assert.match(fieldSearchInputClass, /hover:bg-brand-hover\/40/);

console.log('field-styles.check: ok');
