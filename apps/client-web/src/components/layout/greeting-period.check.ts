import { greetingPeriod } from './greeting-period.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

assert(greetingPeriod(new Date(2026, 0, 1, 8)) === 'morning', '8h → morning');
assert(greetingPeriod(new Date(2026, 0, 1, 14)) === 'afternoon', '14h → afternoon');
assert(greetingPeriod(new Date(2026, 0, 1, 20)) === 'evening', '20h → evening');
assert(greetingPeriod(new Date(2026, 0, 1, 0)) === 'morning', '0h → morning');
assert(greetingPeriod(new Date(2026, 0, 1, 12)) === 'afternoon', '12h → afternoon');
assert(greetingPeriod(new Date(2026, 0, 1, 17)) === 'evening', '17h → evening');

console.log('greeting-period.check: ok');
