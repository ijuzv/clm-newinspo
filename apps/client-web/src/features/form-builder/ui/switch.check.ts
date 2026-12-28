/**
 * Run: pnpm exec tsx apps/client-web/src/features/form-builder/ui/switch.check.ts
 * Sanity: compact switch stays inline (no HeroUI field column layout).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(dir, 'switch.tsx'), 'utf8');

assert.match(src, /role="switch"/);
assert.match(src, /inline-flex/);
assert.doesNotMatch(src, /@heroui\/react/);
assert.doesNotMatch(src, /className=.*flex-col/);

console.log('switch compact layout check ok');
