import { withLevelStart } from './dashboard-approvals.js';
import {
  buildMonthly,
  buildPortfolioHealth,
  buildRepositorySnapshot,
} from './dashboard-repository.js';
import { parseRangeDays, syntheticEndDate } from './dashboard.service.js';

describe('dashboard helpers', () => {
  it('parses allowed range days and defaults to 30', () => {
    expect(parseRangeDays('7')).toBe(7);
    expect(parseRangeDays('30')).toBe(30);
    expect(parseRangeDays('90')).toBe(90);
    expect(parseRangeDays('365')).toBe(365);
    expect(parseRangeDays(undefined)).toBe(30);
    expect(parseRangeDays('12')).toBe(30);
  });

  it('adds 365 days for synthetic end date', () => {
    const created = new Date('2025-01-15T00:00:00.000Z');
    expect(syntheticEndDate(created).toISOString()).toBe(
      '2026-01-15T00:00:00.000Z',
    );
  });

  it('aggregates repository snapshot by status and vendor value', () => {
    const now = new Date('2026-08-14T00:00:00.000Z');
    const snap = buildRepositorySnapshot(
      [
        {
          id: '1',
          contractName: 'MSA A',
          status: 'active',
          createdAt: new Date('2026-08-01T00:00:00.000Z'),
          contractEndDate: new Date('2026-09-01T00:00:00.000Z'),
          budgetValue: 1000,
          submissionRefId: 's1',
          organisations: { organisationName: 'Acme' },
          departments: { name: 'Legal' },
        },
        {
          id: '2',
          contractName: 'MSA B',
          status: 'expired',
          createdAt: new Date('2026-07-01T00:00:00.000Z'),
          contractEndDate: new Date('2026-07-15T00:00:00.000Z'),
          budgetValue: 500,
          submissionRefId: 's2',
          organisations: { organisationName: 'Acme' },
          departments: null,
        },
      ],
      now,
      new Date('2026-07-15T00:00:00.000Z'),
      new Date('2026-09-12T00:00:00.000Z'),
    );
    expect(snap.total).toBe(2);
    expect(snap.active).toBe(1);
    expect(snap.expired).toBe(1);
    expect(snap.endingSoon).toBe(1);
    expect(snap.totalValue).toBe(1500);
    expect(snap.avgValue).toBe(750);
    expect(snap.vendorCount).toBe(1);
    expect(snap.departmentCount).toBe(2);
    expect(snap.byVendorCount[0]).toEqual({ label: 'Acme', count: 2 });
    expect(snap.byVendorValue[0]).toEqual({ label: 'Acme', value: 1500 });
  });

  it('counts upcoming once from parent flags and linked parents', () => {
    const now = new Date('2026-08-14T00:00:00.000Z');
    const snap = buildRepositorySnapshot(
      [
        {
          id: 'new',
          contractName: 'Future MSA',
          status: 'upcoming',
          createdAt: new Date('2026-08-01T00:00:00.000Z'),
          contractEndDate: new Date('2027-01-01T00:00:00.000Z'),
          budgetValue: 100,
          submissionRefId: 's3',
          organisations: { organisationName: 'Acme' },
          departments: null,
        },
        {
          id: 'renew',
          contractName: 'Live MSA',
          status: 'active',
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          contractEndDate: new Date('2026-12-01T00:00:00.000Z'),
          budgetValue: 200,
          submissionRefId: 's4',
          organisations: { organisationName: 'Acme' },
          departments: null,
        },
      ],
      now,
      new Date('2026-07-15T00:00:00.000Z'),
      new Date('2026-09-12T00:00:00.000Z'),
      ['renew', 'new'],
    );
    expect(snap.upcoming).toBe(2);
    expect(snap.active).toBe(1);
  });

  it('times each approval level from the previous level action', () => {
    const submitted = new Date('2026-08-01T00:00:00.000Z');
    const level1Done = new Date('2026-08-03T00:00:00.000Z');
    const level = (order: number) => ({
      levelOrder: order,
      roles: { name: `Role ${order}` },
    });
    const [first, second] = withLevelStart([
      {
        submissionId: 'sub',
        levelOrder: 1,
        createdAt: submitted,
        actionAt: level1Done,
        approvalStatus: 'approved',
        workflowLevels: level(1),
      },
      {
        submissionId: 'sub',
        levelOrder: 2,
        createdAt: submitted,
        actionAt: null,
        approvalStatus: 'pending',
        workflowLevels: level(2),
      },
    ]);
    expect(first.createdAt).toBe(submitted);
    expect(second.createdAt).toBe(level1Done);
  });

  it('builds portfolio health from six statuses without ending soon', () => {
    const health = buildPortfolioHealth([
      { label: 'active', count: 5 },
      { label: 'expired', count: 2 },
      { label: 'cancelled', count: 9 },
    ]);
    expect(health.map((row) => row.label)).toEqual([
      'active',
      'upcoming',
      'renewal',
      'suspended',
      'amended',
      'expired',
    ]);
    expect(health.find((row) => row.label === 'active')?.count).toBe(5);
    expect(health.find((row) => row.label === 'upcoming')?.count).toBe(0);
  });

  it('buckets monthly by start date and zero-fills months', () => {
    const monthly = buildMonthly(
      [{ date: new Date('2026-08-05T00:00:00.000Z'), value: 100 }],
      new Date('2026-07-20T00:00:00.000Z'),
      new Date('2026-09-02T00:00:00.000Z'),
    );
    expect(monthly).toEqual([
      { month: '2026-07', count: 0, value: 0 },
      { month: '2026-08', count: 1, value: 100 },
      { month: '2026-09', count: 0, value: 0 },
    ]);
  });
});
