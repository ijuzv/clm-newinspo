export const REIMBURSEMENT_TYPES = [
  'TRAVEL',
  'ACCOMMODATION',
  'MEALS',
  'TRANSPORTATION',
  'TRAINING_CERTIFICATION',
  'OTHER',
] as const;

export type ReimbursementType = (typeof REIMBURSEMENT_TYPES)[number];

export const REIMBURSEMENT_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'REFER_BACK',
  'CANCELLED',
] as const;

export type ReimbursementStatus = (typeof REIMBURSEMENT_STATUSES)[number];

export const REIMBURSEMENT_CURRENCIES = [
  'INR',
  'USD',
  'AUD',
  'GBP',
  'EUR',
] as const;

export type ReimbursementCurrency = (typeof REIMBURSEMENT_CURRENCIES)[number];

export const PAYMENT_METHODS = [
  'BANK_TRANSFER',
  'PAYROLL',
  'CASH',
  'CARD',
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type WorkflowStepStatus =
  | 'PENDING'
  | 'CURRENT'
  | 'COMPLETED'
  | 'REJECTED'
  | 'SKIPPED';

export type WorkflowStep = {
  id: string;
  code: string;
  name: string;
  role: string;
  approverName: string;
  status: WorkflowStepStatus;
  completedAt: string | null;
  comment: string | null;
};

export type ExpenseItem = {
  id: string;
  date: string;
  category: string;
  description: string;
  amount: number;
};

export type ReimbursementDocument = {
  id: string;
  name: string;
  type: string;
  sizeBytes?: number;
  uploadedAt: string;
};

export type ReimbursementActivity = {
  id: string;
  at: string;
  message: string;
  actor: string;
};

export type Reimbursement = {
  id: string;
  requestNumber: string;
  type: ReimbursementType;
  requestorId: string;
  requestorName: string;
  department: string;
  expenseDate: string;
  description: string;
  amount: number;
  currency: ReimbursementCurrency;
  paymentMethod: PaymentMethod;
  businessPurpose: string;
  status: ReimbursementStatus;
  expenseItems: ExpenseItem[];
  documents: ReimbursementDocument[];
  workflowSteps: WorkflowStep[];
  currentStepIndex: number;
  rejectionReason: string | null;
  referBackReason: string | null;
  activity: ReimbursementActivity[];
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ExpenseItemForm = {
  id: string;
  date: string;
  category: string;
  description: string;
  amount: string;
};

export type ReimbursementFormValues = {
  type: ReimbursementType | '';
  requestorId: string;
  requestorName: string;
  department: string;
  expenseDate: string;
  description: string;
  currency: ReimbursementCurrency | '';
  paymentMethod: PaymentMethod | '';
  businessPurpose: string;
  expenseItems: ExpenseItemForm[];
  documents: ReimbursementDocument[];
};

export const MOCK_REQUESTORS = [
  { id: 'usr_john', name: 'John Smith', department: 'Sales' },
  { id: 'usr_priya', name: 'Priya Sharma', department: 'Engineering' },
  { id: 'usr_mike', name: 'Mike Chen', department: 'Finance' },
  { id: 'usr_aisha', name: 'Aisha Khan', department: 'HR' },
  { id: 'usr_david', name: 'David Lee', department: 'Operations' },
] as const;

export const MOCK_DEPARTMENTS = [
  'Sales',
  'Engineering',
  'Finance',
  'HR',
  'Operations',
  'Marketing',
] as const;
