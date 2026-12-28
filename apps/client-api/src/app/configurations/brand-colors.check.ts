import assert from 'node:assert/strict';
import {
  DEFAULT_PRIMARY_COLOR,
  normalizeHexColor,
  resolveBrandColor,
} from './brand-colors.js';

assert(normalizeHexColor('#4F46E5') === '#4f46e5', 'lowercase 6-digit');
assert(normalizeHexColor('3200b4') === '#3200b4', 'adds hash');
assert(normalizeHexColor('#abc') === '#aabbcc', 'expands 3-digit');
assert(normalizeHexColor('blue') === null, 'rejects names');
assert(normalizeHexColor('#gg0000') === null, 'rejects invalid hex');
assert(
  resolveBrandColor(null, DEFAULT_PRIMARY_COLOR) === DEFAULT_PRIMARY_COLOR,
  'falls back',
);
