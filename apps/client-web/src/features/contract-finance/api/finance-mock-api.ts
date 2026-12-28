import type {
  FinanceContractDetail,
  FinanceContractListItem,
} from '../lib/types.js';

const contracts: FinanceContractDetail[] = structuredClone(seedFinance());

function delay<T>(value: T, ms = 80): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

function toListItem(row: FinanceContractDetail): FinanceContractListItem {
  return {
    id: row.id,
    repositoryId: row.repositoryId,
    reference: row.reference,
    title: row.title,
    vendorName: row.vendorName,
    budgetAmount: row.budgetAmount,
    budgetCurrency: row.budgetCurrency,
    committedAmount: row.committedAmount,
    invoicedAmount: row.invoicedAmount,
    paidAmount: row.paidAmount,
  };
}

export function listFinanceContracts() {
  return delay(contracts.map(toListItem));
}

export function getFinanceContract(id: string) {
  const row = contracts.find((c) => c.id === id);
  if (!row) return Promise.reject(new Error('Finance record not found'));
  return delay({ ...row });
}

function seedFinance(): FinanceContractDetail[] {
  return [
    {
      id: 'fin_seed_1',
      repositoryId: 'repo_seed_1',
      reference: 'CTR-2026-0142',
      title: 'Enterprise MSA — Facilities & Maintenance',
      vendorName: 'Acme Facilities Ltd',
      department: 'Procurement',
      budgetAmount: 1_650_000,
      budgetCurrency: 'USD',
      committedAmount: 620_000,
      invoicedAmount: 412_000,
      paidAmount: 380_000,
      purchaseOrders: [
        {
          id: 'po_1',
          reference: 'PO-2026-1180',
          description: 'Q1 preventive maintenance — APAC sites',
          amount: 320_000,
          currency: 'USD',
          status: 'partially_invoiced',
          issuedAt: '2026-02-01',
          invoices: [
            {
              id: 'inv_1',
              reference: 'INV-ACME-4401',
              amount: 160_000,
              currency: 'USD',
              status: 'paid',
              issuedAt: '2026-02-28',
              paidAt: '2026-03-15',
            },
            {
              id: 'inv_2',
              reference: 'INV-ACME-4418',
              amount: 120_000,
              currency: 'USD',
              status: 'submitted',
              issuedAt: '2026-03-30',
              paidAt: null,
            },
          ],
        },
        {
          id: 'po_2',
          reference: 'PO-2026-1244',
          description: 'Spare parts pool initial stock',
          amount: 300_000,
          currency: 'USD',
          status: 'open',
          issuedAt: '2026-03-10',
          invoices: [
            {
              id: 'inv_3',
              reference: 'INV-ACME-4502',
              amount: 132_000,
              currency: 'USD',
              status: 'paid',
              issuedAt: '2026-04-05',
              paidAt: '2026-04-20',
            },
          ],
        },
      ],
    },
    {
      id: 'fin_seed_2',
      repositoryId: 'repo_seed_2',
      reference: 'CTR-2025-0891',
      title: 'Cloud Managed Services',
      vendorName: 'Nova Supply Co',
      department: 'IT Operations',
      budgetAmount: 820_000,
      budgetCurrency: 'USD',
      committedAmount: 810_000,
      invoicedAmount: 798_500,
      paidAmount: 798_500,
      purchaseOrders: [
        {
          id: 'po_3',
          reference: 'PO-2025-9022',
          description: 'Annual managed services — year 1',
          amount: 820_000,
          currency: 'USD',
          status: 'closed',
          issuedAt: '2025-04-01',
          invoices: [
            {
              id: 'inv_4',
              reference: 'INV-NOVA-2201',
              amount: 205_000,
              currency: 'USD',
              status: 'paid',
              issuedAt: '2025-06-30',
              paidAt: '2025-07-12',
            },
            {
              id: 'inv_5',
              reference: 'INV-NOVA-2288',
              amount: 205_000,
              currency: 'USD',
              status: 'paid',
              issuedAt: '2025-09-30',
              paidAt: '2025-10-08',
            },
            {
              id: 'inv_6',
              reference: 'INV-NOVA-2310',
              amount: 205_000,
              currency: 'USD',
              status: 'paid',
              issuedAt: '2025-12-31',
              paidAt: '2026-01-15',
            },
            {
              id: 'inv_7',
              reference: 'INV-NOVA-2401',
              amount: 183_500,
              currency: 'USD',
              status: 'paid',
              issuedAt: '2026-03-31',
              paidAt: '2026-04-10',
            },
          ],
        },
      ],
    },
    {
      id: 'fin_seed_3',
      repositoryId: 'repo_seed_3',
      reference: 'CTR-2024-0310',
      title: 'Office Relocation Services',
      vendorName: 'Orion Services Group',
      department: 'Workplace Services',
      budgetAmount: 240_000,
      budgetCurrency: 'USD',
      committedAmount: 239_100,
      invoicedAmount: 239_100,
      paidAmount: 239_100,
      purchaseOrders: [
        {
          id: 'po_4',
          reference: 'PO-2024-5510',
          description: 'HQ relocation — fixed price',
          amount: 239_100,
          currency: 'USD',
          status: 'closed',
          issuedAt: '2024-06-01',
          invoices: [
            {
              id: 'inv_8',
              reference: 'INV-ORION-901',
              amount: 239_100,
              currency: 'USD',
              status: 'paid',
              issuedAt: '2025-05-20',
              paidAt: '2025-06-01',
            },
          ],
        },
      ],
    },
    {
      id: 'fin_seed_4',
      repositoryId: 'repo_seed_4',
      reference: 'CTR-2023-1204',
      title: 'Legacy ERP Support',
      vendorName: 'BrightPath Logistics',
      department: 'Finance',
      budgetAmount: 390_000,
      budgetCurrency: 'USD',
      committedAmount: 390_000,
      invoicedAmount: 390_000,
      paidAmount: 390_000,
      purchaseOrders: [],
    },
  ];
}
