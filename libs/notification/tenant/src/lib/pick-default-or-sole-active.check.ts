import { pickDefaultOrSoleActive } from './pick-default-or-sole-active.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const sole = pickDefaultOrSoleActive([{ id: 'a', isDefault: false }]);
assert(sole?.id === 'a', 'sole active without default should be picked');

const multiNone = pickDefaultOrSoleActive([
  { id: 'a', isDefault: false },
  { id: 'b', isDefault: false },
]);
assert(multiNone === null, 'multiple actives without default should be null');

const multiPreferred = pickDefaultOrSoleActive([
  { id: 'a', isDefault: false },
  { id: 'b', isDefault: true },
]);
assert(
  multiPreferred?.id === 'b',
  'explicit default should win among multiple actives',
);

assert(
  pickDefaultOrSoleActive([]) === null,
  'empty actives should be null',
);

console.log('pick-default-or-sole-active self-check ok');
