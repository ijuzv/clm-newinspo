import assert from 'node:assert/strict';
import { fieldTypeLabel, ruleOperatorLabel } from './form-i18n.js';

/** Minimal t stub: returns key path after namespace for assertions. */
function t(key: string, opts?: { defaultValue?: string }): string {
  if (opts?.defaultValue) return opts.defaultValue;
  return key;
}

assert.equal(fieldTypeLabel(t as never, 'text'), 'Text');
assert.equal(fieldTypeLabel(t as never, 'textarea'), 'Long text');
assert.equal(ruleOperatorLabel(t as never, 'equals'), 'equals');
assert.equal(ruleOperatorLabel(t as never, 'notEmpty'), 'is not empty');

console.log('form-i18n.check: ok');
