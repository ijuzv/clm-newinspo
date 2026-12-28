export type FinanceInvoiceStatus = 'draft' | 'submitted' | 'paid' | 'overdue';

export type FinanceInvoice = {
  id: string;
  reference: string;
  amount: number;
  currency: string;
  status: FinanceInvoiceStatus;
  issuedAt: string;
  paidAt: string | null;
};

export type FinancePurchaseOrder = {
  id: string;
  reference: string;
  description: string;
  amount: number;
  currency: string;
  status: 'open' | 'partially_invoiced' | 'closed';
  issuedAt: string;
  invoices: FinanceInvoice[];
};

export type FinanceContractListItem = {
  id: string;
  repositoryId: string;
  reference: string;
  title: string;
  vendorName: string;
  budgetAmount: number;
  budgetCurrency: string;
  committedAmount: number;
  invoicedAmount: number;
  paidAmount: number;
};

export type FinanceContractDetail = FinanceContractListItem & {
  department: string;
  purchaseOrders: FinancePurchaseOrder[];
};
