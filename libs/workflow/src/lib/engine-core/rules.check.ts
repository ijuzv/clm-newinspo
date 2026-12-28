/**
 * Run: pnpm exec tsx libs/workflow/src/lib/engine-core/rules.check.ts
 */
import { evaluateRule } from './rules.js';

console.assert(
  evaluateRule(
    {
      id: 'd1',
      attribute: 'form.effective_date',
      operator: 'before',
      value: '2026-06-01',
    },
    { 'form.effective_date': '2026-01-15' },
  ) === true,
  'before should pass for earlier date',
);

console.assert(
  evaluateRule(
    {
      id: 'd2',
      attribute: 'form.effective_date',
      operator: 'after',
      value: '2026-01-01',
    },
    { 'form.effective_date': '2026-06-01' },
  ) === true,
  'after should pass for later date',
);

console.assert(
  evaluateRule(
    {
      id: 't1',
      attribute: 'form.name',
      operator: 'starts_with',
      value: 'Acme',
    },
    { 'form.name': 'Acme Corp' },
  ) === true,
  'starts_with should work for strings',
);

console.log('rules.check: ok');
