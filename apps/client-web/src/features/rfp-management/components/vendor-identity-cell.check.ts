import assert from 'node:assert/strict';
import { vendorInitials } from './vendor-identity-cell.js';

assert.equal(vendorInitials('Apex Logistics'), 'AL');
assert.equal(vendorInitials('SST'), 'SS');
assert.equal(vendorInitials('  Zenith IT Services  '), 'ZI');
assert.equal(vendorInitials(''), '?');
assert.equal(vendorInitials(null), '?');

console.log('vendor-identity-cell.check.ts: ok');
