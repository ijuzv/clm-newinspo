import {
  isContractFormType,
  isEvaluationFormType,
  isProposalsFormType,
  isRfpFormType,
} from './form-catalog.js';
import { createDefaultContractFields } from './default-contract-fields.js';
import { createDefaultEvaluationFields } from './default-evaluation-fields.js';
import { createDefaultProposalFields } from './default-proposal-fields.js';
import { createDefaultRfpFields } from './default-rfp-fields.js';
import type { FormField } from './form-types.js';

/** Match API mapFieldRow key: fieldKey, else seed/client id. */
function seedKey(field: FormField): string {
  return field.fieldKey?.trim() || field.id;
}

function defaultSeedsForFormType(formType: string): FormField[] {
  if (isContractFormType(formType)) return createDefaultContractFields();
  if (isRfpFormType(formType)) return createDefaultRfpFields();
  if (isProposalsFormType(formType)) return createDefaultProposalFields();
  if (isEvaluationFormType(formType)) return createDefaultEvaluationFields();
  return [];
}

/**
 * Restore builder-only lock flags lost on DB round-trip (no `locked` column).
 * Match by fieldKey — seed ids become UUIDs after first save.
 */
export function applyDefaultLockFlags(
  fields: FormField[],
  formType: string,
): FormField[] {
  const seeds = defaultSeedsForFormType(formType);
  if (!seeds.length) return fields;

  const byKey = new Map<
    string,
    { locked?: true; readOnlyLocked?: true }
  >();
  for (const seed of seeds) {
    if (!seed.locked && !seed.readOnlyLocked) continue;
    byKey.set(seedKey(seed), {
      ...(seed.locked ? { locked: true as const } : {}),
      ...(seed.readOnlyLocked ? { readOnlyLocked: true as const } : {}),
    });
  }

  return fields.map((field) => {
    const key = field.fieldKey?.trim();
    if (!key) return field;
    const flags = byKey.get(key);
    if (!flags) return field;
    return {
      ...field,
      ...flags,
      ...(flags.readOnlyLocked ? { readOnly: true } : {}),
    };
  });
}
