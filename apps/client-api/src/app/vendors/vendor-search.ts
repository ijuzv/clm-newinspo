import type { Prisma } from '@clm/client-database';

const STOP_WORDS = new Set(['vendor', 'vendors', 'supplier', 'suppliers']);

/** Split search into meaningful tokens; drop generic vendor browse words. */
export function tokenizeVendorSearch(search: string): string[] {
  return search
    .trim()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !STOP_WORDS.has(t.toLowerCase()));
}

function searchFieldsForToken(
  token: string,
  aiSearch: boolean,
  exactMatch: boolean,
): Prisma.organisationsWhereInput[] {
  const match = exactMatch
    ? { equals: token, mode: 'insensitive' as const }
    : { contains: token, mode: 'insensitive' as const };
  const base: Prisma.organisationsWhereInput[] = [
    { organisationName: match },
    { organisationCode: match },
    { legalName: match },
    { tradeName: match },
  ];
  // AI search is name/code only — industry/type have dedicated filters.
  // Avoids "Log" matching Techno**log**y via contains.
  if (aiSearch) return base;
  if (!exactMatch) {
    base.push(
      {
        organisationCategory: {
          some: {
            isActive: true,
            rfpCategory: { name: match },
          },
        },
      },
      { industry: match },
    );
  }
  return [
    ...base,
    { email: match },
    { contactPersonName: match },
  ];
}

/** Each token must match at least one searchable field (AND of ORs). */
export function buildVendorSearchWhere(
  search: string,
  aiSearch: boolean,
  exactMatch = false,
): Prisma.organisationsWhereInput | undefined {
  const trimmed = search.trim();
  if (!trimmed) return undefined;

  if (exactMatch) {
    return { OR: searchFieldsForToken(trimmed, aiSearch, true) };
  }

  const tokens = tokenizeVendorSearch(trimmed);
  if (tokens.length === 0) return undefined;
  if (tokens.length === 1) {
    return { OR: searchFieldsForToken(tokens[0]!, aiSearch, false) };
  }
  return {
    AND: tokens.map((token) => ({
      OR: searchFieldsForToken(token, aiSearch, false),
    })),
  };
}
