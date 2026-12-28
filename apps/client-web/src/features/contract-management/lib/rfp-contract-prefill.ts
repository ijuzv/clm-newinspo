import type { FormField } from '../../form-builder/lib/form-types.js';
import type { RfpContractContext } from '../../form-builder/api/form-submissions-api.js';
import { currencyAmount } from '../../form-builder/lib/currency-codes.js';

function isVendorField(field: FormField): boolean {
  return field.type === 'vendor' || field.fieldKey === 'vendor' || field.id === 'def-vendor';
}

function isDepartmentField(field: FormField): boolean {
  return (
    field.type === 'department' ||
    field.fieldKey === 'department' ||
    field.id === 'def-department'
  );
}

export function isRfpBudgetField(field: FormField): boolean {
  return (
    field.type === 'currency' &&
    (field.fieldKey === 'budget_value' || field.id === 'def-budget-value')
  );
}

/** Fields fully locked to the RFP award (budget amount stays editable). */
export function isRfpPrefillField(field: FormField): boolean {
  return isVendorField(field) || isDepartmentField(field);
}

export function rfpBudgetExceeded(value: unknown, context: RfpContractContext): boolean {
  const amount = Number(currencyAmount(value));
  const budget = Number(context.budgetValue.amount);
  return Number.isFinite(amount) && Number.isFinite(budget) && amount > budget;
}

export function seedValuesFromRfpContext(
  fields: FormField[],
  context: RfpContractContext,
): Record<string, unknown> {
  const seeded: Record<string, unknown> = {};
  for (const f of fields) {
    if (isVendorField(f)) {
      seeded[f.id] = { id: context.vendor.id, code: context.vendor.code };
    }
    if (isDepartmentField(f)) {
      seeded[f.id] = { id: context.department.id, code: context.department.code };
    }
    if (isRfpBudgetField(f)) {
      seeded[f.id] = {
        amount: context.budgetValue.amount,
        currency: context.budgetValue.currency,
      };
    }
  }
  return seeded;
}
