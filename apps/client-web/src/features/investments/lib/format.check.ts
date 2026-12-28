/**
 * ponytail: tiny assert check for investment status / remaining-period helpers.
 * Run: npx tsx apps/client-web/src/features/investments/lib/format.check.ts
 */
import {
  deriveStatus,
  remainingPeriodLabel,
  startOfToday,
} from './format.js';
import type { Investment } from './types.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const base: Investment = {
  id: 'x',
  investmentNumber: 'INV-2026-999',
  name: 'Check',
  type: 'FIXED_DEPOSIT',
  provider: 'SBI',
  referenceNumber: '',
  description: '',
  amount: 1,
  currency: 'INR',
  interestRate: 1,
  expectedReturn: 1,
  investmentDate: '2025-01-01',
  maturityDate: '2025-06-01',
  status: 'ACTIVE',
  documents: [],
  activity: [],
  createdAt: '',
  updatedAt: '',
};

assert(deriveStatus(base) === 'MATURED', 'past maturity → MATURED');
assert(
  deriveStatus({ ...base, status: 'CANCELLED' }) === 'CANCELLED',
  'cancelled sticky',
);
assert(
  deriveStatus({
    ...base,
    maturityDate: null,
    status: 'ACTIVE',
  }) === 'ACTIVE',
  'no maturity stays ACTIVE',
);

const t = (key: string, opts?: Record<string, unknown>) =>
  key === 'investments:period.matured'
    ? 'Matured'
    : `days:${opts?.days ?? ''}`;

assert(
  remainingPeriodLabel(null, t) === '—',
  'no maturity → em dash',
);
assert(
  remainingPeriodLabel('2020-01-01', t) === 'Matured',
  'past → Matured label',
);

const future = new Date(startOfToday());
future.setDate(future.getDate() + 10);
const futureIso = future.toISOString().slice(0, 10);
assert(
  remainingPeriodLabel(futureIso, t).startsWith('days:'),
  'future → days remaining',
);

console.log('investments format.check: ok');
