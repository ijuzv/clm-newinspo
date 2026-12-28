import type { ContractValueDto } from './dto/request/save-form-submission.request.dto.js';

/** Amount is editable on RFP contracts; currency always follows the awarded proposal. */
export function rfpContractValue(
  submitted: ContractValueDto | undefined,
  budget: { amount: string; currency: string },
): { amount: string; currency: string } {
  const raw = submitted?.amount;
  const amount = raw === undefined || raw === null ? NaN : Number(String(raw).trim());
  return {
    amount: Number.isFinite(amount) && amount > 0 ? String(raw).trim() : budget.amount,
    currency: budget.currency,
  };
}
