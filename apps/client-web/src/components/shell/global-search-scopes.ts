import { PERMISSIONS } from '../../lib/permissions/constants.js';
import { CONTRACT_REPOSITORY_ROUTE_PERMISSIONS } from '../../lib/permissions/permission-registry.js';
import type { SearchHitKind } from './global-search-hits.js';

export type GlobalSearchScope = {
  kind: Exclude<SearchHitKind, 'page'>;
  labelKey: string;
  fallback: string;
};

/**
 * Optional modules first (by permission), then always vendors + users.
 * Used for placeholder text and idle scope chips.
 */
export function resolveGlobalSearchScopes(opts: {
  can: (code: string) => boolean;
  canAny: (codes: readonly string[]) => boolean;
}): GlobalSearchScope[] {
  const scopes: GlobalSearchScope[] = [];

  if (
    opts.can(PERMISSIONS.VIEW_CONTRACT_PAGE) ||
    opts.canAny(CONTRACT_REPOSITORY_ROUTE_PERMISSIONS)
  ) {
    scopes.push({
      kind: 'contract',
      labelKey: 'globalSearchGroupContracts',
      fallback: 'Contracts',
    });
  }
  if (opts.can(PERMISSIONS.VIEW_RFP_PAGE)) {
    scopes.push({
      kind: 'rfp',
      labelKey: 'globalSearchGroupRfps',
      fallback: 'RFPs',
    });
  }
  if (opts.can(PERMISSIONS.VIEW_PROPOSALS_PAGE)) {
    scopes.push({
      kind: 'proposal',
      labelKey: 'globalSearchGroupProposals',
      fallback: 'Proposals',
    });
  }

  scopes.push(
    {
      kind: 'vendor',
      labelKey: 'globalSearchGroupVendors',
      fallback: 'Vendors',
    },
    {
      kind: 'user',
      labelKey: 'globalSearchGroupUsers',
      fallback: 'Users',
    },
  );

  return scopes;
}

/** e.g. "Search contracts, RFPs, vendors, users…" */
export function buildGlobalSearchPlaceholder(
  scopes: GlobalSearchScope[],
): string {
  const labels = scopes.map((s) => s.fallback.toLowerCase());
  return `Search ${labels.join(', ')}…`;
}

/** e.g. "No matching contracts, RFPs, vendors, or users" */
export function buildGlobalSearchEmpty(scopes: GlobalSearchScope[]): string {
  const labels = scopes.map((s) => s.fallback.toLowerCase());
  if (labels.length === 0) return 'No matching results';
  if (labels.length === 1) return `No matching ${labels[0]}`;
  const head = labels.slice(0, -1).join(', ');
  const last = labels[labels.length - 1];
  return `No matching ${head}, or ${last}`;
}
