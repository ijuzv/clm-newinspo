import { Prisma } from '@clm/client-database';
import {
  RFP_SAVE_INTENT,
  RFP_STATUS,
  type RfpSaveIntent,
} from './rfp-status.js';

/**
 * V80 forms.rfp_category DB labels → Prisma enum members (see schema.prisma).
 * @see libs/client-database/flyway/sql/V80__rfp_schema_scripts.sql
 */
const RFP_CATEGORY_FROM_DB = {
  'it & software': 'it___software',
  'it & hardware': 'it___hardware',
  'cloud & infrastructure': 'cloud___infrastructure',
  'professional services': 'professional_services',
  'consulting services': 'consulting_services',
  'marketing & advertising': 'marketing___advertising',
  'staffing & recruitment': 'staffing___recruitment',
  'facilities & maintenance': 'facilities___maintenance',
  construction: 'construction',
  'equipment & machinery': 'equipment___machinery',
  'logistics & transportation': 'logistics___transportation',
  'security services': 'security_services',
  'legal services': 'legal_services',
  'finance & accounting': 'finance___accounting',
  'training & education': 'training___education',
  other: 'other',
} as const;

/** Shorthand aliases → V80 DB label */
const RFP_CATEGORY_ALIASES: Record<string, keyof typeof RFP_CATEGORY_FROM_DB> =
  {
    it_software: 'it & software',
    it_hardware: 'it & hardware',
    cloud_infrastructure: 'cloud & infrastructure',
    professional_services: 'professional services',
    consulting_services: 'consulting services',
    marketing_advertising: 'marketing & advertising',
    staffing_recruitment: 'staffing & recruitment',
    facilities_maintenance: 'facilities & maintenance',
    equipment_machinery: 'equipment & machinery',
    logistics_transportation: 'logistics & transportation',
    security_services: 'security services',
    legal_services: 'legal services',
    finance_accounting: 'finance & accounting',
    training_education: 'training & education',
  };

/**
 * V80 forms.rfp_budget_type DB labels → Prisma enum members.
 * @see libs/client-database/flyway/sql/V80__rfp_schema_scripts.sql
 */
const RFP_BUDGET_FROM_DB = {
  fixed: 'fixed',
  range: 'range',
  'not disclosed': 'not_disclosed',
  'to be determined': 'to_be_determined',
} as const;

const RFP_BUDGET_ALIASES: Record<string, keyof typeof RFP_BUDGET_FROM_DB> = {
  not_disclosed: 'not disclosed',
  to_be_determined: 'to be determined',
};

/**
 * V80 forms.rfp_type DB labels → Prisma enum members.
 * @see libs/client-database/flyway/sql/V80__rfp_schema_scripts.sql
 */
const RFP_TYPE_FROM_DB = {
  product: 'product',
  service: 'service',
  software: 'software',
  consulting: 'consulting',
  'professional service': 'professional_service',
  construction: 'construction',
  other: 'other',
} as const;

const RFP_TYPE_ALIASES: Record<string, keyof typeof RFP_TYPE_FROM_DB> = {
  professional_service: 'professional service',
};

/** V80 forms.rfp_priority — DB labels match Prisma members 1:1 */
const RFP_PRIORITIES = new Set(['low', 'medium', 'high', 'critical']);

export type RfpSaveStatus =
  | typeof RFP_STATUS.DRAFT
  | typeof RFP_STATUS.SUBMITTED
  | typeof RFP_STATUS.PENDING_APPROVAL
  | typeof RFP_STATUS.PUBLISHED
  | typeof RFP_STATUS.REFER_BACK;
export type RfpCategory =
  (typeof RFP_CATEGORY_FROM_DB)[keyof typeof RFP_CATEGORY_FROM_DB];
export type RfpBudgetType =
  (typeof RFP_BUDGET_FROM_DB)[keyof typeof RFP_BUDGET_FROM_DB];
export type RfpType = (typeof RFP_TYPE_FROM_DB)[keyof typeof RFP_TYPE_FROM_DB];
export type RfpPriority = 'low' | 'medium' | 'high' | 'critical';

export type EvaluationCriteriaInput = {
  criteriaName: string | null;
  description: string | null;
  weight: number | null;
  maximumScore: number | null;
};

export function toRfpStatus(intent: RfpSaveIntent): RfpSaveStatus {
  return intent === RFP_SAVE_INTENT.DRAFT
    ? RFP_STATUS.DRAFT
    : RFP_STATUS.PENDING_APPROVAL;
}

function asString(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const row = value as Record<string, unknown>;
    return (
      asString(row.value) ??
      asString(row.id) ??
      asString(row.code) ??
      asString(row.name)
    );
  }
  return null;
}

function mapDbEnum<T extends string>(
  value: unknown,
  dbToPrisma: Record<string, T>,
  aliases?: Record<string, string>,
): T | null {
  const key = asString(value);
  if (!key) return null;

  const prismaValues = new Set(Object.values(dbToPrisma));
  if (prismaValues.has(key as T)) return key as T;

  const aliasKey = aliases?.[key] ?? aliases?.[key.toLowerCase()];
  const dbLabel = aliasKey ?? key;
  const fromDb =
    dbToPrisma[dbLabel] ??
    dbToPrisma[dbLabel.toLowerCase() as keyof typeof dbToPrisma];
  return fromDb ?? null;
}

export function toCategory(value: unknown): RfpCategory | null {
  return mapDbEnum(value, RFP_CATEGORY_FROM_DB, RFP_CATEGORY_ALIASES);
}

export function toBudgetType(value: unknown): RfpBudgetType | null {
  return mapDbEnum(value, RFP_BUDGET_FROM_DB, RFP_BUDGET_ALIASES);
}

export function toRfpType(value: unknown): RfpType | null {
  return mapDbEnum(value, RFP_TYPE_FROM_DB, RFP_TYPE_ALIASES);
}

export function clip(value: unknown, max: number): string | null {
  const trimmed = asString(value);
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

export function toPriority(value: unknown): RfpPriority | null {
  const key = asString(value)?.toLowerCase();
  return key && RFP_PRIORITIES.has(key) ? (key as RfpPriority) : null;
}

/** V80 payload enum keys validated on submit / refer-back resubmit. */
const RFP_PAYLOAD_ENUM_FIELDS = [
  { key: 'rfp_type', label: 'RFP type', map: toRfpType },
  { key: 'rfp_priority', label: 'priority', map: toPriority },
  { key: 'budget_type', label: 'budget type', map: toBudgetType },
] as const;

/** First human-readable error for invalid enum payload values, or null if ok. */
export function firstInvalidRfpPayloadEnum(
  payload: Record<string, unknown>,
  strict: boolean,
): string | null {
  if (!strict) return null;
  for (const { key, label, map } of RFP_PAYLOAD_ENUM_FIELDS) {
    const raw = payload[key];
    if (raw == null || raw === '') continue;
    if (map(raw) == null) return `Invalid ${label}`;
  }
  return null;
}

export function isToggleOn(value: unknown): boolean {
  return (
    value === true ||
    value === 'true' ||
    value === '1' ||
    value === 'yes' ||
    value === 'on'
  );
}

export function toYesNoBoolean(value: unknown): boolean | null {
  if (value === 'yes' || value === true) return true;
  if (value === 'no' || value === false) return false;
  return null;
}

export function toDateOnly(value: unknown): Date | null {
  if (value == null || value === '') return null;
  const s = String(value).slice(0, 10);
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function toDecimal(value: unknown): Prisma.Decimal | null {
  if (value == null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? new Prisma.Decimal(n) : null;
}

export function toInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value);
  }
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  return null;
}

export function currencyCode(value: unknown): string | null {
  if (typeof value === 'string') {
    const code = value.trim();
    return code ? code.slice(0, 10) : null;
  }
  if (value && typeof value === 'object' && 'currency' in value) {
    const code = String(
      (value as { currency?: unknown }).currency ?? '',
    ).trim();
    return code ? code.slice(0, 10) : null;
  }
  return null;
}

export function lookupId(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const id = (value as { id?: unknown }).id;
  return typeof id === 'string' && id.trim() ? id.trim() : null;
}

export function lookupIds(value: unknown): string[] {
  if (Array.isArray(value)) {
    return [...new Set(value.map(lookupId).filter((id): id is string => !!id))];
  }
  const id = lookupId(value);
  return id ? [id] : [];
}

export function evaluationCriteriaRows(
  payload: Record<string, unknown>,
): EvaluationCriteriaInput[] {
  if (!isToggleOn(payload.include_evaluation_criteria)) return [];
  const raw = payload.evaluation_criteria;
  const rows =
    raw &&
    typeof raw === 'object' &&
    'rows' in raw &&
    Array.isArray((raw as { rows: unknown }).rows)
      ? (raw as { rows: unknown[] }).rows
      : [];

  return rows
    .map((row) => {
      const r =
        row && typeof row === 'object' ? (row as Record<string, unknown>) : {};
      const maximumScore = toInt(r.score ?? r.maximumScore);
      return {
        criteriaName: clip(r.criteria, 10_000),
        description: clip(r.description, 10_000),
        weight: toInt(r.weight),
        maximumScore:
          maximumScore == null
            ? null
            : Math.min(100, Math.max(0, maximumScore)),
      };
    })
    .filter(
      (row) =>
        row.criteriaName !== null ||
        row.description !== null ||
        row.weight !== null ||
        row.maximumScore !== null,
    );
}
