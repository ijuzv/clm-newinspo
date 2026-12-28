/**
 * Runnable check: exclusive claim closes the previous overlay.
 * Run: npx tsx apps/client-web/src/lib/exclusive-overlay.self-check.ts
 */
import { claimOverlay } from './exclusive-overlay.js';

let closedA = false;
let closedB = false;

const releaseA = claimOverlay(() => {
  closedA = true;
});
const releaseB = claimOverlay(() => {
  closedB = true;
});

releaseA();
releaseB();

if (!closedA) throw new Error('expected claim B to close A');
if (closedB) throw new Error('expected release alone not to call closer');

console.log('exclusive-overlay.self-check: ok');
