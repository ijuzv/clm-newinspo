/**
 * Self-check: normalizeFileRefs + clamp.
 * Run: pnpm exec tsx apps/client-web/src/components/normalize-file-refs.check.ts
 */
import {
  clampFileRefs,
  DEFAULT_MAX_FILES,
  normalizeFileRefs,
} from './normalize-file-refs.js';

const one = { path: 'a/b', name: 'a.pdf', size: 1, type: 'application/pdf' };
console.assert(normalizeFileRefs(one).length === 1, 'legacy object');
console.assert(normalizeFileRefs([one, one]).length === 2, 'array');
console.assert(normalizeFileRefs(null).length === 0, 'null');
console.assert(
  clampFileRefs(Array.from({ length: 12 }, (_, i) => ({ ...one, path: String(i) })), {
    multiple: true,
  }).length === DEFAULT_MAX_FILES,
  'max 10',
);
console.assert(
  clampFileRefs([one, one], { multiple: false }).length === 1,
  'single clamp',
);
console.log('normalize-file-refs.check: ok');
