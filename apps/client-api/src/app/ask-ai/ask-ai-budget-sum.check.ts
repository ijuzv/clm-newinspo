/**
 * Run: npx tsx apps/client-api/src/app/ask-ai/ask-ai-budget-sum.check.ts
 */
import assert from 'node:assert/strict';
import {
  formatAskAiBudgetMoney,
  formatAskAiBudgetSumProse,
  readAskAiBudgetSum,
} from './ask-ai-budget-sum.js';

assert.equal(readAskAiBudgetSum([]), null);
assert.equal(readAskAiBudgetSum([{ totalRowCount: 3 }]), null);
assert.equal(readAskAiBudgetSum([{ totalBudgetSum: 1200.5 }]), 1200.5);
assert.equal(readAskAiBudgetSum([{ totalBudgetSum: '99' }]), 99);
assert.equal(readAskAiBudgetSum([{ totalBudgetSum: 0n }]), 0);
// Prisma $queryRaw numeric → Decimal-like; Number(obj) is NaN
assert.equal(
  readAskAiBudgetSum([
    {
      totalBudgetSum: {
        toNumber: () => 942296,
        toString: () => '942296.00',
      },
    },
  ]),
  942296,
);
assert.equal(
  readAskAiBudgetSum([{ totalBudgetSum: { toString: () => '7890.00' } }]),
  7890,
);
assert.equal(readAskAiBudgetSum([{ totalBudgetSumJs: 942296.5 }]), 942296.5);
assert.equal(
  readAskAiBudgetSum([{ totalBudgetSumJs: 1, totalBudgetSum: 999 }]),
  1,
  'float8 alias wins',
);
assert.equal(readAskAiBudgetSum([{ totalBudgetSum: {} }]), null);

assert.equal(formatAskAiBudgetMoney(1200.5, 'USD'), '1,200.5 USD');
assert.equal(formatAskAiBudgetMoney(null), '0');
assert.match(
  formatAskAiBudgetSumProse(5000, { currency: 'USD', matchedCount: 3, noun: 'contracts' }),
  /Total budget across 3 contracts: 5,000 USD\./,
);
assert.equal(formatAskAiBudgetSumProse(0), 'Total budget: 0.');

console.log('ask-ai-budget-sum.check.ts: ok');
