import type {
  GetRfpFormDetailResult,
  RfpDetailActions,
  RfpListApiResponse,
} from '../api/rfp-form-api.js';
import type { RfpListItem } from './types.js';

export const RFP_DESIGN_IDS = [
  'cards',
  'stack',
  'pactwatch',
  'register',
  'split',
  'live',
] as const;
export type RfpDesignId = (typeof RFP_DESIGN_IDS)[number];

const LIST_KEYS: (keyof RfpListItem)[] = [
  'id',
  'rfpName',
  'rfpNumber',
  'status',
  'category',
  'rfpType',
  'priority',
  'department',
  'submissionStartDate',
  'submissionDeadline',
  'budgetType',
  'currency',
  'requesterName',
  'invitedVendorCount',
  'createdAt',
  'updatedAt',
];

export const RFP_DESIGN_LIST: RfpListApiResponse = {
  total: 8,
  limit: 10,
  offset: 1,
  items: [
    item({
      id: 'rfp-crm-001',
      rfpName: 'Enterprise CRM Implementation',
      rfpNumber: 'RFP-IT-2026-014',
      status: 'under evaluation',
      category: 'Software',
      rfpType: 'Closed bid',
      priority: 'High',
      department: 'Information Technology',
      submissionStartDate: '2026-11-02',
      submissionDeadline: '2026-12-18',
      budgetType: 'Fixed',
      currency: 'USD',
      requesterName: 'Priya Shah',
      invitedVendorCount: 6,
      createdAt: '2026-10-21T09:12:00.000Z',
      updatedAt: '2026-12-20T14:08:00.000Z',
    }),
    item({
      id: 'rfp-cloud-002',
      rfpName: 'Cloud Hosting Renewal',
      rfpNumber: 'RFP-IT-2026-018',
      status: 'open',
      category: 'Infrastructure',
      rfpType: 'Closed bid',
      priority: 'Medium',
      department: 'Information Technology',
      submissionStartDate: '2026-12-10',
      submissionDeadline: '2026-12-28',
      budgetType: 'Fixed',
      currency: 'USD',
      requesterName: 'Arun Mehta',
      invitedVendorCount: 4,
      createdAt: '2026-12-04T11:00:00.000Z',
      updatedAt: '2026-12-16T08:40:00.000Z',
    }),
    item({
      id: 'rfp-fac-003',
      rfpName: 'Facilities Maintenance 2027',
      rfpNumber: 'RFP-FAC-2026-007',
      status: 'pending approval',
      category: 'Facilities',
      rfpType: 'Open bid',
      priority: 'Medium',
      department: 'Facilities',
      submissionStartDate: '2027-01-06',
      submissionDeadline: '2027-01-27',
      budgetType: 'Range',
      currency: 'USD',
      requesterName: 'Leena Kapoor',
      invitedVendorCount: 0,
      createdAt: '2026-12-12T07:22:00.000Z',
      updatedAt: '2026-12-19T16:11:00.000Z',
    }),
    item({
      id: 'rfp-legal-004',
      rfpName: 'Legal Advisory Panel',
      rfpNumber: 'RFP-LEG-2026-003',
      status: 'draft',
      category: 'Professional services',
      rfpType: 'Closed bid',
      priority: 'Low',
      department: 'Legal',
      submissionStartDate: '2027-01-12',
      submissionDeadline: '2027-02-02',
      budgetType: 'Range',
      currency: 'USD',
      requesterName: 'Dev User',
      invitedVendorCount: 0,
      createdAt: '2026-12-18T10:05:00.000Z',
      updatedAt: '2026-12-18T10:05:00.000Z',
    }),
    item({
      id: 'rfp-log-005',
      rfpName: 'Last-mile Logistics Partner',
      rfpNumber: 'RFP-OPS-2026-011',
      status: 'published',
      category: 'Logistics',
      rfpType: 'Open bid',
      priority: 'High',
      department: 'Operations',
      submissionStartDate: '2026-12-15',
      submissionDeadline: '2026-12-26',
      budgetType: 'Fixed',
      currency: 'USD',
      requesterName: 'Nikhil Rao',
      invitedVendorCount: 5,
      createdAt: '2026-12-01T13:44:00.000Z',
      updatedAt: '2026-12-15T09:30:00.000Z',
    }),
    item({
      id: 'rfp-soc-006',
      rfpName: 'Security Operations Center',
      rfpNumber: 'RFP-SEC-2026-002',
      status: 'awarded',
      category: 'Security',
      rfpType: 'Closed bid',
      priority: 'High',
      department: 'Information Security',
      submissionStartDate: '2026-09-08',
      submissionDeadline: '2026-10-03',
      budgetType: 'Fixed',
      currency: 'USD',
      requesterName: 'Meera Iyer',
      invitedVendorCount: 4,
      createdAt: '2026-08-28T08:00:00.000Z',
      updatedAt: '2026-11-14T17:20:00.000Z',
    }),
    item({
      id: 'rfp-mkt-007',
      rfpName: 'Marketing Agency Retainer',
      rfpNumber: 'RFP-MKT-2026-009',
      status: 'refer back',
      category: 'Marketing',
      rfpType: 'Closed bid',
      priority: 'Medium',
      department: 'Marketing',
      submissionStartDate: '2026-12-20',
      submissionDeadline: '2027-01-10',
      budgetType: 'Range',
      currency: 'USD',
      requesterName: 'Sara Khan',
      invitedVendorCount: 0,
      createdAt: '2026-12-09T12:18:00.000Z',
      updatedAt: '2026-12-21T11:02:00.000Z',
    }),
    item({
      id: 'rfp-data-008',
      rfpName: 'Data Platform Migration',
      rfpNumber: 'RFP-IT-2026-006',
      status: 'no_proposals_received',
      category: 'Software',
      rfpType: 'Closed bid',
      priority: 'High',
      department: 'Information Technology',
      submissionStartDate: '2026-11-10',
      submissionDeadline: '2026-12-05',
      budgetType: 'Fixed',
      currency: 'USD',
      requesterName: 'Priya Shah',
      invitedVendorCount: 3,
      createdAt: '2026-11-01T09:00:00.000Z',
      updatedAt: '2026-12-06T10:15:00.000Z',
    }),
  ],
};

export function rfpDesignListKeys(): (keyof RfpListItem)[] {
  return LIST_KEYS;
}

export function rfpDesignDetail(id: string): GetRfpFormDetailResult {
  const row =
    RFP_DESIGN_LIST.items.find((entry) => entry.id === id) ??
    RFP_DESIGN_LIST.items[0];
  if (!row) {
    throw new Error('RFP design mock list is empty');
  }
  const evaluating = /evaluat/i.test(row.status);
  const awarded = /award/i.test(row.status);
  const open = /open|published/i.test(row.status);
  const copy = COPY[row.id] ?? COPY['rfp-crm-001'];
  if (!copy) {
    throw new Error(`Missing RFP design copy for ${row.id}`);
  }
  return {
    id: row.id,
    formTemplateId: 'tmpl-rfp-published',
    name: row.rfpName,
    rfpNumber: row.rfpNumber,
    status: row.status,
    isActive: true,
    isWorkflowApprovalMapped: true,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    createdBy: row.requesterName,
    updatedBy: row.requesterName,
    canExtendDeadline: open,
    canInviteVendor: row.status === 'published',
    canStartEvaluationWorkflow: row.status === 'open',
    summary: {
      rfpName: row.rfpName,
      rfpNumber: row.rfpNumber,
      rfpCategory: row.category,
      rfpType: row.rfpType,
      priority: row.priority,
      description: copy.description,
      requesterName: row.requesterName,
      requesterEmail: 'requester@clm.local',
      department: row.department,
      budgetType: row.budgetType,
      maximumBudget: copy.budget,
      currency: row.currency,
      taxIncluded: false,
      rfpStatus: row.status,
      evaluationComments: evaluating
        ? 'Technical scores are in. Commercial review is still open.'
        : null,
      isEvaluationCriteriaEnabled: true,
      proposalTemplateId: 'tmpl-proposal',
      evaluationTemplateId: 'tmpl-eval',
    },
    requirements: {
      scopeOfWork: copy.scopeOfWork,
      businessRequirements: copy.businessRequirements,
      expectedDeliverables: copy.expectedDeliverables,
      requiredServices: copy.requiredServices,
      expectedOutcomes: copy.expectedOutcomes,
    },
    timeline: {
      submissionStartDate: row.submissionStartDate,
      submissionDeadline: row.submissionDeadline,
      evaluationStartDate: nextDay(row.submissionDeadline),
    },
    details: [],
    headerFields: [],
    invitations: invitationsFor(row),
    proposals: proposalsFor(row),
    vendorSummary: {
      totalInvited: row.invitedVendorCount,
      viewed: Math.max(0, row.invitedVendorCount - 1),
      responded: awarded || evaluating ? 3 : open ? 1 : 0,
      declined: row.invitedVendorCount > 3 ? 1 : 0,
      proposalsSubmitted: awarded || evaluating ? 3 : open ? 1 : 0,
    },
    evaluationCriteria: criteriaFor(row, evaluating || awarded),
    attachments: [
      {
        id: 'att-1',
        kind: 'rfp',
        fieldKey: 'requirements',
        originalFileName: copy.fileName,
        downloadUrl: null,
      },
    ],
    workflow: {
      steps: [
        step(
          'rfp_approval',
          'Approval',
          awarded || evaluating || open ? 'completed' : 'in_progress',
          1,
        ),
        step(
          'vendors',
          'Vendor responses',
          awarded || evaluating
            ? 'completed'
            : open
              ? 'in_progress'
              : 'pending',
          2,
        ),
        step(
          'evaluation',
          'Evaluation',
          awarded ? 'completed' : evaluating ? 'in_progress' : 'pending',
          3,
        ),
        step('award', 'Award', awarded ? 'completed' : 'pending', 4),
      ],
    },
    activity: [
      {
        id: 'act-1',
        type: 'created',
        label: 'RFP created',
        at: row.createdAt ?? '2026-12-01T09:00:00.000Z',
        actorName: row.requesterName,
        comments: null,
      },
    ],
    questionnaires: [],
    actions: actionsFor(row.status),
    contractSubmission: awarded
      ? {
          id: 'con-soc-1',
          reference: 'CON-2026-044',
          title: 'Security Operations Center',
          status: 'draft',
          isActive: true,
          vendorName: 'Northstar Secure',
          vendorCode: 'NS-19',
          departmentName: row.department,
          departmentCode: 'SEC',
          contractValue: '164000',
          contractStartDate: '2027-01-01',
          contractEndDate: '2028-12-31',
          createdAt: '2026-11-14T17:20:00.000Z',
          createdBy: row.requesterName,
        }
      : null,
  };
}

function item(row: RfpListItem): RfpListItem {
  return row;
}

const COPY: Record<
  string,
  {
    description: string;
    scopeOfWork: string;
    budget: string;
    fileName: string;
    businessRequirements: string;
    expectedDeliverables: string;
    requiredServices: string;
    expectedOutcomes: string;
  }
> = {
  'rfp-crm-001': {
    description:
      'Select a vendor for a 24-month engagement covering implementation, training, and first-year support.',
    scopeOfWork:
      'Replace the current CRM, migrate 8 years of account history, and train 120 users.',
    budget: '180000',
    fileName: 'CRM-scope.pdf',
    businessRequirements:
      'SSO, audit log, Arabic UI, and role-based access for sales and support.',
    expectedDeliverables:
      'Configured tenant, migrated data, UAT sign-off, and admin runbook.',
    requiredServices: 'Implementation, data migration, training, hypercare.',
    expectedOutcomes:
      'One pipeline view, shorter quote cycle, and clean renewal tracking.',
  },
  'rfp-cloud-002': {
    description:
      'Renew cloud hosting with clearer SLAs, regional failover, and a 36-month commercial lock.',
    scopeOfWork:
      'Host production and DR workloads, provide 24x7 support, and migrate remaining on-prem apps.',
    budget: '240000',
    fileName: 'cloud-renewal-scope.pdf',
    businessRequirements:
      '99.9% uptime, regional failover, and named incident contacts.',
    expectedDeliverables:
      'Cutover plan, DR runbook, and monthly SLA report.',
    requiredServices: 'Hosting, monitoring, backup, and migration support.',
    expectedOutcomes: 'Stable production hosting with a locked 36-month rate.',
  },
  'rfp-fac-003': {
    description:
      'Award a 2027 facilities partner for planned maintenance, helpdesk, and after-hours cover.',
    scopeOfWork:
      'HVAC, electrical, cleaning, and vendor coordination across two office sites.',
    budget: '310000',
    fileName: 'facilities-2027.pdf',
    businessRequirements:
      'On-site coverage, ticket SLAs, and after-hours emergency response.',
    expectedDeliverables:
      'Annual maintenance calendar, asset register, and monthly service report.',
    requiredServices: 'Helpdesk, planned maintenance, and vendor coordination.',
    expectedOutcomes: 'Fewer unplanned outages across both office sites.',
  },
  'rfp-legal-004': {
    description:
      'Build a legal advisory panel for commercial contracts, employment, and regulatory questions.',
    scopeOfWork:
      'Retainer coverage for contract review, disputes, and local counsel coordination.',
    budget: '95000',
    fileName: 'legal-panel-brief.pdf',
    businessRequirements:
      'Named partners, 2-day contract turnaround, and Arabic/English advice.',
    expectedDeliverables:
      'Panel roster, playbooks, and monthly matter report.',
    requiredServices:
      'Contract review, employment advice, and regulatory support.',
    expectedOutcomes:
      'Faster contract cycle and one panel for commercial and employment work.',
  },
  'rfp-log-005': {
    description:
      'Select a last-mile partner for metro deliveries with tracked SLAs and peak-season capacity.',
    scopeOfWork:
      'Same-day and next-day delivery, returns handling, and monthly performance reporting.',
    budget: '420000',
    fileName: 'logistics-scope.pdf',
    businessRequirements:
      'Live tracking, proof of delivery, and peak-season surge capacity.',
    expectedDeliverables:
      'SLA dashboard, claims process, and monthly performance pack.',
    requiredServices: 'Delivery, returns, and customer notification.',
    expectedOutcomes: 'On-time metro delivery with fewer lost parcels.',
  },
  'rfp-soc-006': {
    description:
      'Award a managed SOC for detection, response, and monthly threat reporting.',
    scopeOfWork:
      '24x7 monitoring, incident response, and quarterly tabletop exercises.',
    budget: '275000',
    fileName: 'soc-scope.pdf',
    businessRequirements:
      '15-minute alert response, named incident lead, and monthly threat brief.',
    expectedDeliverables:
      'Detection rules, incident reports, and tabletop findings.',
    requiredServices: 'Monitoring, response, and threat reporting.',
    expectedOutcomes: 'Faster detection and a documented response path.',
  },
  'rfp-mkt-007': {
    description:
      'Retain an agency for brand campaigns, content, and performance reporting.',
    scopeOfWork:
      'Quarterly campaigns, Arabic and English creative, and media buying support.',
    budget: '160000',
    fileName: 'agency-retainer.pdf',
    businessRequirements:
      'Bilingual creative, brand guidelines, and monthly performance reporting.',
    expectedDeliverables:
      'Campaign calendar, creative pack, and media report.',
    requiredServices: 'Strategy, creative, content, and media buying.',
    expectedOutcomes: 'Consistent brand campaigns with measurable reach.',
  },
  'rfp-data-008': {
    description:
      'Migrate the warehouse to a governed data platform with lineage and self-serve reporting.',
    scopeOfWork:
      'Ingest current sources, rebuild core marts, and train analysts on the new workspace.',
    budget: '390000',
    fileName: 'data-platform-scope.pdf',
    businessRequirements:
      'Lineage, access control, and self-serve reporting for analysts.',
    expectedDeliverables:
      'Migrated marts, data catalog, and analyst training.',
    requiredServices: 'Migration, modelling, governance, and training.',
    expectedOutcomes: 'Trusted reporting without waiting on a central team.',
  },
};

function nextDay(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return iso;
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function criteriaFor(row: RfpListItem, scored: boolean) {
  const copy = COPY[row.id] ?? COPY['rfp-crm-001'];
  return [
    {
      id: 'c1',
      criteria: 'Technical fit',
      description: copy?.businessRequirements ?? 'Fit to the stated requirements',
      weight: 30,
      score: scored ? 86 : null,
    },
    {
      id: 'c2',
      criteria: 'Commercial',
      description: 'Total cost against the approved budget',
      weight: 30,
      score: scored ? 78 : null,
    },
    {
      id: 'c3',
      criteria: 'Experience',
      description: copy?.expectedOutcomes ?? 'Relevant delivery experience',
      weight: 20,
      score: scored ? 82 : null,
    },
    {
      id: 'c4',
      criteria: 'Support',
      description: copy?.requiredServices ?? 'SLA and local coverage',
      weight: 20,
      score: scored ? 74 : null,
    },
  ];
}

function invitationsFor(row: RfpListItem) {
  const names = [
    ['Northstar Secure', 'NS-19'],
    ['CloudSoft Technologies', 'CS-04'],
    ['DigitalWorks', 'DW-11'],
    ['Enterprise Systems', 'ES-02'],
    ['Nimbus Software', 'NB-08'],
    ['Helio Cloud', 'HC-21'],
  ];
  return names.slice(0, row.invitedVendorCount).map(([name, code], index) => ({
    id: `${row.id}-inv-${index + 1}`,
    vendorId: `${row.id}-v-${index + 1}`,
    name: name ?? 'Vendor',
    code: code ?? null,
    invitationStatus:
      index === 0 ? 'responded' : index === 1 ? 'viewed' : 'invited',
    viewedAt: index < 2 ? '2026-12-12T10:00:00.000Z' : null,
    respondedAt: index === 0 ? '2026-12-16T15:00:00.000Z' : null,
    declinedAt: null,
    clarifications: {
      unanswered: index === 1 ? 1 : 0,
      answered: index === 0 ? 2 : 0,
    },
  }));
}

function proposalsFor(row: RfpListItem) {
  if (!/evaluat|award|open/i.test(row.status)) return [];
  return [
    proposal(row.id, 1, 'Northstar Secure', '164000', 'submitted', 86),
    proposal(row.id, 2, 'CloudSoft Technologies', '151500', 'submitted', 81),
    proposal(row.id, 3, 'DigitalWorks', '172000', 'under review', 77),
  ].slice(0, /open/i.test(row.status) ? 1 : 3);
}

function proposal(
  rfpId: string,
  n: number,
  name: string,
  amount: string,
  status: string,
  score: number,
) {
  return {
    id: `${rfpId}-p-${n}`,
    vendorId: `${rfpId}-v-${n}`,
    name,
    proposalAmount: amount,
    submittedDate: '2026-12-16T15:00:00.000Z',
    withdrawDate: null,
    declinedDate: null,
    proposalStatus: status,
    canEvaluate: true,
    canSelectProposal: true,
    myScore: score,
    aiScore: score - 2,
    aiScoreStatus: 'ready',
    proposalNumber: `PR-${n.toString().padStart(3, '0')}`,
  };
}

function step(
  kind: 'rfp_approval' | 'vendors' | 'evaluation' | 'award',
  label: string,
  status: 'pending' | 'in_progress' | 'completed' | 'rejected',
  levelOrder: number,
) {
  return { kind, id: `${kind}-${levelOrder}`, label, status, levelOrder };
}

function actionsFor(status: string): RfpDetailActions {
  const evaluating = /evaluat/i.test(status);
  const pending = /pending|refer/i.test(status);
  return {
    isApprover: pending,
    isRejection: pending,
    isReferBack: pending,
    isCompleteStep: false,
    isEdit: /draft|refer/i.test(status),
    isFinalApprover: evaluating,
    canExtendDeadline: /open|published/i.test(status),
    canRespondClarification: true,
    canEvaluate: evaluating,
    canCompleteEvaluation: evaluating,
    canSkipEvaluation: evaluating,
    canSelectProposal: evaluating,
    canAwardProposal: evaluating,
    canCancelRfp: !/award|cancel/i.test(status),
    canEscalate: evaluating,
    hasContractSubmission: /award/i.test(status),
  };
}
