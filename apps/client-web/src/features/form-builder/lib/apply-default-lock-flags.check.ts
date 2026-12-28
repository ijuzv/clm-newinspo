/**
 * Run: pnpm exec tsx apps/client-web/src/features/form-builder/lib/apply-default-lock-flags.check.ts
 */
import assert from 'node:assert/strict';
import { applyDefaultLockFlags } from './apply-default-lock-flags.js';
import type { FormField } from './form-types.js';

const loaded: FormField[] = [
  {
    id: 'uuid-header',
    type: 'formheader',
    label: 'Acme',
    fieldKey: 'def-form-header',
    subtitle: 'Tagline',
    metaText: 'Metaline',
  },
  {
    id: 'uuid-name',
    type: 'text',
    label: 'Requestor Name',
    fieldKey: 'requestor_name',
    // locked missing — as after DB load
  },
  {
    id: 'uuid-sec',
    type: 'section',
    label: 'Requestor Information',
    fieldKey: 'def-sec-requestor-info',
  },
  {
    id: 'uuid-custom',
    type: 'text',
    label: 'Custom notes',
    fieldKey: 'custom_notes',
  },
];

const patched = applyDefaultLockFlags(loaded, 'contract');

assert.equal(
  patched.find((f) => f.fieldKey === 'def-form-header')?.locked,
  undefined,
  'formheader stays unlocked',
);
assert.equal(
  patched.find((f) => f.fieldKey === 'requestor_name')?.locked,
  true,
  'seed fieldKey restores locked',
);
assert.equal(
  patched.find((f) => f.fieldKey === 'requestor_name')?.readOnlyLocked,
  true,
  'seed fieldKey restores readOnlyLocked',
);
assert.equal(
  patched.find((f) => f.fieldKey === 'def-sec-requestor-info')?.locked,
  true,
  'section seed id-as-fieldKey restores locked',
);
assert.equal(
  patched.find((f) => f.fieldKey === 'custom_notes')?.locked,
  undefined,
  'palette fields stay unlocked',
);

console.log('apply-default-lock-flags.check.ts: ok');
