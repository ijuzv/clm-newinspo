import type { Prisma } from '@clm/client-database';

export type ProposalListPaging = {
  page: number;
  pageSize: number;
  status: string | null;
  search: string | null;
};

/** Paging is opt-in: callers that omit `page` still get the full list. */
export function parseProposalListPaging(query: {
  page?: string;
  pageSize?: string;
  status?: string;
  search?: string;
}): ProposalListPaging | null {
  const page = Number(query.page);
  if (!query.page || !Number.isFinite(page)) return null;
  const pageSize = Number(query.pageSize);
  return {
    page: Math.max(1, Math.floor(page)),
    pageSize: Number.isFinite(pageSize) ? Math.min(100, Math.max(1, Math.floor(pageSize))) : 10,
    status: query.status?.trim() || null,
    search: query.search?.trim() || null,
  };
}

export function pageSlice<T>(rows: T[], paging: Pick<ProposalListPaging, 'page' | 'pageSize'>): T[] {
  const start = (paging.page - 1) * paging.pageSize;
  return rows.slice(start, start + paging.pageSize);
}

const contains = (value: string) => ({ contains: value, mode: 'insensitive' as const });

/** Prisma filter for the internal list; mirrors the fields the list search shows. */
export function internalProposalSearchWhere(search: string): Prisma.proposalSubmissionsWhereInput {
  return {
    OR: [
      { proposalCode: contains(search) },
      { vendorRepresentativeName: contains(search) },
      { vendorRepresentativeEmail: contains(search) },
      { proposalSummary: contains(search) },
      { organisations: { organisationName: contains(search) } },
      { organisations: { organisationCode: contains(search) } },
      { rfpSubmissions: { rfpName: contains(search) } },
      { rfpSubmissions: { rfpNumber: contains(search) } },
      { rfpSubmissions: { departments: { name: contains(search) } } },
      {
        rfpSubmissions: {
          userProfiles_rfpSubmissions_createdByTouserProfiles: {
            OR: [{ firstName: contains(search) }, { lastName: contains(search) }],
          },
        },
      },
    ],
  };
}

type VendorRfp = {
  id: string;
  rfpName: string | null;
  rfpNumber: string | null;
  rfpStatus: string | null;
  rfpCategory?: string | null;
  departmentName?: string | null;
  createdByName?: string | null;
  submissionStartDate: Date | string | null;
  submissionDeadline: Date | string | null;
  evaluationStartDate?: Date | string | null;
  proposalTemplateId?: string | null;
  existingProposalId: string | null;
  proposalStatus: string | null;
};

type VendorProposal = {
  id: string;
  rfpSubmissionId: string | null;
  status: string | null;
  rfpSubmissions?: Record<string, unknown> | null;
  [key: string]: unknown;
};

/** One row per invited RFP: the vendor's proposal when it exists, else an open stub. */
export function vendorProposalRows(
  rfps: VendorRfp[],
  proposals: VendorProposal[],
  selectedRfpId: string | null,
) {
  return rfps
    .filter((rfp) => !selectedRfpId || rfp.id === selectedRfpId)
    .map((rfp) => {
      const existing = proposals.find(
        (row) => row.id === rfp.existingProposalId || row.rfpSubmissionId === rfp.id,
      );
      const rfpSubmissions = {
        ...(existing?.rfpSubmissions ?? {}),
        rfpName: rfp.rfpName,
        rfpNumber: rfp.rfpNumber,
        rfpStatus: rfp.rfpStatus,
        rfpCategory: rfp.rfpCategory ?? existing?.rfpSubmissions?.rfpCategory ?? null,
        departmentName: rfp.departmentName ?? existing?.rfpSubmissions?.departmentName ?? null,
        createdByName: rfp.createdByName ?? existing?.rfpSubmissions?.createdByName ?? null,
        submissionStartDate: rfp.submissionStartDate,
        submissionDeadline: rfp.submissionDeadline,
        proposalTemplateId:
          rfp.proposalTemplateId ?? existing?.rfpSubmissions?.proposalTemplateId ?? null,
      };
      if (existing) {
        return { ...existing, status: rfp.proposalStatus ?? existing.status, rfpSubmissions };
      }
      return {
        id: rfp.existingProposalId ?? rfp.id,
        proposalCode: null,
        rfpSubmissionId: rfp.id,
        vendorId: null,
        proposalDate: null,
        currency: null,
        proposalSummary: null,
        proposalAmount: 0,
        vendorRepresentativeName: null,
        vendorRepresentativeEmail: null,
        status: rfp.proposalStatus ?? 'open',
        rfpSubmissions,
      };
    });
}

type SearchableRow = {
  proposalCode?: unknown;
  vendorRepresentativeName?: unknown;
  vendorRepresentativeEmail?: unknown;
  proposalSummary?: unknown;
  organisations?: unknown;
  rfpSubmissions?: unknown;
};

export function matchesProposalSearch(row: SearchableRow, search: string): boolean {
  const q = search.toLowerCase();
  const org = (row.organisations ?? {}) as Record<string, unknown>;
  const rfp = (row.rfpSubmissions ?? {}) as Record<string, unknown>;
  return [
    row.proposalCode,
    row.vendorRepresentativeName,
    row.vendorRepresentativeEmail,
    row.proposalSummary,
    org.organisationName,
    org.organisationCode,
    rfp.rfpName,
    rfp.rfpNumber,
    rfp.departmentName,
    rfp.createdByName,
  ].some((value) => typeof value === 'string' && value.toLowerCase().includes(q));
}
