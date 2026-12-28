import { normalizeCode } from '../../lib/profile/paths.js';
import { resolveModulePath } from '../../lib/shell/module-path.js';
import {
  navFeatureLabel,
  navModuleLabel,
} from '../../lib/shell/nav-labels.js';
import type { ProfileNavFeature } from '../../lib/profile/types.js';
import type { RepositoryContractListItem } from '../../features/contracts-repository/lib/repository-types.js';
import type { VendorListItem } from '../../features/vendor-management/api/types.js';
import type { UserListItem } from '../../features/user-management/api/types.js';
import type { ListFormSubmissionItem } from '../../features/form-builder/api/form-submissions-api.js';
import type { RfpListApiItem } from '../../features/rfp-management/api/rfp-form-api.js';
import type {
  AskAiProposalSearchRow,
  ProposalRow,
} from '../../features/proposals/api/types.js';
import type { TFunction } from 'i18next';

export type SearchHitKind =
  | 'page'
  | 'contract'
  | 'rfp'
  | 'proposal'
  | 'vendor'
  | 'user';

export type SearchHit = {
  id: string;
  /** Raw entity UUID — distinct from the prefixed `id` used for deduplication. */
  entityId?: string;
  /** Form-submission UUID shared by repo + pipeline hits for deduplication. */
  dedupeKey?: string;
  kind: SearchHitKind;
  label: string;
  group: string;
  hint?: string;
  to: string;
  params?: Record<string, string>;
  search?: Record<string, string>;
};

function haystackIncludes(
  parts: Array<string | null | undefined>,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return false;
  return parts
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(q);
}

export function flattenNavPages(
  navigation: ProfileNavFeature[],
  groupLabel: string,
  t: TFunction,
): SearchHit[] {
  const hits: SearchHit[] = [];
  for (const feature of navigation) {
    for (const mod of feature.modules) {
      const to = resolveModulePath(mod.pageUrl, mod.code);
      hits.push({
        id: `page-${feature.id}-${mod.id}-${normalizeCode(mod.code)}`,
        kind: 'page',
        label: navModuleLabel(t, mod.code, mod.name),
        group: groupLabel,
        hint: navFeatureLabel(t, feature.code, feature.name),
        to,
      });
    }
  }
  return hits;
}

export function filterNavPages(pages: SearchHit[], query: string): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return pages
    .filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.hint?.toLowerCase().includes(q) ?? false),
    )
    .slice(0, 6);
}

/** Contract code, name, vendor, department — not submission UUID. */
export function matchContractText(
  contract: Pick<
    RepositoryContractListItem,
    'title' | 'reference' | 'vendorName' | 'vendorCode' | 'department'
  >,
  query: string,
): boolean {
  return haystackIncludes(
    [
      contract.title,
      contract.reference,
      contract.vendorName,
      contract.vendorCode,
      contract.department,
    ],
    query,
  );
}

/** Contract code/name/vendor/dept — never submission UUID. */
export function matchSubmissionText(
  item: Pick<
    ListFormSubmissionItem,
    | 'formSubmissionsCode'
    | 'contractName'
    | 'vendorName'
    | 'vendorCode'
    | 'departmentName'
  >,
  query: string,
): boolean {
  return haystackIncludes(
    [
      item.formSubmissionsCode,
      item.contractName,
      item.vendorName,
      item.vendorCode,
      item.departmentName,
    ],
    query,
  );
}

/** Same fields as RFP list page search (vendor not on list API). */
export function matchRfpText(
  rfp: Pick<
    RfpListApiItem,
    'rfpName' | 'rfpNumber' | 'department' | 'requesterName' | 'category'
  >,
  query: string,
): boolean {
  return haystackIncludes(
    [rfp.rfpName, rfp.rfpNumber, rfp.department, rfp.requesterName, rfp.category],
    query,
  );
}

export function hitsFromRepositoryContracts(
  rows: RepositoryContractListItem[],
  query: string,
  groupLabel: string,
  limit = 5,
): SearchHit[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((c) => matchContractText(c, query))
    .slice(0, limit)
    .map((c) => ({
      id: `contract-repo-${c.id}`,
      entityId: c.id,
      dedupeKey: c.submissionRefId || c.id,
      kind: 'contract' as const,
      label: c.title,
      group: groupLabel,
      hint: [c.reference, c.vendorName, c.department]
        .filter(Boolean)
        .join(' · '),
      to: '/contract-repository/$submissionId',
      params: { submissionId: c.id },
    }));
}

export function hitsFromSubmissions(
  rows: ListFormSubmissionItem[],
  query: string,
  groupLabel: string,
  limit = 5,
  tabType = 'myRequest',
): SearchHit[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((item) => matchSubmissionText(item, query))
    .slice(0, limit)
    .map((item) => ({
      id: `contract-sub-${item.submissionId}`,
      entityId: item.submissionId,
      dedupeKey: item.submissionId,
      kind: 'contract' as const,
      label:
        item.contractName?.trim() ||
        item.formSubmissionsCode?.trim() ||
        item.vendorName ||
        item.submissionId,
      group: groupLabel,
      hint:
        [item.formSubmissionsCode, item.vendorName, item.departmentName]
          .filter(Boolean)
          .join(' · ') || undefined,
      to: '/contracts/$submissionId',
      params: { submissionId: item.submissionId },
      search: { tabType },
    }));
}

export function hitsFromRfps(
  rows: RfpListApiItem[],
  query: string,
  groupLabel: string,
  limit = 10,
  tabType = 'myRequest',
): SearchHit[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r) => matchRfpText(r, query))
    .slice(0, limit)
    .map((r) => ({
      id: `rfp-${r.id}`,
      entityId: r.id,
      kind: 'rfp' as const,
      label: r.rfpName?.trim() || r.rfpNumber?.trim() || r.id,
      group: groupLabel,
      hint:
        [r.rfpNumber, r.department].filter(Boolean).join(' · ') || undefined,
      to: '/rfp-management/$rfpId',
      params: { rfpId: r.id },
      search: { tabType },
    }));
}

/** Proposal code (e.g. PRP-…) plus list-page fields — not raw UUID. */
export function matchProposalText(p: ProposalRow, query: string): boolean {
  return haystackIncludes(
    [
      p.proposalCode,
      p.rfpSubmissions?.rfpNumber,
      p.rfpSubmissions?.rfpName,
      p.organisations?.organisationName,
      p.organisations?.organisationCode,
      p.rfpSubmissions?.departmentName,
      p.vendorRepresentativeName,
      p.proposalSummary,
    ],
    query,
  );
}

export function hitsFromProposals(
  rows: ProposalRow[],
  query: string,
  groupLabel: string,
  limit = 10,
): SearchHit[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((p) => matchProposalText(p, query))
    .slice(0, limit)
    .map((p) => ({
      id: `proposal-${p.id}`,
      entityId: p.id,
      kind: 'proposal' as const,
      label:
        p.proposalCode?.trim() ||
        p.rfpSubmissions?.rfpName?.trim() ||
        p.id,
      group: groupLabel,
      hint:
        [
          p.rfpSubmissions?.rfpNumber,
          p.organisations?.organisationName,
        ]
          .filter(Boolean)
          .join(' · ') || undefined,
      to: '/proposals/view/$proposalId',
      params: { proposalId: p.id },
    }));
}

/** Ask AI picker — rows are already server-scoped and code-matched. */
export function hitsFromAskAiProposals(
  rows: AskAiProposalSearchRow[],
  groupLabel: string,
): SearchHit[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((p) => ({
    id: `proposal-${p.proposalSubmissionId}`,
    entityId: p.proposalSubmissionId,
    kind: 'proposal' as const,
    label:
      p.proposalCode?.trim() || p.rfpName?.trim() || p.proposalSubmissionId,
    group: groupLabel,
    hint: [p.rfpNumber, p.vendorName].filter(Boolean).join(' · ') || undefined,
    to: '/proposals/view/$proposalId',
    params: { proposalId: p.proposalSubmissionId },
  }));
}

export function hitsFromVendors(
  rows: VendorListItem[],
  groupLabel: string,
): SearchHit[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((v) => ({
    id: `vendor-${v.id}`,
    /** entityId carries the raw UUID used for context/getVendor calls. */
    entityId: v.id,
    kind: 'vendor' as const,
    label: v.organisationName,
    group: groupLabel,
    hint: v.organisationCode,
    to: '/vendor-management/$vendorId',
    params: { vendorId: v.id },
  }));
}

export function hitsFromUsers(
  rows: UserListItem[],
  groupLabel: string,
): SearchHit[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((u) => ({
    id: `user-${u.id}`,
    kind: 'user' as const,
    label: u.name || `${u.firstName} ${u.lastName}`.trim(),
    group: groupLabel,
    hint: u.email,
    to: '/user-management/users/$userId',
    params: { userId: u.id },
  }));
}

/** Prefer repository hits when the same submission appears in pipeline too. */
export function dedupeContractSearchHits(hits: SearchHit[]): SearchHit[] {
  const seen = new Set<string>();
  return hits.filter((hit) => {
    const key = hit.dedupeKey ?? hit.params?.submissionId ?? hit.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Submission UUIDs already in Contract Repository (from loaded list rows). */
export function repositorySubmissionIds(
  rows: Pick<RepositoryContractListItem, 'submissionRefId'>[],
): Set<string> {
  const ids = new Set<string>();
  for (const row of rows) {
    const id = row.submissionRefId?.trim();
    if (id) ids.add(id);
  }
  return ids;
}

/**
 * Repository hits first; pipeline hits only when that submission is not in repository yet.
 */
export function mergeContractContextHits(
  repoHits: SearchHit[],
  pipelineHits: SearchHit[],
  repositoryRows: Pick<RepositoryContractListItem, 'submissionRefId'>[],
): SearchHit[] {
  const inRepository = repositorySubmissionIds(repositoryRows);
  const inflight = pipelineHits.filter((hit) => {
    const submissionId = hit.entityId?.trim();
    return !submissionId || !inRepository.has(submissionId);
  });
  return dedupeContractSearchHits([...repoHits, ...inflight]);
}

/** Merge sections in display order; pages first, then entities. */
export function mergeSearchHits(sections: SearchHit[][]): SearchHit[] {
  return sections.flat();
}
