import { formatAppDate, formatAppDateTime } from './format-app-date.js';

/** ponytail: smoke-check for platform date/time formatting */
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const sample = new Date('2026-06-08T14:30:45.123Z');
assert(formatAppDate(sample).length > 0, 'formatAppDate empty');
assert(formatAppDateTime(sample).includes(' '), 'formatAppDateTime missing space');
assert(formatAppDate(null) === '—', 'null date should be em dash');
assert(formatAppDateTime('') === '—', 'empty datetime should be em dash');

console.log('format-app-date.check.ts: ok');
