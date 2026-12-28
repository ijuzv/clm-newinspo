/**
 * Run: npx tsx apps/client-api/src/app/form-submissions/msa-pdf/build-msa-pdf.check.ts
 */
import { buildMsaPdfBytes } from './build-msa-pdf.js';

async function main(): Promise<void> {
  const bytes = await buildMsaPdfBytes({
    contractCode: 'ACME-00042',
    agreementDate: '2026-01-01',
    serviceProvider: {
      legalName: 'CLM Platform Tenant',
      incorporationLaw: 'India',
      address: 'Tenant HQ',
      attention: 'Ada Admin',
      email: 'ada@tenant.test',
    },
    customer: {
      legalName: 'Vendor LLC',
      incorporationLaw: 'India',
      address: '12 Industrial Park, Pune, Maharashtra, India',
      attention: 'Vendor Contact',
      email: 'ops@vendor.test',
      description: 'enterprise software company',
    },
    onsiteLocation: 'Pune',
    fieldLines: [
      { label: 'Service description', value: 'Managed cloud support' },
    ],
    engagement: {
      purpose: 'Managed cloud support engagement',
      fees: '$10,000 USD',
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      department: 'Commercial',
      supplierContact: 'Ada Admin · ada@tenant.test',
    },
    signers: [
      {
        partyLabel: 'Level 1 — Legal Reviewer',
        name: 'Lee Legal',
        title: 'Legal Reviewer · Commercial',
        email: 'lee@tenant.test',
      },
      {
        partyLabel: 'Level 2 (Final) — CFO',
        name: '',
        title: 'CFO',
      },
    ],
  });
  if (bytes.byteLength < 4000) {
    throw new Error(`expected multi-page MSA PDF, got ${bytes.byteLength} bytes`);
  }
  const head = Buffer.from(bytes.slice(0, 5)).toString('utf8');
  if (head !== '%PDF-') {
    throw new Error(`expected PDF header, got ${head}`);
  }
  console.log('build-msa-pdf.check: ok', bytes.byteLength, 'bytes');
}

void main();
