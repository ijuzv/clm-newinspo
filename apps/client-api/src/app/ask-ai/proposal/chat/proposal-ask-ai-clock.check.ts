/**
 * Smoke: proposal Ask AI date clock.
 * Run: npx tsx apps/client-api/src/app/ask-ai/proposal/chat/proposal-ask-ai-clock.check.ts
 */
import assert from 'node:assert/strict';
import {
  addDaysIso,
  addMonthsIso,
  proposalAskAiClockPromptBlock,
  resolveProposalAskAiClock,
} from './proposal-ask-ai-clock.js';
import { buildProposalSystemPrompt } from './proposal.prompt.js';

assert.equal(addDaysIso('2026-10-13', -30), '2026-09-13');
assert.equal(addDaysIso('2026-03-01', -1), '2026-02-28');
assert.equal(addMonthsIso('2026-10-13', -6), '2026-04-13');
assert.equal(addMonthsIso('2026-03-31', -1), '2026-02-28');

const fixed = new Date('2026-10-13T12:00:00.000Z');
const clock = resolveProposalAskAiClock(fixed);
assert.equal(clock.today, '2026-10-13');
assert.equal(clock.thisMonthFrom, '2026-10-01');
assert.equal(clock.thisMonthTo, '2026-10-31');
assert.equal(clock.lastMonthFrom, '2026-09-01');
assert.equal(clock.lastMonthTo, '2026-09-30');
assert.equal(clock.thisYearFrom, '2026-01-01');
assert.equal(clock.thisYearTo, '2026-10-13');
assert.equal(clock.lastYearFrom, '2025-01-01');
assert.equal(clock.lastYearTo, '2025-12-31');
assert.equal(clock.last7DaysFrom, '2026-10-06');
assert.equal(clock.last15DaysFrom, '2026-09-28');
assert.equal(clock.last30DaysFrom, '2026-09-13');
assert.equal(clock.last90DaysFrom, '2026-07-15');
assert.equal(clock.last3MonthsFrom, '2026-07-13');
assert.equal(clock.last6MonthsFrom, '2026-04-13');
assert.equal(clock.tomorrow, '2026-10-14');
assert.equal(clock.nextMonthFrom, '2026-11-01');
assert.equal(clock.nextMonthTo, '2026-11-30');
assert.equal(clock.nextYearFrom, '2027-01-01');
assert.equal(clock.nextYearTo, '2027-12-31');
assert.equal(clock.thisYearRestTo, '2026-12-31');
assert.equal(clock.next7DaysTo, '2026-10-20');
assert.equal(clock.next30DaysTo, '2026-11-12');
assert.equal(clock.next3MonthsTo, '2027-01-13');
assert.equal(clock.next6MonthsTo, '2027-04-13');

const jan = resolveProposalAskAiClock(new Date('2026-01-05T12:00:00.000Z'));
assert.equal(jan.lastMonthFrom, '2025-12-01');
assert.equal(jan.lastMonthTo, '2025-12-31');
assert.equal(jan.nextMonthFrom, '2026-02-01');
assert.equal(jan.nextMonthTo, '2026-02-28');

const dec = resolveProposalAskAiClock(new Date('2026-12-15T12:00:00.000Z'));
assert.equal(dec.nextMonthFrom, '2027-01-01');
assert.equal(dec.nextMonthTo, '2027-01-31');

const block = proposalAskAiClockPromptBlock(clock);
assert.match(block, /Today: 2026-10-13/);
assert.match(block, /Last calendar month: 2026-09-01 … 2026-09-30/);
assert.match(block, /Next calendar month: 2026-11-01 … 2026-11-30/);
assert.match(block, /Last calendar year: 2025-01-01 … 2025-12-31/);
assert.match(block, /clarificationEndDateFrom\/To = next calendar month/);
assert.match(block, /never invent a year/i);
assert.match(block, /awardedDate\*/);
assert.match(block, /invitation sent .* → invitationAtFrom\/To/);

const prompt = buildProposalSystemPrompt('Selected context: none.', undefined, clock);
assert.match(prompt, /Today: 2026-10-13/);
assert.match(prompt, /Date clock/);

console.log('proposal-ask-ai-clock.check.ts: ok');
