/**
 * ponytail: global header search hit builders.
 * Run: npx tsx apps/client-web/src/components/shell/global-search-hits.check.ts
 */
import {
  dedupeContractSearchHits,
  filterNavPages,
  hitsFromRepositoryContracts,
  hitsFromRfps,
  hitsFromProposals,
  hitsFromSubmissions,
  hitsFromUsers,
  hitsFromVendors,
  mergeContractContextHits,
  matchContractText,
  matchProposalText,
  matchRfpText,
  matchSubmissionText,
  mergeSearchHits,
  type SearchHit,
} from './global-search-hits.js';

const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};

assert(matchContractText(
  {
    title: 'Cloud MSA',
    reference: 'CTR-1',
    vendorName: 'Acme',
    vendorCode: 'A',
    department: 'Legal',
  },
  'msa',
), 'contract title');
assert(matchContractText(
  {
    title: 'Cloud MSA',
    reference: 'CTR-1',
    vendorName: 'Acme',
    vendorCode: 'A',
    department: 'Legal',
  },
  'acme',
), 'contract vendor');
assert(matchContractText(
  {
    title: 'Cloud MSA',
    reference: 'CTR-1',
    vendorName: 'Acme',
    vendorCode: 'A',
    department: 'Legal',
  },
  'legal',
), 'contract department');
assert(matchContractText(
  {
    title: 'Cloud MSA',
    reference: 'CTR-1',
    vendorName: 'Acme',
    vendorCode: 'A',
    department: 'Legal',
  },
  'ctr-1',
), 'contract code');
assert(!matchContractText(
  {
    title: 'Cloud MSA',
    reference: 'CTR-1',
    vendorName: 'Acme',
    vendorCode: 'A',
    department: 'Legal',
  },
  'zzz',
), 'contract miss');

assert(matchSubmissionText(
  {
    formSubmissionsCode: 'FSB-9',
    contractName: 'NDA Acme',
    vendorName: 'Globex',
    vendorCode: 'G1',
    departmentName: 'Legal',
  },
  'globex',
), 'submission vendor');
assert(matchSubmissionText(
  {
    formSubmissionsCode: 'FSB-9',
    contractName: 'NDA Acme',
    vendorName: 'Globex',
    vendorCode: 'G1',
    departmentName: 'Legal',
  },
  'fsb-9',
), 'submission code');
assert(matchSubmissionText(
  {
    formSubmissionsCode: 'FSB-9',
    contractName: 'NDA Acme',
    vendorName: 'Globex',
    vendorCode: 'G1',
    departmentName: 'Legal',
  },
  'nda',
), 'submission contract name');
assert(!matchSubmissionText(
  {
    formSubmissionsCode: 'FSB-9',
    contractName: 'NDA Acme',
    vendorName: 'Globex',
    vendorCode: 'G1',
    departmentName: 'Legal',
  },
  'sub-uuid-only',
), 'submission id not searchable');

assert(matchRfpText(
  {
    rfpName: 'Office chairs',
    rfpNumber: 'RFP-ACNE-0001',
    department: 'Procurement',
    requesterName: 'Ada',
    category: 'Goods',
  },
  'rfp-acne-0001',
), 'rfp number');
assert(matchRfpText(
  {
    rfpName: 'Office chairs',
    rfpNumber: 'RFP-ACNE-0001',
    department: 'Procurement',
    requesterName: 'Ada',
    category: 'Goods',
  },
  'chairs',
), 'rfp name');
assert(!matchRfpText(
  {
    rfpName: 'Office chairs',
    rfpNumber: 'RFP-ACNE-0001',
    department: 'Procurement',
    requesterName: 'Ada',
    category: 'Goods',
  },
  'zzz',
), 'rfp miss');

assert(matchProposalText(
  {
    id: 'p1',
    proposalCode: 'PRP-ACNE-20260921051142',
    rfpSubmissionId: null,
    vendorId: null,
    proposalDate: null,
    currency: null,
    proposalSummary: null,
    proposedSolution: null,
    proposalAmount: 0,
    declaration: null,
    vendorRepresentativeName: null,
    vendorRepresentativeEmail: null,
    status: 'submitted',
    rfpSubmissions: {
      rfpName: 'Chairs',
      rfpNumber: 'RFP-1',
      rfpStatus: 'open',
      departmentName: 'Procurement',
      submissionStartDate: null,
      submissionDeadline: null,
    },
    organisations: {
      organisationName: 'Acme',
      organisationCode: 'ACNE',
    },
  },
  'PRP-ACNE-20260921051142',
), 'proposal code');
assert(!matchProposalText(
  {
    id: 'p1',
    proposalCode: 'PRP-ACNE-20260921051142',
    rfpSubmissionId: null,
    vendorId: null,
    proposalDate: null,
    currency: null,
    proposalSummary: null,
    proposedSolution: null,
    proposalAmount: 0,
    declaration: null,
    vendorRepresentativeName: null,
    vendorRepresentativeEmail: null,
    status: 'submitted',
  },
  'p1',
), 'proposal uuid not matched');

const pages: SearchHit[] = [
  {
    id: 'page-1',
    kind: 'page',
    label: 'Vendors',
    group: 'Pages',
    hint: 'Management',
    to: '/vendor-management',
  },
];
assert(filterNavPages(pages, 'vend').length === 1, 'nav filter hit');
assert(filterNavPages(pages, 'zzz').length === 0, 'nav filter miss');
assert(filterNavPages(pages, '').length === 0, 'no default pages');
assert(filterNavPages(pages, '   ').length === 0, 'whitespace no pages');

const contracts = hitsFromRepositoryContracts(
  [
    {
      id: 'repo_1',
      reference: 'CTR-9',
      title: 'Hosting',
      vendorName: 'Acme',
      vendorCode: 'A',
      department: 'IT',
      budgetAmount: 1,
      budgetCurrency: 'USD',
      startDate: '2024-01-01',
      endDate: '2025-01-01',
      lifecycleStatus: 'active',
      submissionRefId: 'sub_1',
      hasLinked: false,
    },
  ],
  'host',
  'Contracts',
);
assert(contracts[0]?.to === '/contract-repository/$submissionId', 'repo path');
assert(contracts[0]?.params?.submissionId === 'repo_1', 'repo id');
assert(contracts[0]?.entityId === 'repo_1', 'repo entityId');
assert(contracts[0]?.dedupeKey === 'sub_1', 'repo dedupeKey');

const repoRow = {
  id: 'repo_1',
  reference: 'CTR-9',
  title: 'Hosting',
  vendorName: 'Acme',
  vendorCode: 'A',
  department: 'IT',
  budgetAmount: 1,
  budgetCurrency: 'USD',
  startDate: '2024-01-01',
  endDate: '2025-01-01',
  lifecycleStatus: 'active' as const,
  submissionRefId: 'sub_shared',
  hasLinked: false,
};
const repoHit = hitsFromRepositoryContracts([repoRow], 'host', 'Contracts')[0]!;
const pipelineHit = hitsFromSubmissions(
  [
    {
      submissionId: 'sub_shared',
      formSubmissionsCode: 'FSB-1',
      contractName: 'Hosting',
      formTemplateTitle: 'Hosting',
      vendorName: 'Acme',
      vendorCode: 'A',
      departmentName: 'IT',
    } as never,
  ],
  'host',
  'Contracts',
)[0]!;
assert(
  mergeContractContextHits([repoHit], [pipelineHit], [repoRow]).length === 1,
  'hide pipeline when submission is in repository',
);
assert(
  mergeContractContextHits([repoHit], [pipelineHit], [repoRow])[0]?.id ===
    repoHit.id,
  'repository hit kept',
);
assert(
  mergeContractContextHits([], [pipelineHit], []).length === 1,
  'show in-flight when not in repository',
);
assert(
  dedupeContractSearchHits([repoHit, pipelineHit]).length === 1,
  'repo+pipeline dedupe by submission',
);

assert(
  hitsFromSubmissions(
    [
      {
        submissionId: 'sub-1',
        formSubmissionsCode: 'FSB-2',
        contractName: 'NDA',
        formTemplateTitle: 'Template',
        vendorName: 'Globex',
        vendorCode: 'G1',
        departmentName: 'Legal',
      } as never,
    ],
    'nda',
    'Requests',
  )[0]?.entityId === 'sub-1',
  'submission entityId',
);
assert(
  hitsFromSubmissions(
    [
      {
        submissionId: 'sub-1',
        formSubmissionsCode: 'FSB-2',
        contractName: 'NDA',
        formTemplateTitle: 'Template',
        vendorName: 'Globex',
        vendorCode: 'G1',
        departmentName: 'Legal',
      } as never,
    ],
    'sub-1',
    'Requests',
  ).length === 0,
  'submission uuid not a hit',
);
assert(
  hitsFromRepositoryContracts(
    { items: [] } as never,
    'host',
    'Contracts',
  ).length === 0,
  'paginated object is not rows',
);

const rfpHits = hitsFromRfps(
  [
    {
      id: 'rfp_1',
      rfpName: 'Office chairs',
      rfpNumber: 'RFP-ACNE-0001',
      status: 'open',
      category: 'Goods',
      rfpType: null,
      priority: null,
      department: 'Procurement',
      submissionStartDate: null,
      submissionDeadline: null,
      budgetType: null,
      currency: null,
      requesterName: 'Ada',
      invitedVendorCount: 0,
      createdAt: null,
      updatedAt: null,
    },
  ],
  'RFP-ACNE-0001',
  'RFPs',
);
assert(rfpHits[0]?.to === '/rfp-management/$rfpId', 'rfp path');
assert(rfpHits[0]?.params?.rfpId === 'rfp_1', 'rfp id');
assert(rfpHits[0]?.kind === 'rfp', 'rfp kind');

const proposalHits = hitsFromProposals(
  [
    {
      id: 'p1',
      proposalCode: 'PRP-ACNE-20260921051142',
      rfpSubmissionId: null,
      vendorId: null,
      proposalDate: null,
      currency: null,
      proposalSummary: null,
      proposedSolution: null,
      proposalAmount: 0,
      declaration: null,
      vendorRepresentativeName: null,
      vendorRepresentativeEmail: null,
      status: 'submitted',
      organisations: {
        organisationName: 'Acme',
        organisationCode: 'ACNE',
      },
    },
  ],
  'PRP-ACNE-20260921051142',
  'Proposals',
);
assert(proposalHits[0]?.to === '/proposals/view/$proposalId', 'proposal path');
assert(proposalHits[0]?.params?.proposalId === 'p1', 'proposal id');
assert(proposalHits[0]?.kind === 'proposal', 'proposal kind');

const vendors = hitsFromVendors(
  [
    {
      id: 'v1',
      organisationCode: 'ACME',
      organisationName: 'Acme Corp',
      contactPersonName: null,
      email: null,
      phone: null,
      countryId: null,
      countryName: null,
      organisationType: null,
      industry: null,
      status: 'active',
      updatedAt: '',
    },
  ],
  'Vendors',
);
assert(vendors[0]?.to === '/vendor-management/$vendorId', 'vendor path');
assert(vendors[0]?.entityId === 'v1', 'vendor entityId');

const users = hitsFromUsers(
  [
    {
      id: 'u1',
      firstName: 'Ada',
      lastName: 'Lovelace',
      name: 'Ada Lovelace',
      employeeId: 'E1',
      email: 'ada@example.com',
      phone: '',
      status: 'active',
      primaryManagerId: null,
      secondaryManagerId: null,
      createdAt: '',
      departmentNames: [],
      roleNames: [],
      assignmentGroups: [],
    },
  ],
  'Users',
);
assert(users[0]?.to === '/user-management/users/$userId', 'user path');

const merged = mergeSearchHits([
  pages,
  contracts,
  rfpHits,
  proposalHits,
  vendors,
  users,
]);
assert(merged.length === 6, 'merge order length');
assert(merged[0]?.kind === 'page', 'pages first in flat merge');

console.log('global-search-hits.check.ts: ok');
