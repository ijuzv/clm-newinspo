import assert from 'node:assert/strict';
import {
  BanknotesIcon,
  CpuChipIcon,
  DocumentTextIcon,
  RocketLaunchIcon,
} from '@heroicons/react/24/outline';
import { GUIDE_ICON_INTERNALS, guideIcon } from './guide-icon.js';

assert.equal(guideIcon('Getting started with CLM'), RocketLaunchIcon);
assert.equal(guideIcon('Contract templates'), DocumentTextIcon);
assert.equal(guideIcon('Paying an INVOICE'), BanknotesIcon);
assert.equal(guideIcon('Using the AI assistant'), CpuChipIcon);
assert.notEqual(guideIcon('Maintaining records'), CpuChipIcon);

const fallback = guideIcon('Zebra xylophone');
assert.equal(guideIcon('Zebra xylophone'), fallback);
assert.ok(GUIDE_ICON_INTERNALS.FALLBACK_ICONS.includes(fallback));
assert.ok(GUIDE_ICON_INTERNALS.FALLBACK_ICONS.includes(guideIcon('')));
assert.ok(GUIDE_ICON_INTERNALS.FALLBACK_ICONS.includes(guideIcon(null)));

console.log('guide-icon checks passed');
