/**
 * Run: npx tsx apps/client-api/src/app/ask-ai/vendor/chat/package-vendor.check.ts
 */
import assert from 'node:assert/strict';
import {
  formatVendorCompletenessProse,
  formatVendorDetailProse,
  formatVendorListProse,
  formatVendorStatisticsProse,
} from './package-vendor.js';

assert.match(
  formatVendorListProse(2, [
    { organisationName: 'Acme', organisationCode: 'V-1', industry: 'Logistics', countryName: 'India' },
  ]),
  /Total 2 vendors\.\n1\. Acme \(V-1\)\nShowing 1 of 2\./,
);
assert.match(
  formatVendorListProse(1, [
    {
      organisationName: 'Acme',
      organisationCode: 'ACME',
      contactPersonName: 'Jane Doe',
      email: 'jane@acme.test',
    },
  ]),
  /1\. Acme \(ACME\) - Contact Person: Jane Doe \(jane@acme\.test\)$/,
);

assert.match(
  formatVendorDetailProse({
    organisationName: 'Acme',
    organisationCode: 'V-1',
    email: 'a@acme.test',
    status: 'active',
  }),
  /^Acme \(V-1\)\n\nVendor details\n• Email: a@acme\.test$/,
);

assert.equal(formatVendorStatisticsProse({ total: 0, status: 'inactive' }), 'There are no inactive vendors.');
assert.match(
  formatVendorStatisticsProse({
    total: 4,
    buckets: [{ industry: 'Logistics', count: 3 }],
  }),
  /There are 4 vendors\.\nLogistics: 3/,
);

assert.match(
  formatVendorCompletenessProse({
    total: 10,
    website: { missing: 2 },
    linkedin: { missing: 4 },
    logo: { missing: 1 },
    geo: { missing: 0 },
    industry: { missing: 3 },
    organisationType: { missing: 0 },
  }),
  /10 active vendors\.\n• Website: 2 missing of 10/,
);

console.log('package-vendor.check.ts: ok');
