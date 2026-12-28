import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { useRepositoryList } from '../../features/contracts-repository/api/queries.js';
import { vendorsApi } from '../../features/vendor-management/api/vendors-api.js';
import { userManagementApi } from '../../features/user-management/api/user-management-api.js';
import {
  formSubmissionsApi,
  type FormSubmissionListTabType,
} from '../../features/form-builder/api/form-submissions-api.js';
import { rfpFormApi } from '../../features/rfp-management/api/rfp-form-api.js';
import {
  RFP_LIST_TABS,
  type RfpListTab,
} from '../../features/rfp-management/lib/rfp-list-tabs.js';
import { proposalsApi } from '../../features/proposals/api/proposals-api.js';
import {
  CONTRACT_LIST_TAB_TYPES,
  type ContractListTabType,
} from '../../lib/common/constants.js';
import {
  CONTRACT_REPOSITORY_ROUTE_PERMISSIONS,
  CONTRACT_TAB_PERMISSIONS,
  PERMISSIONS,
  RFP_TAB_PERMISSIONS,
  usePermissions,
} from '../../lib/permissions/index.js';
import {
  filterNavPages,
  flattenNavPages,
  hitsFromAskAiProposals,
  hitsFromProposals,
  hitsFromRepositoryContracts,
  hitsFromRfps,
  hitsFromSubmissions,
  hitsFromUsers,
  hitsFromVendors,
  mergeContractContextHits,
  mergeSearchHits,
  type SearchHit,
  type SearchHitKind,
} from './global-search-hits.js';
import { groupSearchHits, type SearchSection } from './group-search-hits.js';
import type { ProfileNavFeature } from '../../lib/profile/types.js';

const DEBOUNCE_MS = 250;
/** Ask AI context picker — show more contract hits than global nav search. */
const ENTITY_LIMIT = 10;
const VENDOR_ENTITY_LIMIT = 10;
/** Repository search + dedupe window (existing list API, no new endpoint). */
const REPO_LOOKUP_PAGE_SIZE = 200;
const PIPELINE_PAGE_SIZE = 100;

type GlobalEntitySearchOptions = {
  /** Context selection should not match a shared vendor contact email/domain. */
  vendorSearchMode?: 'ui' | 'ai';
  /** Ask AI context picker: proposals come from the Ask AI scoped list (same access as chat). */
  askAi?: boolean;
};

function useDebouncedValue(value: string, ms: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

export function useGlobalEntitySearch(
  navigation: ProfileNavFeature[],
  query: string,
  open: boolean,
  options: GlobalEntitySearchOptions = {},
): {
  hits: SearchHit[];
  sections: SearchSection[];
  isFetching: boolean;
} {
  const { t } = useTranslation();
  const { can, canAny } = usePermissions();
  const debounced = useDebouncedValue(query, DEBOUNCE_MS);
  const q = debounced.trim();
  const searching = open && q.length > 0;

  const titles: Partial<Record<SearchHitKind, string>> = {
    page: t('navigation:globalSearchGroupPages', { defaultValue: 'Pages' }),
    contract: t('navigation:globalSearchGroupContracts', {
      defaultValue: 'Contracts',
    }),
    rfp: t('navigation:globalSearchGroupRfps', { defaultValue: 'RFPs' }),
    proposal: t('navigation:globalSearchGroupProposals', {
      defaultValue: 'Proposals',
    }),
    vendor: t('navigation:globalSearchGroupVendors', {
      defaultValue: 'Vendors',
    }),
    user: t('navigation:globalSearchGroupUsers', { defaultValue: 'Users' }),
  };

  const pages = useMemo(
    () => flattenNavPages(navigation, titles.page ?? 'Pages', t),
    [navigation, titles.page, t],
  );

  const canVendors = can(PERMISSIONS.VIEW_VENDOR_PAGE);
  const canUsers = can(PERMISSIONS.VIEW_USER_PAGE);
  const canRepo = canAny(CONTRACT_REPOSITORY_ROUTE_PERMISSIONS);
  const canContracts = can(PERMISSIONS.VIEW_CONTRACT_PAGE);
  const canRfp = can(PERMISSIONS.VIEW_RFP_PAGE);
  const canProposals = can(PERMISSIONS.VIEW_PROPOSALS_PAGE);
  // Ask AI / global search: Team Contracts wins when present (same as Ask AI server scope).
  const repoListTabType = can(PERMISSIONS.VIEW_CONTRACT_REPOSITORY_TEAM_TAB)
    ? PERMISSIONS.VIEW_CONTRACT_REPOSITORY_TEAM_TAB
    : can(PERMISSIONS.VIEW_CONTRACT_REPOSITORY_MY_TAB)
      ? PERMISSIONS.VIEW_CONTRACT_REPOSITORY_MY_TAB
      : undefined;

  const contractListTabs = CONTRACT_LIST_TAB_TYPES.filter((id) =>
    can(CONTRACT_TAB_PERMISSIONS[id]),
  ) as ContractListTabType[];

  const rfpListTabs = RFP_LIST_TABS.filter((id) =>
    can(RFP_TAB_PERMISSIONS[id]),
  ) as RfpListTab[];

  const vendorsQuery = useQuery({
    queryKey: ['global-search', 'vendors', q, options.vendorSearchMode],
    queryFn: () =>
      vendorsApi.list({
        search: q,
        pageSize: VENDOR_ENTITY_LIMIT,
        status: 'active',
        searchMode: options.vendorSearchMode,
      }),
    enabled: searching && canVendors,
  });

  const usersQuery = useQuery({
    queryKey: ['global-search', 'users', q],
    queryFn: () =>
      userManagementApi.users.list({
        search: q,
        pageSize: ENTITY_LIMIT,
        status: 'active',
      }),
    enabled: searching && canUsers,
  });

  const repoDedupeQuery = useRepositoryList(
    { pageSize: REPO_LOOKUP_PAGE_SIZE, tabType: repoListTabType },
    { enabled: searching && canRepo, staleTime: 5 * 60_000 },
  );

  const repoSearchQuery = useRepositoryList(
    { search: q, pageSize: REPO_LOOKUP_PAGE_SIZE, tabType: repoListTabType },
    { enabled: searching && canRepo },
  );

  // ponytail: pipeline list has no free-text search — filter client-side within cap
  const submissionsQuery = useQuery({
    queryKey: ['global-search', 'contracts', contractListTabs],
    queryFn: async () => {
      const loadTab = async (tab: ContractListTabType) => {
        const first = await formSubmissionsApi.list({
          tabType: CONTRACT_TAB_PERMISSIONS[tab] as FormSubmissionListTabType,
          limit: PIPELINE_PAGE_SIZE,
          offset: 1,
        });
        const pageStarts: number[] = [];
        for (
          let offset = PIPELINE_PAGE_SIZE + 1;
          offset <= first.total;
          offset += PIPELINE_PAGE_SIZE
        ) {
          pageStarts.push(offset);
        }
        const rest = await Promise.all(
          pageStarts.map((offset) =>
            formSubmissionsApi.list({
              tabType: CONTRACT_TAB_PERMISSIONS[tab] as FormSubmissionListTabType,
              limit: PIPELINE_PAGE_SIZE,
              offset,
            }),
          ),
        );
        return [first, ...rest];
      };
      const results = (await Promise.all(contractListTabs.map(loadTab))).flat();
      return {
        items: [
          ...new Map(
            results
              .flatMap((result) => result.items)
              .map((item) => [item.submissionId, item]),
          ).values(),
        ],
      };
    },
    enabled: searching && canContracts && contractListTabs.length > 0,
    staleTime: 30_000,
  });

  // Server-side search per permitted tab (tab functions apply the user's access).
  const rfpsQuery = useQuery({
    queryKey: ['global-search', 'rfps', rfpListTabs, q],
    queryFn: async () => {
      const results = await Promise.all(
        rfpListTabs.map((tab) =>
          rfpFormApi.list({
            tabType: RFP_TAB_PERMISSIONS[tab],
            search: q,
            limit: ENTITY_LIMIT,
          }),
        ),
      );
      return {
        items: [
          ...new Map(
            results.flatMap((r) => r.items).map((item) => [item.id, item]),
          ).values(),
        ],
      };
    },
    enabled: searching && canRfp && rfpListTabs.length > 0,
    staleTime: 30_000,
  });

  const proposalsQuery = useQuery({
    queryKey: ['global-search', 'proposals'],
    queryFn: () => proposalsApi.list(),
    enabled: searching && canProposals && !options.askAi,
    staleTime: 30_000,
  });

  const askAiProposalsQuery = useQuery({
    queryKey: ['global-search', 'ask-ai-proposals', q],
    queryFn: () => proposalsApi.askAiSearch(q, ENTITY_LIMIT),
    enabled: searching && canProposals && Boolean(options.askAi),
    staleTime: 30_000,
  });

  const hits = useMemo(() => {
    if (!searching) return [];

    const pageHits = filterNavPages(pages, q);

    const repoSearchRows =
      canRepo && repoSearchQuery.data ? repoSearchQuery.data.items : [];
    const repoDedupeRows =
      canRepo && repoDedupeQuery.data ? repoDedupeQuery.data.items : [];

    const repoHits = repoSearchRows.length
      ? hitsFromRepositoryContracts(
          repoSearchRows,
          q,
          titles.contract ?? 'Contracts',
          ENTITY_LIMIT,
        )
      : [];

    const pipelineHits =
      canContracts && submissionsQuery.data
        ? hitsFromSubmissions(
            submissionsQuery.data.items,
            q,
            titles.contract ?? 'Contracts',
            ENTITY_LIMIT,
            contractListTabs[0],
          )
        : [];

    const contractHits = mergeContractContextHits(
      repoHits,
      pipelineHits,
      repoDedupeRows,
    );

    const rfpHits =
      canRfp && rfpsQuery.data
        ? hitsFromRfps(
            rfpsQuery.data.items,
            q,
            titles.rfp ?? 'RFPs',
            ENTITY_LIMIT,
            rfpListTabs[0],
          )
        : [];

    const proposalHits = !canProposals
      ? []
      : options.askAi
        ? hitsFromAskAiProposals(
            askAiProposalsQuery.data?.items ?? [],
            titles.proposal ?? 'Proposals',
          )
        : proposalsQuery.data
          ? hitsFromProposals(
              proposalsQuery.data.proposals,
              q,
              titles.proposal ?? 'Proposals',
              ENTITY_LIMIT,
            )
          : [];

    const vendorHits =
      canVendors && vendorsQuery.data
        ? hitsFromVendors(
            vendorsQuery.data.items,
            titles.vendor ?? 'Vendors',
          )
        : [];

    const userHits =
      canUsers && usersQuery.data
        ? hitsFromUsers(usersQuery.data.items, titles.user ?? 'Users')
        : [];

    // Entities first, matching pages only when the query hits them
    return mergeSearchHits([
      contractHits,
      rfpHits,
      proposalHits,
      vendorHits,
      userHits,
      pageHits,
    ]);
  }, [
    pages,
    q,
    searching,
    canRepo,
    repoSearchQuery.data,
    repoDedupeQuery.data,
    titles.contract,
    titles.rfp,
    titles.proposal,
    titles.vendor,
    titles.user,
    canContracts,
    submissionsQuery.data,
    contractListTabs,
    canRfp,
    rfpsQuery.data,
    rfpListTabs,
    canProposals,
    proposalsQuery.data,
    askAiProposalsQuery.data,
    options.askAi,
    canVendors,
    vendorsQuery.data,
    canUsers,
    usersQuery.data,
  ]);

  const sections = useMemo(
    () => groupSearchHits(hits, titles),
    [
      hits,
      titles.page,
      titles.contract,
      titles.rfp,
      titles.proposal,
      titles.vendor,
      titles.user,
    ],
  );

  const isFetching =
    searching &&
    ((canVendors && vendorsQuery.isFetching) ||
      (canUsers && usersQuery.isFetching) ||
      (canContracts && submissionsQuery.isFetching) ||
      (canRfp && rfpsQuery.isFetching) ||
      (canProposals &&
        (proposalsQuery.isFetching || askAiProposalsQuery.isFetching)) ||
      (canRepo &&
        (repoSearchQuery.isFetching || repoDedupeQuery.isFetching)));

  return { hits, sections, isFetching };
}
