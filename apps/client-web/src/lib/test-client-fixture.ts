export type TestClientRow = {
  id: string;
  reference: string;
  title: string;
  counterparty: string;
  value: string;
  status: string;
  createdAt: string;
  updatedAt: string;
};

export const TEST_CLIENT_FIXTURE: TestClientRow[] = [
  {
    id: 'tclt_seed001',
    reference: 'CTR-2026-001',
    title: 'Master Services Agreement',
    counterparty: 'Acme Corp',
    value: '250000',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'tclt_seed002',
    reference: 'CTR-2026-002',
    title: 'Mutual NDA — Vendor onboarding',
    counterparty: 'Globex Ltd',
    value: '0',
    status: 'review',
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  },
  {
    id: 'tclt_seed003',
    reference: 'CTR-2026-003',
    title: 'SaaS Platform Subscription',
    counterparty: 'Internal IT',
    value: '48000',
    status: 'draft',
    createdAt: '2026-01-03T00:00:00.000Z',
    updatedAt: '2026-01-03T00:00:00.000Z',
  },
  {
    id: 'tclt_seed004',
    reference: 'CTR-2025-014',
    title: 'Data Processing Amendment',
    counterparty: 'Acme Corp',
    value: '12000',
    status: 'active',
    createdAt: '2026-01-04T00:00:00.000Z',
    updatedAt: '2026-01-04T00:00:00.000Z',
  },
  {
    id: 'tclt_seed005',
    reference: 'CTR-2024-009',
    title: 'Legacy Support Renewal',
    counterparty: 'OldVendor Inc',
    value: '8500',
    status: 'expired',
    createdAt: '2026-01-05T00:00:00.000Z',
    updatedAt: '2026-01-05T00:00:00.000Z',
  },
];
