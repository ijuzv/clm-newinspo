/**
 * Run: pnpm exec tsx apps/client-web/src/features/rfp-management/components/scroll-chain-y.check.ts
 */
import assert from 'node:assert/strict';
import { canScrollYFurther } from './scroll-chain-y.js';

const el = {
  scrollTop: 0,
  scrollHeight: 100,
  clientHeight: 100,
} as HTMLElement;
assert.equal(canScrollYFurther(el, 10), false);
assert.equal(canScrollYFurther(el, -10), false);

const tall = {
  scrollTop: 0,
  scrollHeight: 400,
  clientHeight: 100,
} as HTMLElement;
assert.equal(canScrollYFurther(tall, 10), true);
assert.equal(canScrollYFurther(tall, -10), false);
tall.scrollTop = 300;
assert.equal(canScrollYFurther(tall, 10), false);
assert.equal(canScrollYFurther(tall, -10), true);

console.log('scroll-chain-y.check: ok');
