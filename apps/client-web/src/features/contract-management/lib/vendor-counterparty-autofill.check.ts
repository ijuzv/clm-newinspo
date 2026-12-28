/**
 * ponytail: vendor → counterparty contact autofill.
 * Run: npx tsx apps/client-web/src/features/contract-management/lib/vendor-counterparty-autofill.check.ts
 */
import {
  applyVendorToCounterpartyFields,
  isDigitalCounterpartySignature,
  isPrimaryCounterpartyField,
  vendorIdFromFormValue,
} from './vendor-counterparty-autofill.js';
import type { FormField } from '../../form-builder/lib/form-types.js';

const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};

const fields = [
  {
    id: 'def-vendor',
    type: 'vendor',
    label: 'Vendor',
    fieldKey: 'vendor',
  },
  {
    id: 'def-cp-sign-required',
    type: 'radio',
    label: 'CP',
    fieldKey: 'counterparty_signature_required',
  },
  {
    id: 'def-cp-sign-method',
    type: 'radio',
    label: 'Method',
    fieldKey: 'signature_method',
  },
  {
    id: 'def-cp-primary-name',
    type: 'text',
    label: 'Primary Name',
    fieldKey: 'primary_name',
  },
  {
    id: 'def-cp-primary-email',
    type: 'email',
    label: 'Primary Email',
    fieldKey: 'primary_email',
  },
  {
    id: 'def-cp-secondary-name',
    type: 'text',
    label: 'Secondary Name',
    fieldKey: 'secondary_name',
  },
  {
    id: 'def-cp-secondary-email',
    type: 'email',
    label: 'Secondary Email',
    fieldKey: 'secondary_email',
  },
] as FormField[];

assert(
  vendorIdFromFormValue({ id: 'v-1', code: 'ACME' }) === 'v-1',
  'vendorIdFromFormValue must read lookup id',
);
assert(
  vendorIdFromFormValue('ACME') === undefined,
  'vendorIdFromFormValue must ignore bare code',
);

assert(
  isDigitalCounterpartySignature(fields, {
    'def-cp-sign-required': 'yes',
    'def-cp-sign-method': 'digital',
  }),
  'digital + yes must match',
);
assert(
  !isDigitalCounterpartySignature(fields, {
    'def-cp-sign-required': 'yes',
    'def-cp-sign-method': 'manual',
  }),
  'manual must not match',
);

assert(isPrimaryCounterpartyField(fields[3]!), 'primary_name is primary');
assert(!isPrimaryCounterpartyField(fields[5]!), 'secondary_name is not primary');

const filled = applyVendorToCounterpartyFields(
  fields,
  {},
  {
    contactPersonName: 'Ada',
    primaryContactName: null,
    email: 'ada@example.com',
    primaryEmail: null,
    secondaryContactName: 'Bob',
    secondaryEmail: 'bob@example.com',
  },
);
assert(filled['def-cp-primary-name'] === 'Ada', 'primary name');
assert(filled['def-cp-primary-email'] === 'ada@example.com', 'primary email');
assert(filled['def-cp-secondary-name'] === 'Bob', 'secondary name');
assert(filled['def-cp-secondary-email'] === 'bob@example.com', 'secondary email');

console.log('vendor-counterparty-autofill.check.ts: ok');
