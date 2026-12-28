/**
 * Run: pnpm exec tsx apps/client-api/src/app/common/run-after-response.check.ts
 */
import { runAfterResponse } from './run-after-response.js';

async function main() {
  let ran = false;
  runAfterResponse(async () => {
    ran = true;
  }, 'check-ok');

  await new Promise((r) => setTimeout(r, 20));
  if (!ran) throw new Error('runAfterResponse did not run task');

  let started = false;
  runAfterResponse(async () => {
    started = true;
    throw new Error('expected');
  }, 'check-fail');

  await new Promise((r) => setTimeout(r, 20));
  if (!started) throw new Error('failing task did not start');

  console.log('run-after-response.check.ts: ok');
}

void main();
