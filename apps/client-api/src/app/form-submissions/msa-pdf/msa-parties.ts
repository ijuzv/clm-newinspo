/** Party / SOW shapes for Software Mind–style MSA PDF. */

export type MsaParty = {
  legalName: string;
  /** e.g. "India" → "laws of India" */
  incorporationLaw: string;
  address: string;
  registrationNumber?: string | null;
  taxId?: string | null;
  email?: string | null;
  phone?: string | null;
  fax?: string | null;
  attention?: string | null;
  /** Recital (B) — "The Customer is a _____ interested in…" */
  description?: string | null;
};

export type MsaSignerBlock = {
  /** Heading above the block, e.g. role / workflow level */
  partyLabel: string;
  name: string;
  title?: string | null;
  email?: string | null;
};

/** Commercial / engagement details folded into the MSA (no separate SOW schedule). */
export type MsaEngagement = {
  purpose?: string | null;
  fees?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  department?: string | null;
  supplierContact?: string | null;
  customerContact?: string | null;
};

export function blank(value: string | null | undefined, width = 18): string {
  const t = value?.trim();
  return t && t.length > 0 ? t : '_'.repeat(width);
}

export function formatAddress(parts: Array<string | null | undefined>): string {
  return parts
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p))
    .join(', ');
}

export function emptyParty(overrides?: Partial<MsaParty>): MsaParty {
  return {
    legalName: '________________',
    incorporationLaw: '__________',
    address: '_____________',
    registrationNumber: null,
    taxId: null,
    email: null,
    phone: null,
    fax: null,
    attention: null,
    description: null,
    ...overrides,
  };
}
