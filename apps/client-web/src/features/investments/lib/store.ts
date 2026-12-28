import { useSyncExternalStore } from 'react';
import { deriveStatus } from './format.js';
import type {
  Investment,
  InvestmentDocument,
  InvestmentFormValues,
} from './types.js';

type Listener = () => void;

let investments = seedInvestments();
let seq = 25;
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l();
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return investments;
}

export function useInvestments(): Investment[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useInvestment(id: string): Investment | undefined {
  const rows = useInvestments();
  return rows.find((r) => r.id === id);
}

function nextNumber() {
  const year = new Date().getFullYear();
  const n = String(seq++).padStart(3, '0');
  return `INV-${year}-${n}`;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function nowIso() {
  return new Date().toISOString();
}

function withDerived(row: Investment): Investment {
  return { ...row, status: deriveStatus(row) };
}

export function createInvestment(
  values: InvestmentFormValues,
): Investment {
  const createdAt = nowIso();
  const investmentDate = values.investmentDate;
  const maturityDate = values.maturityDate.trim() || null;
  const row: Investment = {
    id: `inv_${crypto.randomUUID()}`,
    investmentNumber: nextNumber(),
    name: values.name.trim(),
    type: values.type as Investment['type'],
    provider: values.provider.trim(),
    referenceNumber: values.referenceNumber.trim(),
    description: values.description.trim(),
    amount: Number(values.amount),
    currency: values.currency as Investment['currency'],
    interestRate:
      values.interestRate.trim() === ''
        ? null
        : Number(values.interestRate),
    expectedReturn:
      values.expectedReturn.trim() === ''
        ? null
        : Number(values.expectedReturn),
    investmentDate,
    maturityDate,
    status: 'ACTIVE',
    documents: values.documents,
    activity: [
      {
        id: `act_${crypto.randomUUID()}`,
        at: createdAt,
        message: 'Investment created',
      },
    ],
    createdAt,
    updatedAt: createdAt,
  };
  investments = [withDerived(row), ...investments];
  emit();
  return investments[0]!;
}

export function updateInvestment(
  id: string,
  values: InvestmentFormValues,
): Investment | undefined {
  const idx = investments.findIndex((r) => r.id === id);
  if (idx < 0) return undefined;
  const prev = investments[idx]!;
  const updatedAt = nowIso();
  const next: Investment = {
    ...prev,
    name: values.name.trim(),
    type: values.type as Investment['type'],
    provider: values.provider.trim(),
    referenceNumber: values.referenceNumber.trim(),
    description: values.description.trim(),
    amount: Number(values.amount),
    currency: values.currency as Investment['currency'],
    interestRate:
      values.interestRate.trim() === ''
        ? null
        : Number(values.interestRate),
    expectedReturn:
      values.expectedReturn.trim() === ''
        ? null
        : Number(values.expectedReturn),
    investmentDate: values.investmentDate,
    maturityDate: values.maturityDate.trim() || null,
    documents: values.documents,
    activity: [
      {
        id: `act_${crypto.randomUUID()}`,
        at: updatedAt,
        message: 'Investment details updated',
      },
      ...prev.activity,
    ],
    updatedAt,
  };
  // Preserve CANCELLED; otherwise re-derive from dates
  if (prev.status === 'CANCELLED') {
    next.status = 'CANCELLED';
  }
  const derived = withDerived(next);
  investments = investments.map((r, i) => (i === idx ? derived : r));
  emit();
  return derived;
}

export function deleteInvestment(id: string): boolean {
  const before = investments.length;
  investments = investments.filter((r) => r.id !== id);
  if (investments.length === before) return false;
  emit();
  return true;
}

export function recordViewed(id: string) {
  const idx = investments.findIndex((r) => r.id === id);
  if (idx < 0) return;
  const prev = investments[idx]!;
  const last = prev.activity[0];
  if (last?.message === 'Investment viewed') {
    const sameDay = last.at.slice(0, 10) === todayIso();
    if (sameDay) return;
  }
  const updated: Investment = {
    ...prev,
    activity: [
      {
        id: `act_${crypto.randomUUID()}`,
        at: nowIso(),
        message: 'Investment viewed',
      },
      ...prev.activity,
    ],
  };
  investments = investments.map((r, i) => (i === idx ? updated : r));
  emit();
}

function docs(
  items: { name: string; type: string; sizeBytes: number; uploadedAt: string }[],
): InvestmentDocument[] {
  return items.map((d) => ({ ...d, id: `doc_${crypto.randomUUID()}` }));
}

function act(
  items: { at: string; message: string }[],
): Investment['activity'] {
  return items.map((a) => ({ ...a, id: `act_${crypto.randomUUID()}` }));
}

function seedInvestments(): Investment[] {
  const rows: Investment[] = [
    {
      id: 'inv_001',
      investmentNumber: 'INV-2026-001',
      name: 'SBI Corporate Fixed Deposit',
      type: 'FIXED_DEPOSIT',
      provider: 'SBI',
      referenceNumber: 'FD-2026-001',
      description: 'Corporate fixed deposit investment.',
      amount: 500_000,
      currency: 'INR',
      interestRate: 7.25,
      expectedReturn: 36_250,
      investmentDate: '2026-09-01',
      maturityDate: '2027-09-01',
      status: 'ACTIVE',
      documents: docs([
        {
          name: 'Investment Certificate.pdf',
          type: 'application/pdf',
          sizeBytes: 245_760,
          uploadedAt: '2026-09-01',
        },
        {
          name: 'Investment Agreement.pdf',
          type: 'application/pdf',
          sizeBytes: 512_000,
          uploadedAt: '2026-09-01',
        },
      ]),
      activity: act([
        { at: '2026-09-18T10:00:00.000Z', message: 'Investment viewed' },
        {
          at: '2026-09-10T09:00:00.000Z',
          message: 'Investment details updated',
        },
        { at: '2026-09-01T08:00:00.000Z', message: 'Investment created' },
      ]),
      createdAt: '2026-09-01T08:00:00.000Z',
      updatedAt: '2026-09-10T09:00:00.000Z',
    },
    {
      id: 'inv_002',
      investmentNumber: 'INV-2026-002',
      name: 'Government Bond 2026',
      type: 'BONDS',
      provider: 'Government of India',
      referenceNumber: 'GB-2026-088',
      description: 'Long-term sovereign bond holding.',
      amount: 300_000,
      currency: 'INR',
      interestRate: 6.8,
      expectedReturn: 102_000,
      investmentDate: '2026-09-15',
      maturityDate: '2031-09-15',
      status: 'ACTIVE',
      documents: docs([
        {
          name: 'Bond Allotment.pdf',
          type: 'application/pdf',
          sizeBytes: 180_000,
          uploadedAt: '2026-09-15',
        },
      ]),
      activity: act([
        { at: '2026-09-15T08:00:00.000Z', message: 'Investment created' },
      ]),
      createdAt: '2026-09-15T08:00:00.000Z',
      updatedAt: '2026-09-15T08:00:00.000Z',
    },
    {
      id: 'inv_003',
      investmentNumber: 'INV-2026-003',
      name: 'ABC Growth Fund',
      type: 'MUTUAL_FUNDS',
      provider: 'ABC Asset Management',
      referenceNumber: 'MF-ABC-441',
      description: 'Equity-oriented growth mutual fund SIP lump sum.',
      amount: 250_000,
      currency: 'INR',
      interestRate: 12.5,
      expectedReturn: 31_250,
      investmentDate: '2025-01-10',
      maturityDate: null,
      status: 'ACTIVE',
      documents: docs([
        {
          name: 'Fund Statement.pdf',
          type: 'application/pdf',
          sizeBytes: 320_000,
          uploadedAt: '2025-01-10',
        },
      ]),
      activity: act([
        { at: '2025-01-10T08:00:00.000Z', message: 'Investment created' },
      ]),
      createdAt: '2025-01-10T08:00:00.000Z',
      updatedAt: '2025-01-10T08:00:00.000Z',
    },
    {
      id: 'inv_004',
      investmentNumber: 'INV-2026-004',
      name: 'HDFC Fixed Deposit',
      type: 'FIXED_DEPOSIT',
      provider: 'HDFC Bank',
      referenceNumber: 'FD-HDFC-992',
      description: 'Short-term fixed deposit that has matured.',
      amount: 200_000,
      currency: 'INR',
      interestRate: 6.75,
      expectedReturn: 13_500,
      investmentDate: '2025-08-10',
      maturityDate: '2026-08-10',
      status: 'MATURED',
      documents: docs([
        {
          name: 'Maturity Advice.pdf',
          type: 'application/pdf',
          sizeBytes: 96_000,
          uploadedAt: '2026-08-10',
        },
      ]),
      activity: act([
        { at: '2026-08-10T08:00:00.000Z', message: 'Investment matured' },
        { at: '2025-08-10T08:00:00.000Z', message: 'Investment created' },
      ]),
      createdAt: '2025-08-10T08:00:00.000Z',
      updatedAt: '2026-08-10T08:00:00.000Z',
    },
    {
      id: 'inv_005',
      investmentNumber: 'INV-2026-005',
      name: 'ICICI Bluechip Equity',
      type: 'SHARES_EQUITY',
      provider: 'ICICI Bank',
      referenceNumber: 'EQ-ICICI-210',
      description: 'Direct equity portfolio — no fixed maturity.',
      amount: 450_000,
      currency: 'INR',
      interestRate: null,
      expectedReturn: null,
      investmentDate: '2024-11-20',
      maturityDate: null,
      status: 'ACTIVE',
      documents: [],
      activity: act([
        { at: '2024-11-20T08:00:00.000Z', message: 'Investment created' },
      ]),
      createdAt: '2024-11-20T08:00:00.000Z',
      updatedAt: '2024-11-20T08:00:00.000Z',
    },
    {
      id: 'inv_006',
      investmentNumber: 'INV-2026-006',
      name: 'Axis Term Investment Plan',
      type: 'TERM_INVESTMENT',
      provider: 'Axis Bank',
      referenceNumber: 'TI-AXIS-77',
      description: 'Three-year term investment with quarterly payout.',
      amount: 750_000,
      currency: 'INR',
      interestRate: 7.1,
      expectedReturn: 159_750,
      investmentDate: '2026-03-01',
      maturityDate: '2029-03-01',
      status: 'ACTIVE',
      documents: docs([
        {
          name: 'Term Schedule.xlsx',
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          sizeBytes: 64_000,
          uploadedAt: '2026-03-01',
        },
      ]),
      activity: act([
        { at: '2026-03-01T08:00:00.000Z', message: 'Investment created' },
      ]),
      createdAt: '2026-03-01T08:00:00.000Z',
      updatedAt: '2026-03-01T08:00:00.000Z',
    },
    {
      id: 'inv_007',
      investmentNumber: 'INV-2026-007',
      name: 'Global Tech ETF Basket',
      type: 'OTHER',
      provider: 'Global Investments',
      referenceNumber: 'GI-ETF-15',
      description: 'Diversified ETF basket held via Global Investments.',
      amount: 120_000,
      currency: 'USD',
      interestRate: 9.0,
      expectedReturn: 10_800,
      investmentDate: '2025-06-01',
      maturityDate: null,
      status: 'ACTIVE',
      documents: docs([
        {
          name: 'Holdings Report.pdf',
          type: 'application/pdf',
          sizeBytes: 410_000,
          uploadedAt: '2025-06-01',
        },
      ]),
      activity: act([
        { at: '2025-06-01T08:00:00.000Z', message: 'Investment created' },
      ]),
      createdAt: '2025-06-01T08:00:00.000Z',
      updatedAt: '2025-06-01T08:00:00.000Z',
    },
    {
      id: 'inv_008',
      investmentNumber: 'INV-2026-008',
      name: 'RBI Floating Rate Bond',
      type: 'BONDS',
      provider: 'Government of India',
      referenceNumber: 'FRB-2024-12',
      description: 'Cancelled after treasury reallocation.',
      amount: 100_000,
      currency: 'INR',
      interestRate: 7.15,
      expectedReturn: 7_150,
      investmentDate: '2024-12-01',
      maturityDate: '2031-12-01',
      status: 'CANCELLED',
      documents: [],
      activity: act([
        { at: '2025-02-01T08:00:00.000Z', message: 'Investment cancelled' },
        { at: '2024-12-01T08:00:00.000Z', message: 'Investment created' },
      ]),
      createdAt: '2024-12-01T08:00:00.000Z',
      updatedAt: '2025-02-01T08:00:00.000Z',
    },
    {
      id: 'inv_009',
      investmentNumber: 'INV-2026-009',
      name: 'SBI Mutual Fund Debt',
      type: 'MUTUAL_FUNDS',
      provider: 'SBI',
      referenceNumber: 'MF-SBI-088',
      description: 'Debt fund with upcoming maturity window.',
      amount: 180_000,
      currency: 'INR',
      interestRate: 6.2,
      expectedReturn: 11_160,
      investmentDate: '2025-10-01',
      maturityDate: '2026-10-15',
      status: 'ACTIVE',
      documents: docs([
        {
          name: 'Scheme Information.pdf',
          type: 'application/pdf',
          sizeBytes: 220_000,
          uploadedAt: '2025-10-01',
        },
      ]),
      activity: act([
        { at: '2025-10-01T08:00:00.000Z', message: 'Investment created' },
      ]),
      createdAt: '2025-10-01T08:00:00.000Z',
      updatedAt: '2025-10-01T08:00:00.000Z',
    },
    {
      id: 'inv_010',
      investmentNumber: 'INV-2026-010',
      name: 'GBP Sterling Term Deposit',
      type: 'TERM_INVESTMENT',
      provider: 'Global Investments',
      referenceNumber: 'TD-GBP-03',
      description: 'GBP-denominated term deposit.',
      amount: 85_000,
      currency: 'GBP',
      interestRate: 4.5,
      expectedReturn: 3_825,
      investmentDate: '2026-01-15',
      maturityDate: '2027-01-15',
      status: 'ACTIVE',
      documents: docs([
        {
          name: 'Term Deposit Confirmation.pdf',
          type: 'application/pdf',
          sizeBytes: 150_000,
          uploadedAt: '2026-01-15',
        },
      ]),
      activity: act([
        { at: '2026-01-15T08:00:00.000Z', message: 'Investment created' },
      ]),
      createdAt: '2026-01-15T08:00:00.000Z',
      updatedAt: '2026-01-15T08:00:00.000Z',
    },
    {
      id: 'inv_011',
      investmentNumber: 'INV-2026-011',
      name: 'Axis Bank Equity Shares',
      type: 'SHARES_EQUITY',
      provider: 'Axis Bank',
      referenceNumber: 'EQ-AXIS-55',
      description: 'Listed equity shares — open-ended holding.',
      amount: 95_000,
      currency: 'INR',
      interestRate: null,
      expectedReturn: null,
      investmentDate: '2026-04-22',
      maturityDate: null,
      status: 'ACTIVE',
      documents: [],
      activity: act([
        { at: '2026-04-22T08:00:00.000Z', message: 'Investment created' },
      ]),
      createdAt: '2026-04-22T08:00:00.000Z',
      updatedAt: '2026-04-22T08:00:00.000Z',
    },
    {
      id: 'inv_012',
      investmentNumber: 'INV-2026-012',
      name: 'EUR Corporate Bond Note',
      type: 'BONDS',
      provider: 'ABC Asset Management',
      referenceNumber: 'BN-EUR-19',
      description: 'Euro corporate bond that matured in early 2026.',
      amount: 60_000,
      currency: 'EUR',
      interestRate: 3.9,
      expectedReturn: 2_340,
      investmentDate: '2024-02-01',
      maturityDate: '2026-02-01',
      status: 'MATURED',
      documents: docs([
        {
          name: 'Redemption Notice.pdf',
          type: 'application/pdf',
          sizeBytes: 88_000,
          uploadedAt: '2026-02-01',
        },
      ]),
      activity: act([
        { at: '2026-02-01T08:00:00.000Z', message: 'Investment matured' },
        { at: '2024-02-01T08:00:00.000Z', message: 'Investment created' },
      ]),
      createdAt: '2024-02-01T08:00:00.000Z',
      updatedAt: '2026-02-01T08:00:00.000Z',
    },
  ];

  return rows.map(withDerived);
}
