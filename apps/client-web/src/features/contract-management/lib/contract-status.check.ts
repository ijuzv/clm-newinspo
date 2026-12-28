/**
 * ponytail: list / detail / history share one tone map.
 * Run: npx tsx apps/client-web/src/features/contract-management/lib/contract-status.check.ts
 */
import { workflowStatusTone } from './contract-status.js';

const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};

const cases: Array<[string, string]> = [
  ['initiated', 'bg-brand'],
  ['reinitiated', 'bg-brand'],
  ['draft', 'bg-brand-ink/40'],
  ['submitted', 'bg-brand'],
  ['review', 'bg-brand-accent'],
  ['referback', 'bg-amber-500'],
  ['refer_back', 'bg-amber-500'],
  ['rejected', 'bg-red-500'],
  ['approved', 'bg-emerald-500'],
  ['esign-initiated', 'bg-brand'],
  ['completed', 'bg-emerald-500'],
  ['executed', 'bg-emerald-600'],
];

for (const [status, expectedDot] of cases) {
  const tone = workflowStatusTone(status);
  assert(tone.dot === expectedDot, `dot for ${status}: got ${tone.dot}`);
  assert(tone.badge.includes('text-'), `badge for ${status}`);
  assert(tone.rail.startsWith('border-l-'), `rail for ${status}`);
  assert(tone.solid.includes('bg-'), `solid for ${status}`);
}

assert(
  workflowStatusTone('submitted').badge ===
    workflowStatusTone('Submitted').badge,
  'badge case-insensitive',
);

console.log('contract-status.check.ts: ok');
