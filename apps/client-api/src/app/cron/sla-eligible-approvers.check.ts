/**
 * ponytail: assert-based self-check for SLA escalate grouping / exclude helpers.
 * Run: npx tsx apps/client-api/src/app/cron/sla-eligible-approvers.check.ts
 */
import { groupByPrimaryManager, type EligibleApprover } from './sla-eligible-approvers.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const sample: EligibleApprover[] = [
  {
    profileId: 'a1',
    email: 'a1@x.com',
    displayName: 'A One',
    primaryManagerId: 'm1',
  },
  {
    profileId: 'a2',
    email: 'a2@x.com',
    displayName: 'A Two',
    primaryManagerId: 'm1',
  },
  {
    profileId: 'a3',
    email: 'a3@x.com',
    displayName: 'A Three',
    primaryManagerId: 'm2',
  },
  {
    profileId: 'a4',
    email: 'a4@x.com',
    displayName: 'A Four',
    primaryManagerId: null,
  },
];

const grouped = groupByPrimaryManager(sample);
assert(grouped.size === 3, 'expected 3 manager buckets');
assert(grouped.get('m1')?.length === 2, 'm1 should have 2 approvers');
assert(grouped.get('m2')?.length === 1, 'm2 should have 1 approver');
assert(grouped.get(null)?.length === 1, 'orphan bucket should have 1');

const names = (grouped.get('m1') ?? []).map((a) => a.displayName).join(', ');
assert(names === 'A One, A Two', `comma names: ${names}`);

console.log('sla-eligible-approvers.check: ok');
