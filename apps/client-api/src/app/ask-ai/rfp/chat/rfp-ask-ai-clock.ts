/**
 * Request-time calendar for RFP Ask AI date filters.
 * Own copy of the proposal clock shape so proposal changes do not move RFP dates.
 */

export type RfpAskAiClock = {
  today: string;
  tomorrow: string;
  yesterday: string;
  thisMonthFrom: string;
  thisMonthTo: string;
  lastMonthFrom: string;
  lastMonthTo: string;
  nextMonthFrom: string;
  nextMonthTo: string;
  thisYearFrom: string;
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

export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = Date.UTC(y!, m! - 1, d!) + days * 86_400_000;
  const dt = new Date(t);
  return ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function addMonthsIso(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const idx = y! * 12 + (m! - 1) + months;
  const ny = Math.floor(idx / 12);
  const nm = (idx % 12) + 1;
  const nd = Math.min(d!, lastDayOfMonth(ny, nm));
  return ymd(ny, nm, nd);
}

export function resolveRfpAskAiClock(now = new Date()): RfpAskAiClock {
  const today = now.toISOString().slice(0, 10);
  const [y, m] = today.split('-').map(Number);
  const lastMonthY = m === 1 ? y! - 1 : y!;
  const lastMonthM = m === 1 ? 12 : m! - 1;
  const nextMonthY = m === 12 ? y! + 1 : y!;
  const nextMonthM = m === 12 ? 1 : m! + 1;
  return {
    today,
    tomorrow: addDaysIso(today, 1),
    yesterday: addDaysIso(today, -1),
    thisMonthFrom: ymd(y!, m!, 1),
    thisMonthTo: ymd(y!, m!, lastDayOfMonth(y!, m!)),
    lastMonthFrom: ymd(lastMonthY, lastMonthM, 1),
    lastMonthTo: ymd(lastMonthY, lastMonthM, lastDayOfMonth(lastMonthY, lastMonthM)),
    nextMonthFrom: ymd(nextMonthY, nextMonthM, 1),
    nextMonthTo: ymd(nextMonthY, nextMonthM, lastDayOfMonth(nextMonthY, nextMonthM)),
    thisYearFrom: ymd(y!, 1, 1),
    thisYearTo: today,
    thisYearRestTo: ymd(y!, 12, 31),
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

export function rfpAskAiClockPromptBlock(
  clock: RfpAskAiClock = resolveRfpAskAiClock(),
): string {
  return `Date clock (UTC calendar; recomputed each request — copy these values; never invent a year or ask the user for today's date):
- Today: ${clock.today}
- Tomorrow: ${clock.tomorrow}
- Yesterday: ${clock.yesterday}
- This month: ${clock.thisMonthFrom} … ${clock.thisMonthTo}
- Last calendar month: ${clock.lastMonthFrom} … ${clock.lastMonthTo}
- Next calendar month: ${clock.nextMonthFrom} … ${clock.nextMonthTo}
- This year (so far): ${clock.thisYearFrom} … ${clock.thisYearTo}
- Rest of this year: ${clock.today} … ${clock.thisYearRestTo}
- Last calendar year: ${clock.lastYearFrom} … ${clock.lastYearTo}
- Next calendar year: ${clock.nextYearFrom} … ${clock.nextYearTo}
- Last 7 / 15 / 30 / 90 days: ${clock.last7DaysFrom} / ${clock.last15DaysFrom} / ${clock.last30DaysFrom} / ${clock.last90DaysFrom} … ${clock.today}
- Last 3 / 6 months: ${clock.last3MonthsFrom} / ${clock.last6MonthsFrom} … ${clock.today}
- Next 7 / 15 / 30 / 90 days: ${clock.today} … ${clock.next7DaysTo} / ${clock.next15DaysTo} / ${clock.next30DaysTo} / ${clock.next90DaysTo}
- Next 3 / 6 months: ${clock.today} … ${clock.next3MonthsTo} / ${clock.next6MonthsTo}

Date filters (YYYY-MM-DD *From/*To; copy the clock; omit the unused bound):
- submissionStartDate* = RFP submission window start
- submissionDeadline* = RFP submission window end
- createdAt* = when the RFP record was created (recent RFPs)
- updatedAt* = when the RFP record was updated
- actionAt* = when this approval level acted
- Do not filter evaluationStartDate.
- Page order is not a date sort. "Recent" / "updated recently" means the matching *From/*To window, then say results are not date-sorted.
- Never invent ISO dates outside this clock or the user's explicit dates.`;
}
