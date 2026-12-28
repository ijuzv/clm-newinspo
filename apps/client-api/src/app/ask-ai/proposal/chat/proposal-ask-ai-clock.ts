/**
 * Request-time calendar for proposal Ask AI date filters.
 * Built each turn so the model copies From/To — never invents "today".
 */

export type ProposalAskAiClock = {
  today: string;
  tomorrow: string;
  thisMonthFrom: string;
  thisMonthTo: string;
  lastMonthFrom: string;
  lastMonthTo: string;
  nextMonthFrom: string;
  nextMonthTo: string;
  thisYearFrom: string;
  /** Today … Dec 31 (rest of / remaining this year). */
  thisYearRestTo: string;
  thisYearTo: string;
  lastYearFrom: string;
  lastYearTo: string;
  nextYearFrom: string;
  nextYearTo: string;
  last7DaysFrom: string;
  last15DaysFrom: string;
  last30DaysFrom: string;
  last90DaysFrom: string;
  last3MonthsFrom: string;
  last6MonthsFrom: string;
  next7DaysTo: string;
  next15DaysTo: string;
  next30DaysTo: string;
  next90DaysTo: string;
  next3MonthsTo: string;
  next6MonthsTo: string;
};

function ymd(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function lastDayOfMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Civil YYYY-MM-DD add days (UTC date arithmetic). */
export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = Date.UTC(y!, m! - 1, d!) + days * 86_400_000;
  const dt = new Date(t);
  return ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Subtract calendar months; clamp day to last day of target month. */
export function addMonthsIso(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const idx = y! * 12 + (m! - 1) + months;
  const ny = Math.floor(idx / 12);
  const nm = (idx % 12) + 1;
  const nd = Math.min(d!, lastDayOfMonth(ny, nm));
  return ymd(ny, nm, nd);
}

export function resolveProposalAskAiClock(
  now = new Date(),
): ProposalAskAiClock {
  const today = now.toISOString().slice(0, 10);
  const [y, m] = today.split('-').map(Number);
  const lastMonthY = m === 1 ? y! - 1 : y!;
  const lastMonthM = m === 1 ? 12 : m! - 1;
  const nextMonthY = m === 12 ? y! + 1 : y!;
  const nextMonthM = m === 12 ? 1 : m! + 1;
  const yearEnd = ymd(y!, 12, 31);
  return {
    today,
    tomorrow: addDaysIso(today, 1),
    thisMonthFrom: ymd(y!, m!, 1),
    thisMonthTo: ymd(y!, m!, lastDayOfMonth(y!, m!)),
    lastMonthFrom: ymd(lastMonthY, lastMonthM, 1),
    lastMonthTo: ymd(
      lastMonthY,
      lastMonthM,
      lastDayOfMonth(lastMonthY, lastMonthM),
    ),
    nextMonthFrom: ymd(nextMonthY, nextMonthM, 1),
    nextMonthTo: ymd(
      nextMonthY,
      nextMonthM,
      lastDayOfMonth(nextMonthY, nextMonthM),
    ),
    thisYearFrom: ymd(y!, 1, 1),
    thisYearTo: today,
    thisYearRestTo: yearEnd,
    lastYearFrom: ymd(y! - 1, 1, 1),
    lastYearTo: ymd(y! - 1, 12, 31),
    nextYearFrom: ymd(y! + 1, 1, 1),
    nextYearTo: ymd(y! + 1, 12, 31),
    last7DaysFrom: addDaysIso(today, -7),
    last15DaysFrom: addDaysIso(today, -15),
    last30DaysFrom: addDaysIso(today, -30),
    last90DaysFrom: addDaysIso(today, -90),
    last3MonthsFrom: addMonthsIso(today, -3),
    last6MonthsFrom: addMonthsIso(today, -6),
    next7DaysTo: addDaysIso(today, 7),
    next15DaysTo: addDaysIso(today, 15),
    next30DaysTo: addDaysIso(today, 30),
    next90DaysTo: addDaysIso(today, 90),
    next3MonthsTo: addMonthsIso(today, 3),
    next6MonthsTo: addMonthsIso(today, 6),
  };
}

/** Prompt block — clock values + one mapping path for all *From/*To filters. */
export function proposalAskAiClockPromptBlock(
  clock: ProposalAskAiClock = resolveProposalAskAiClock(),
): string {
  return `Date clock (UTC calendar; recomputed each request — copy these values; never invent a year or ask the user for today's date):
- Today: ${clock.today}
- Tomorrow: ${clock.tomorrow}
- This month: ${clock.thisMonthFrom} … ${clock.thisMonthTo}
- Last calendar month: ${clock.lastMonthFrom} … ${clock.lastMonthTo}
- Next calendar month: ${clock.nextMonthFrom} … ${clock.nextMonthTo}
- This year (so far / past): ${clock.thisYearFrom} … ${clock.thisYearTo}
- Rest of this year (today onward): ${clock.today} … ${clock.thisYearRestTo}
- Last calendar year: ${clock.lastYearFrom} … ${clock.lastYearTo}
- Next calendar year: ${clock.nextYearFrom} … ${clock.nextYearTo}
- Last 7 / 15 / 30 / 90 days: ${clock.last7DaysFrom} / ${clock.last15DaysFrom} / ${clock.last30DaysFrom} / ${clock.last90DaysFrom} … ${clock.today}
- Last 3 / 6 months (rolling): ${clock.last3MonthsFrom} / ${clock.last6MonthsFrom} … ${clock.today}
- Next 7 / 15 / 30 / 90 days: ${clock.today} … ${clock.next7DaysTo} / ${clock.next15DaysTo} / ${clock.next30DaysTo} / ${clock.next90DaysTo}
- Next 3 / 6 months (rolling): ${clock.today} … ${clock.next3MonthsTo} / ${clock.next6MonthsTo}

Date filters (all *From/*To are YYYY-MM-DD; pick the column from the ask):
- Columns: awardedDate*, evaluationStartDate*, evaluationSubmittedDate*, evaluationCompletedAt*, levelCompletedDate*, proposalSubmissionDate*, clarificationEndDate*, respondedAt*, invitationAt*, viewedAt*, declinedAt*, withdrawDate*, declinedDate*
- User names exact dates → use those on the matching *From/*To (omit unused bound)
- PAST: "today" → From=To=Today; "yesterday" → Today−1; "this month" / "this year" (history) → this month / this year (so far)
- PAST: "last month" → last calendar month; "last year" → last calendar year
- PAST: "last/past N days|months" → From=Today−N … To=Today (use precomputed when listed)
- FUTURE: "tomorrow" → From=To=Tomorrow
- FUTURE: "next month" → next calendar month From…To (NOT rolling 30 days)
- FUTURE: "next year" → next calendar year From…To
- FUTURE: "next/coming N days|months" → From=Today … To=Today+N (use precomputed when listed)
- FUTURE: "rest of this year" / "later this year" → Today … rest-of-year To
- Clarification ends next month → clarificationEndDateFrom/To = next calendar month
- Awarded recently → isAwarded=true + awardedDateFrom = last 30 days, awardedDateTo = Today
- Awarded in last month → isAwarded=true + awardedDateFrom/To = last calendar month
- Invited / invitation sent on a date or in a period → invitationAtFrom/To (exact day → From=To=that day)
- Never invent ISO dates outside this clock or the user's explicit dates`;
}
