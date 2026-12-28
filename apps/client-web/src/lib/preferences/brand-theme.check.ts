/**
 * Brand hex + contrast floors.
 * Run: npx tsx apps/client-web/src/lib/preferences/brand-theme.check.ts
 */
import assert from 'node:assert/strict';
import {
  DEFAULT_PRIMARY_COLOR,
  brandNeedsContrastAdjust,
  contrastRatio,
  ensureContrast,
  normalizeHexColor,
  resolveBrandColors,
} from './brand-theme.js';

assert.equal(normalizeHexColor('#4F46E5'), '#4f46e5');
assert.equal(normalizeHexColor('#abc'), '#aabbcc');
assert.equal(normalizeHexColor('nope'), null);
assert.deepEqual(resolveBrandColors(null, 'zz'), {
  primaryColor: DEFAULT_PRIMARY_COLOR,
  secondaryColor: '#3200b4',
});

assert.ok(contrastRatio('#000000', '#ffffff') > 20);
assert.ok(contrastRatio('#4f46e5', '#ffffff') >= 4.5);

const yellow = '#facc15';
assert.ok(contrastRatio(yellow, '#ffffff') < 4.5);
assert.ok(contrastRatio(ensureContrast(yellow, '#ffffff', 4.5), '#ffffff') >= 4.5);
assert.equal(
  brandNeedsContrastAdjust({
    primaryColor: yellow,
    secondaryColor: '#3200b4',
  }),
  true,
);
assert.equal(
  brandNeedsContrastAdjust({
    primaryColor: DEFAULT_PRIMARY_COLOR,
    secondaryColor: '#3200b4',
  }),
  false,
);
