/**
 * ponytail: assert department-label merge matches buildRepositorySnapshot
 * (null dept + missing name → Unassigned; same label sums counts).
 */
import assert from 'node:assert/strict';
import { buildRepositorySnapshot } from './dashboard-repository.js';

const now = new Date('2026-08-14T00:00:00.000Z');
const rangeStart = new Date('2026-07-15T00:00:00.000Z');
const rangeEnd = new Date('2026-09-12T00:00:00.000Z');

const snap = buildRepositorySnapshot(
  [
    {
      id: '1',
      contractName: 'A',
      status: 'active',
      createdAt: new Date('2026-08-01T00:00:00.000Z'),
      contractEndDate: new Date('2026-09-01T00:00:00.000Z'),
      budgetValue: 100,
      submissionRefId: 's1',
      organisations: { organisationName: 'Acme' },
      departments: null,
    },
    {
      id: '2',
      contractName: 'B',
      status: 'active',
      createdAt: new Date('2026-08-02T00:00:00.000Z'),
      contractEndDate: null,
      budgetValue: 50,
      submissionRefId: 's2',
      organisations: { organisationName: 'Acme' },
      departments: { name: '  ' },
    },
  ],
  now,
  rangeStart,
  rangeEnd,
);

assert.equal(snap.departmentCount, 1);
assert.deepEqual(snap.byDepartment[0], { label: 'Unassigned', count: 2 });
assert.equal(snap.endingSoon, 1);
assert.equal(snap.totalValue, 150);

console.log('dashboard-repository.check.ts: ok');
