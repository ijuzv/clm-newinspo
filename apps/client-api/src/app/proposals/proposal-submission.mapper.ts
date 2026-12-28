import { Prisma } from '@clm/client-database';
import type { SaveProposalRequestDto } from './dto/proposals.dto.js';

function asText(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return null;
}

function asAmount(value: unknown): Prisma.Decimal | null {
  if (value == null || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Prisma.Decimal(value);
  }
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value);
    return Number.isFinite(n) ? new Prisma.Decimal(n) : null;
  }
  if (value && typeof value === 'object' && 'amount' in value) {
    return asAmount((value as { amount?: unknown }).amount);
  }
  return null;
}

function asCurrency(value: unknown): string | null {
  if (typeof value === 'string') {
    const code = value.trim();
    return code ? code.slice(0, 25) : null;
  }
  if (value && typeof value === 'object' && 'currency' in value) {
    const code = String(
      (value as { currency?: unknown }).currency ?? '',
    ).trim();
    return code ? code.slice(0, 25) : null;
  }
  return null;
}

function asBool(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 'yes' || value === '1') return true;
  if (value === 'false' || value === 'no' || value === '0') return false;
  return null;
}

function asDateOnly(value: unknown): Date | null {
  if (value == null || value === '') return null;
  const s = String(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function pickText(
  payload: Record<string, unknown>,
  ...keys: string[]
): string | null {
  for (const key of keys) {
    const text = asText(payload[key]);
    if (text != null && text.trim()) return text;
  }
  return null;
}

/** Maps form payload (+ optional DTO overrides) onto proposalSubmissions columns. */
export function mapProposalSubmissionColumns(
  dto: Pick<
    SaveProposalRequestDto,
    | 'payload'
    | 'proposalDate'
    | 'currency'
    | 'proposalSummary'
    | 'proposedSolution'
    | 'proposalAmount'
    | 'declaration'
    | 'vendorRepresentativeName'
    | 'vendorRepresentativeEmail'
  >,
): {
  proposalDate?: Date | null;
  currency?: string | null;
  proposalSummary?: string | null;
  proposedSolution?: string | null;
  proposalAmount?: Prisma.Decimal | number;
  declaration?: boolean | null;
  vendorRepresentativeName?: string | null;
  vendorRepresentativeEmail?: string | null;
} {
  const p = dto.payload;
  const amt = p ? (asAmount(p.total_proposal_amount) ?? asAmount(p.proposal_amount)) : null;
  const fromPayload = p
    ? {
        proposalDate: asDateOnly(p.proposal_date),
        currency: asCurrency(p.currency),
        proposalSummary: pickText(p, 'proposal_summary'),
        proposedSolution: pickText(
          p,
          'proposed_response',
          'proposed_solution',
        ),
        ...(amt != null ? { proposalAmount: amt } : {}),
        declaration: asBool(p.proposal_declaration) ?? asBool(p.declaration),
        vendorRepresentativeName: pickText(
          p,
          'authorized_representative_name',
          'vendor_representative_name',
        ),
        vendorRepresentativeEmail: pickText(
          p,
          'authorized_representative_email',
          'vendor_representative_email',
        ),
      }
    : {};

  return {
    ...fromPayload,
    ...(dto.proposalDate !== undefined
      ? { proposalDate: asDateOnly(dto.proposalDate) }
      : {}),
    ...(dto.currency !== undefined
      ? { currency: dto.currency?.trim() || null }
      : {}),
    ...(dto.proposalSummary !== undefined
      ? { proposalSummary: dto.proposalSummary }
      : {}),
    ...(dto.proposedSolution !== undefined
      ? { proposedSolution: dto.proposedSolution }
      : {}),
    ...(dto.proposalAmount !== undefined &&
    dto.proposalAmount != null &&
    Number.isFinite(dto.proposalAmount)
      ? { proposalAmount: new Prisma.Decimal(dto.proposalAmount) }
      : {}),
    ...(dto.declaration !== undefined ? { declaration: dto.declaration } : {}),
    ...(dto.vendorRepresentativeName !== undefined
      ? { vendorRepresentativeName: dto.vendorRepresentativeName }
      : {}),
    ...(dto.vendorRepresentativeEmail !== undefined
      ? { vendorRepresentativeEmail: dto.vendorRepresentativeEmail }
      : {}),
  };
}
