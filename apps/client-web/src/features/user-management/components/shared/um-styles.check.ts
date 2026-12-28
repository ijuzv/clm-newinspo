import assert from 'node:assert/strict';
import {
  umPageSizeSelectClass,
  umSelectClass,
  umSelectOpenClass,
} from './um-styles.js';

assert.match(umSelectClass, /!outline-none/);
assert.match(umSelectClass, /focus-visible:!outline-none/);
assert.match(umSelectClass, /outline-offset-0/);
assert.match(umSelectClass, /data-\[focus-visible\]:ring-2/);
assert.match(umSelectClass, /shadow-none/);
assert.match(umPageSizeSelectClass, /data-\[focus-visible\]:ring-2/);
assert.match(umPageSizeSelectClass, /focus-visible:!outline-none/);
assert.match(umSelectOpenClass, /!border-brand/);
assert.match(umSelectOpenClass, /hover:!border-brand/);
assert.match(umSelectOpenClass, /ring-2/);
assert.doesNotMatch(umSelectClass, /shadow-lg/);

console.log('um-styles.check: ok');
