import type { FieldType, FormField } from './form-types.js';

/** Fallback until a groups drop-down API exists. */
export const GROUP_OPTIONS = [
  'Everyone',
  'Managers',
  'Finance Team',
  'HR Team',
  'Operations',
  'Executives',
];

export const LOOKUP_FIELD_TYPES = new Set<FieldType>([
  'user',
  'users',
  'department',
  'vendor',
  'group',
  'manager',
  'role',
  'roles',
  'lookup',
  'dynamicselect',
  'approver',
  'reviewer',
]);

export function isLookupFieldType(type: FieldType): boolean {
  return LOOKUP_FIELD_TYPES.has(type);
}

export function lookupIsMulti(field: Pick<FormField, 'type' | 'lookupSelection'>): boolean {
  if (field.lookupSelection === 'multi') return true;
  if (field.lookupSelection === 'single') return false;
  return field.type === 'users' || field.type === 'roles';
}

export function loadsUsersFromApi(type: FieldType): boolean {
  return (
    type === 'user' ||
    type === 'users' ||
    type === 'manager' ||
    type === 'approver' ||
    type === 'reviewer'
  );
}

export function loadsDepartmentsFromApi(type: FieldType): boolean {
  return type === 'department';
}

export function loadsRolesFromApi(type: FieldType): boolean {
  return type === 'role' || type === 'roles';
}

export function loadsVendorsFromApi(type: FieldType): boolean {
  return type === 'vendor';
}

/** Entity lookups store `{ id, code }` on submit; legacy may be a bare code string. */
export type LookupValue = { id: string; code: string };

export function isLookupValue(value: unknown): value is LookupValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    'code' in value
  );
}

/** Code for API meta / Select value; never `String(object)`. */
export function lookupCodeFromValue(value: unknown): string | undefined {
  if (value == null || value === '') return undefined;
  if (isLookupValue(value)) {
    const code = String(value.code ?? '').trim();
    return code || undefined;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const s = String(value).trim();
    return s || undefined;
  }
  return undefined;
}

/** Codes for MultiSelect / rule compare; accepts a single value or an array. */
export function lookupCodesFromValue(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => lookupCodesFromValue(item));
  }
  const code = lookupCodeFromValue(value);
  return code ? [code] : [];
}

export function toLookupSubmitValue(
  code: string,
  options: Array<{ id: string; value: string }>,
  entityLookup: boolean,
): LookupValue | string {
  if (!entityLookup) return code;
  const opt = options.find((o) => o.value === code);
  return opt?.id
    ? ({ id: opt.id, code: opt.value } satisfies LookupValue)
    : code;
}

/** Static presets for types with no drop-down API yet (e.g. group). */
export function presetOptionsForLookup(type: FieldType): string[] | null {
  if (type === 'group') return GROUP_OPTIONS;
  return null;
}

/** ponytail: fails in DEV if multi lookup value shape regresses */
if ((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV) {
  const opts = [{ id: 'v-1', value: 'ACME' }];
  console.assert(
    lookupCodesFromValue({ id: 'v-1', code: 'ACME' })[0] === 'ACME',
    'lookupCodesFromValue must read {id,code}',
  );
  console.assert(
    lookupCodesFromValue([{ id: 'v-1', code: 'ACME' }, 'NOVA']).join(',') ===
    'ACME,NOVA',
    'lookupCodesFromValue must flatten mixed arrays',
  );
  console.assert(
    JSON.stringify(toLookupSubmitValue('ACME', opts, true)) ===
    JSON.stringify({ id: 'v-1', code: 'ACME' }),
    'toLookupSubmitValue must store {id,code} for entity lookups',
  );
}
