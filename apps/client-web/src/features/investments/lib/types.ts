export const INVESTMENT_TYPES = [
  'FIXED_DEPOSIT',
  'BONDS',
  'MUTUAL_FUNDS',
  'SHARES_EQUITY',
  'TERM_INVESTMENT',
  'OTHER',
] as const;

export type InvestmentType = (typeof INVESTMENT_TYPES)[number];

export const INVESTMENT_STATUSES = [
  'ACTIVE',
  'MATURED',
  'CANCELLED',
] as const;

export type InvestmentStatus = (typeof INVESTMENT_STATUSES)[number];

export const INVESTMENT_CURRENCIES = [
  'INR',
  'USD',
  'AUD',
  'GBP',
  'EUR',
] as const;

export type InvestmentCurrency = (typeof INVESTMENT_CURRENCIES)[number];

export type InvestmentDocument = {
  id: string;
  name: string;
  type: string;
  sizeBytes?: number;
  uploadedAt: string;
};

export type InvestmentActivity = {
  id: string;
  at: string;
  message: string;
};

export type Investment = {
  id: string;
  investmentNumber: string;
  name: string;
  type: InvestmentType;
  provider: string;
  referenceNumber: string;
  description: string;
  amount: number;
  currency: InvestmentCurrency;
  interestRate: number | null;
  expectedReturn: number | null;
  investmentDate: string;
  maturityDate: string | null;
  /** Stored status; CANCELLED is sticky; ACTIVE/MATURED may be date-derived. */
  status: InvestmentStatus;
  documents: InvestmentDocument[];
  activity: InvestmentActivity[];
  createdAt: string;
  updatedAt: string;
};

export type InvestmentFormValues = {
  name: string;
  type: InvestmentType | '';
  provider: string;
  referenceNumber: string;
  description: string;
  amount: string;
  currency: InvestmentCurrency | '';
  interestRate: string;
  expectedReturn: string;
  investmentDate: string;
  maturityDate: string;
  documents: InvestmentDocument[];
};
