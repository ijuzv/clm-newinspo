/** ponytail: frontend-only RFP lifecycle simulation; swap seed for API later */

export const SIM_ROLES = [
  'rfp_owner',
  'approver_1',
  'approver_2',
  'evaluator_1',
  'evaluator_2',
  'evaluator_3',
  'evaluator_4',
  'final_approver',
  'vendor',
] as const;

export const SIM_VENDOR_SELF_ID = 'v_self';
export const SIM_VENDOR_SELF_NAME = 'Nimbus Software';

export type SimRole = (typeof SIM_ROLES)[number];

export const SIM_TABS = [
  'overview',
  'evaluation',
  'final_approver',
] as const;

export type SimTab = (typeof SIM_TABS)[number];

export type SimRfpStatus =
  | 'draft'
  | 'pending_approval'
  | 'refer_back'
  | 'rejected'
  | 'published'
  | 'under_evaluation'
  | 'awarded';
export type SimApprovalStatus = 'pending' | 'approved' | 'rejected' | 'clarification';
export type SimApproverRole = 'approver_1' | 'approver_2';

export type SimRecommendation =
  | 'recommend'
  | 'do_not_recommend'
  | 'no_recommendation';

export type SimInvitationStatus = 'not_invited' | 'responded' | 'declined';
export type SimVendorRowStatus =
  | 'not_invited'
  | 'viewed'
  | 'declined'
  | 'submitted'
  | 'selected'
  | 'not_selected';
export type SimProposalStatus = 'submitted' | 'none' | 'selected' | 'not_selected';
export type SimClarificationStatus = 'open' | 'closed';
export type SimClarificationDirection =
  | 'vendor_to_owner'
  | 'owner_to_vendor'
  | 'evaluator_to_vendor';

export type SimCriterion = {
  id: string;
  label: string;
  weight: number;
};

export type SimVendor = {
  id: string;
  name: string;
  proposalNumber: string;
  invitationStatus: SimInvitationStatus;
  proposalStatus: SimProposalStatus;
  amount: number | null;
  submittedAt: string | null;
};

export type SimClarification = {
  id: string;
  vendorId: string;
  subject: string;
  question: string;
  askedAt: string;
  askedBy: string;
  direction: SimClarificationDirection;
  response: string | null;
  respondedAt: string | null;
  status: SimClarificationStatus;
  attachmentName?: string | null;
};

export type SimScores = Record<string, number | null>;

export type SimEvaluation = {
  scores: SimScores;
  recommendation: SimRecommendation | null;
  comments: string;
};

export type SimEvaluatorProgress = {
  completed: boolean;
  completedAt: string | null;
  referredBack: boolean;
};

export type SimActivity = {
  id: string;
  title: string;
  at: string;
  actor: string;
  note?: string;
  /** When set, only that vendor (and not other roles) sees this event. */
  vendorId?: string;
};

export type RfpLifecycleState = {
  rfpStatus: SimRfpStatus;
  approvals: Record<SimApproverRole, SimApprovalStatus>;
  vendors: SimVendor[];
  /** Isolated vendor-role identity so owner/evaluator mock data stays unchanged. */
  vendorSelf: SimVendor;
  clarifications: SimClarification[];
  criteria: SimCriterion[];
  evaluations: Record<SimRole, Record<string, SimEvaluation>>;
  progress: Record<SimRole, SimEvaluatorProgress>;
  selectedVendorId: string | null;
  awardJustification: string;
  activity: SimActivity[];
};

export const EVALUATOR_ROLES: SimRole[] = [
  'evaluator_1',
  'evaluator_2',
  'evaluator_3',
  'evaluator_4',
];

export const SIM_CRITERIA: SimCriterion[] = [
  { id: 'technical', label: 'Technical Capability', weight: 30 },
  { id: 'commercial', label: 'Commercial', weight: 30 },
  { id: 'experience', label: 'Experience', weight: 20 },
  { id: 'approach', label: 'Project Approach', weight: 10 },
  { id: 'support', label: 'Support & Maintenance', weight: 10 },
];

const TABS_BY_ROLE: Record<SimRole, SimTab[]> = {
  rfp_owner: ['overview', 'evaluation'],
  approver_1: ['overview'],
  approver_2: ['overview'],
  evaluator_1: ['overview', 'evaluation'],
  evaluator_2: ['overview', 'evaluation'],
  evaluator_3: ['overview', 'evaluation'],
  evaluator_4: ['overview', 'evaluation'],
  final_approver: ['overview', 'evaluation', 'final_approver'],
  vendor: ['overview'],
};

function scores(values: [number, number, number, number, number]): SimScores {
  const [technical, commercial, experience, approach, support] = values;
  return { technical, commercial, experience, approach, support };
}

function emptyScores(): SimScores {
  return {
    technical: null,
    commercial: null,
    experience: null,
    approach: null,
    support: null,
  };
}

function evalRow(
  values: [number, number, number, number, number] | null,
  recommendation: SimRecommendation,
  comments: string,
): SimEvaluation {
  return {
    scores: values ? scores(values) : emptyScores(),
    recommendation,
    comments,
  };
}

function evaluatorMap(
  rows: Record<string, SimEvaluation>,
): Record<string, SimEvaluation> {
  return rows;
}

function emptyProgress(): Record<SimRole, SimEvaluatorProgress> {
  return Object.fromEntries(
    SIM_ROLES.map((role) => [role, { completed: false, completedAt: null, referredBack: false }]),
  ) as Record<SimRole, SimEvaluatorProgress>;
}

function emptyEvaluations(): Record<SimRole, Record<string, SimEvaluation>> {
  return Object.fromEntries(SIM_ROLES.map((role) => [role, {}])) as Record<
    SimRole,
    Record<string, SimEvaluation>
  >;
}

const DEMO_SUBMITTED_VENDORS: SimVendor[] = [
  {
    id: 'v_tech',
    name: 'Tech Solutions',
    proposalNumber: 'PROP-2026-001',
    invitationStatus: 'responded',
    proposalStatus: 'submitted',
    amount: 95000,
    submittedAt: '2026-08-10',
  },
  {
    id: 'v_cloud',
    name: 'CloudSoft Technologies',
    proposalNumber: 'PROP-2026-002',
    invitationStatus: 'responded',
    proposalStatus: 'submitted',
    amount: 88000,
    submittedAt: '2026-08-12',
  },
  {
    id: 'v_digital',
    name: 'DigitalWorks',
    proposalNumber: 'PROP-2026-003',
    invitationStatus: 'responded',
    proposalStatus: 'submitted',
    amount: 92000,
    submittedAt: '2026-08-11',
  },
  {
    id: 'v_enterprise',
    name: 'Enterprise Systems',
    proposalNumber: 'PROP-2026-004',
    invitationStatus: 'declined',
    proposalStatus: 'submitted',
    amount: 85000,
    submittedAt: '2026-08-13',
  },
];

function notInvitedVendors(): SimVendor[] {
  return DEMO_SUBMITTED_VENDORS.map((vendor) => ({
    ...vendor,
    invitationStatus: 'not_invited',
    proposalStatus: 'none',
    amount: null,
    submittedAt: null,
  }));
}

const EVALUATION_PRESETS: Record<string, Record<string, SimEvaluation>> = {
  evaluator_1: evaluatorMap({
    v_tech: evalRow([90, 88, 84, 86, 82], 'recommend', 'Strong technical fit.'),
    v_cloud: evalRow([95, 95, 85, 90, 90], 'recommend', 'Best overall proposal.'),
    v_digital: evalRow([78, 76, 74, 76, 74], 'do_not_recommend', 'Weaker delivery plan.'),
    v_enterprise: evalRow(null, 'no_recommendation', 'Limited visibility into this response.'),
  }),
  evaluator_2: evaluatorMap({
    v_tech: evalRow([86, 84, 82, 81, 80], 'do_not_recommend', 'Commercials are high for the scope.'),
    v_cloud: evalRow([96, 94, 92, 94, 92], 'recommend', 'Clear implementation approach.'),
    v_digital: evalRow([84, 84, 80, 80, 76], 'recommend', 'Acceptable alternative.'),
    v_enterprise: evalRow([80, 78, 76, 78, 76], 'do_not_recommend', 'Does not meet support needs.'),
  }),
  evaluator_3: evaluatorMap({
    v_tech: evalRow(null, 'no_recommendation', 'I do not have sufficient knowledge to evaluate these proposals.'),
    v_cloud: evalRow(null, 'no_recommendation', 'I do not have sufficient knowledge to evaluate these proposals.'),
    v_digital: evalRow(null, 'no_recommendation', 'I do not have sufficient knowledge to evaluate these proposals.'),
    v_enterprise: evalRow(null, 'no_recommendation', 'I do not have sufficient knowledge to evaluate these proposals.'),
  }),
  evaluator_4: evaluatorMap({
    v_tech: evalRow([88, 86, 84, 86, 84], 'recommend', 'Reliable partner profile.'),
    v_cloud: evalRow([94, 92, 87, 90, 88], 'recommend', 'Strong support model.'),
    v_digital: evalRow([78, 78, 74, 76, 74], 'do_not_recommend', 'Gaps in technical evidence.'),
    v_enterprise: evalRow([76, 76, 74, 74, 72], 'do_not_recommend', 'Incomplete compliance answers.'),
  }),
};

const DEMO_CLARIFICATIONS: SimClarification[] = [
  {
    id: 'c1',
    vendorId: 'v_tech',
    subject: 'Payment milestones',
    question: 'Can the payment schedule be split into three implementation milestones?',
    askedAt: '2026-08-11',
    askedBy: 'Tech Solutions',
    direction: 'vendor_to_owner',
    response: 'Yes. Milestone billing is acceptable if tied to UAT sign-off.',
    respondedAt: '2026-08-12',
    status: 'closed',
  },
  {
    id: 'c2',
    vendorId: 'v_cloud',
    subject: 'Azure AD SSO',
    question: 'Does the CRM need to support Azure AD SSO?',
    askedAt: '2026-08-13',
    askedBy: 'Evaluator 1',
    direction: 'evaluator_to_vendor',
    response: 'Yes, Azure AD SSO is supported.',
    respondedAt: '2026-08-14',
    status: 'closed',
  },
  {
    id: 'c3',
    vendorId: 'v_cloud',
    subject: 'Data residency',
    question: 'Can production data remain in the UAE region?',
    askedAt: '2026-08-14',
    askedBy: 'Evaluator 1',
    direction: 'evaluator_to_vendor',
    response: null,
    respondedAt: null,
    status: 'open',
  },
  {
    id: 'c4',
    vendorId: 'v_cloud',
    subject: 'Sandbox access',
    question: 'Please share a sandbox URL for evaluator walkthrough.',
    askedAt: '2026-08-15',
    askedBy: 'Mohan',
    direction: 'owner_to_vendor',
    response: null,
    respondedAt: null,
    status: 'open',
  },
];

const SEED: RfpLifecycleState = {
  rfpStatus: 'draft',
  approvals: { approver_1: 'pending', approver_2: 'pending' },
  vendors: notInvitedVendors(),
  vendorSelf: {
    id: SIM_VENDOR_SELF_ID,
    name: SIM_VENDOR_SELF_NAME,
    proposalNumber: 'PROP-2026-005',
    invitationStatus: 'not_invited',
    proposalStatus: 'none',
    amount: null,
    submittedAt: null,
  },
  clarifications: [],
  criteria: SIM_CRITERIA,
  evaluations: emptyEvaluations(),
  progress: emptyProgress(),
  selectedVendorId: null,
  awardJustification: '',
  activity: [
    { id: 'a0', title: 'RFP Created', at: '2026-08-01', actor: 'Mohan' },
  ],
};

export const OVERVIEW_FALLBACK: Record<string, string> = {
  rfp_name: 'Enterprise CRM Implementation',
  rfp_category: 'IT & Software',
  department: 'IT',
  requestor_name: 'Mohan',
  requestor_email: 'mohan@example.com',
  description: 'Replace the current CRM with a cloud platform covering sales, service, and partner management.',
  scope_of_work: 'Implement CRM for 400 users, migrate 8 years of history, and train departmental champions.',
  business_requirements: 'Lead-to-cash, case management, partner portal, and executive dashboards.',
  technical_requirements: 'SSO, REST APIs, sandbox, 99.9% availability, UAE data residency.',
  expected_deliverables: 'Configured CRM, data migration, integrations, training, hypercare.',
  required_services: 'Implementation, data migration, integration, training, and 12-month support.',
  expected_outcomes: 'Single customer view, shorter sales cycle, and measurable service SLAs.',
  implementation_requirements: 'Phased rollout: foundation, sales, service, partner portal.',
  support_requirements: 'Business-hours support with 4-hour severity-1 response.',
  submission_start_date: '2026-08-01',
  submission_deadline: '2026-08-15',
  evaluation_start_date: '2026-08-16',
  expected_award_date: '2026-08-20',
  minimum_budget: '80000',
  maximum_budget: '120000',
  currency: 'USD',
  payment_terms: 'Milestone based',
  payment_schedule: '30% kickoff, 40% UAT, 30% go-live.',
  rfp_document: 'RFP Document.pdf',
  scope_of_work_document: 'Scope of Work.pdf',
  technical_specification: 'Technical Specification.pdf',
  terms_conditions: 'Terms & Conditions.pdf',
  supporting_documents: 'Supporting Documents.zip',
};

export const OVERVIEW_SECTIONS: { id: string; titleKey: string; keys: string[] }[] = [
  {
    id: 'basic',
    titleKey: 'sim.sections.basic',
    keys: [
      'rfp_name',
      'rfp_category',
      'department',
      'requestor_name',
      'requestor_email',
      'description',
    ],
  },
  {
    id: 'requirements',
    titleKey: 'sim.sections.requirements',
    keys: [
      'scope_of_work',
      'business_requirements',
      'technical_requirements',
      'expected_deliverables',
      'required_services',
      'expected_outcomes',
      'implementation_requirements',
      'support_requirements',
    ],
  },
  {
    id: 'timeline',
    titleKey: 'sim.sections.timeline',
    keys: [
      'submission_start_date',
      'submission_deadline',
      'vendor_question_deadline',
      'expected_award_date',
    ],
  },
  {
    id: 'budget',
    titleKey: 'sim.sections.budget',
    keys: [
      'minimum_budget',
      'maximum_budget',
      'currency',
      'payment_terms',
      'payment_schedule',
    ],
  },
  {
    id: 'criteria',
    titleKey: 'sim.sections.criteria',
    keys: ['evaluation_criteria'],
  },
  {
    id: 'documents',
    titleKey: 'sim.sections.documents',
    keys: [
      'rfp_document',
      'scope_of_work_document',
      'technical_specification',
      'terms_conditions',
      'supporting_documents',
    ],
  },
];

const WIDE_KEYS = new Set([
  'description',
  'scope_of_work',
  'business_requirements',
  'technical_requirements',
  'expected_deliverables',
  'required_services',
  'expected_outcomes',
  'implementation_requirements',
  'support_requirements',
  'payment_schedule',
  'evaluation_criteria',
  'rfp_document',
  'scope_of_work_document',
  'technical_specification',
  'terms_conditions',
  'supporting_documents',
]);

export function isWideOverviewKey(key: string): boolean {
  return WIDE_KEYS.has(key);
}

export function createLifecycleState(): RfpLifecycleState {
  return structuredClone(SEED);
}

export function tabsForRole(role: SimRole): SimTab[] {
  return TABS_BY_ROLE[role];
}

export function isVendorRole(role: SimRole): boolean {
  return role === 'vendor';
}

export function isEvaluatorRole(role: SimRole): boolean {
  return EVALUATOR_ROLES.includes(role);
}

export function weightedScore(score: number | null | undefined, weight: number): number | null {
  if (score == null || Number.isNaN(score)) return null;
  return Math.round(score * weight) / 100;
}

export function totalScore(row: SimEvaluation | undefined, criteria = SIM_CRITERIA): number | null {
  if (!row) return null;
  let sum = 0;
  let any = false;
  for (const criterion of criteria) {
    const weighted = weightedScore(row.scores[criterion.id], criterion.weight);
    if (weighted == null) continue;
    any = true;
    sum += weighted;
  }
  return any ? Math.round(sum * 10) / 10 : null;
}

export function hasReviewedProposal(row: SimEvaluation | undefined): boolean {
  return row?.recommendation != null;
}

export function requiredVendorIds(state: RfpLifecycleState): string[] {
  return state.vendors.filter((vendor) => vendor.amount != null).map((vendor) => vendor.id);
}

export function reviewedCount(state: RfpLifecycleState, role: SimRole): number {
  const required = requiredVendorIds(state);
  const rows = state.evaluations[role] ?? {};
  return required.filter((id) => hasReviewedProposal(rows[id])).length;
}

export function canCompleteEvaluation(state: RfpLifecycleState, role: SimRole): boolean {
  if (!isEvaluatorRole(role)) return false;
  if (state.progress[role]?.completed && !state.progress[role]?.referredBack) return false;
  const required = requiredVendorIds(state);
  return required.length > 0 && required.every((id) => hasReviewedProposal(state.evaluations[role]?.[id]));
}

export function completedEvaluatorCount(state: RfpLifecycleState): number {
  return EVALUATOR_ROLES.filter((role) => state.progress[role]?.completed).length;
}

export function allEvaluatorsCompleted(state: RfpLifecycleState): boolean {
  return completedEvaluatorCount(state) === EVALUATOR_ROLES.length;
}

export function averageScore(state: RfpLifecycleState, vendorId: string): number | null {
  const values = EVALUATOR_ROLES.map((role) => totalScore(state.evaluations[role]?.[vendorId])).filter(
    (value): value is number => value != null,
  );
  if (!values.length) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

export function recommendationCount(state: RfpLifecycleState, vendorId: string): {
  count: number;
  total: number;
  names: SimRole[];
} {
  const names = EVALUATOR_ROLES.filter(
    (role) => state.evaluations[role]?.[vendorId]?.recommendation === 'recommend',
  );
  return { count: names.length, total: EVALUATOR_ROLES.length, names };
}

export function vendorRowStatus(vendor: SimVendor): SimVendorRowStatus {
  if (vendor.invitationStatus === 'not_invited') return 'not_invited';
  if (vendor.invitationStatus === 'declined') return 'declined';
  if (vendor.proposalStatus === 'selected') return 'selected';
  if (vendor.proposalStatus === 'not_selected') return 'not_selected';
  if (vendor.proposalStatus === 'submitted') return 'submitted';
  return 'viewed';
}

export function clarificationSummary(items: SimClarification[]): { open: number; closed: number } {
  return {
    open: items.filter((item) => item.status === 'open').length,
    closed: items.filter((item) => item.status === 'closed').length,
  };
}

export function upsertEvaluation(
  state: RfpLifecycleState,
  role: SimRole,
  vendorId: string,
  patch: Partial<SimEvaluation>,
): RfpLifecycleState {
  const current = state.evaluations[role]?.[vendorId] ?? {
    scores: emptyScores(),
    recommendation: null,
    comments: '',
  };
  return {
    ...state,
    evaluations: {
      ...state.evaluations,
      [role]: {
        ...state.evaluations[role],
        [vendorId]: {
          ...current,
          ...patch,
          scores: patch.scores ? { ...current.scores, ...patch.scores } : current.scores,
        },
      },
    },
  };
}

export function completeEvaluation(state: RfpLifecycleState, role: SimRole, at: string): RfpLifecycleState {
  if (!canCompleteEvaluation(state, role)) return state;
  const label = roleLabel(role);
  const note =
    role === 'evaluator_3' ? 'No Recommendation' : undefined;
  return {
    ...state,
    progress: {
      ...state.progress,
      [role]: { completed: true, completedAt: at, referredBack: false },
    },
    activity: [
      ...state.activity,
      {
        id: `complete_${role}_${at}`,
        title: `${label} Completed`,
        at,
        actor: label,
        note,
      },
    ],
  };
}

export function referBackEvaluation(state: RfpLifecycleState, role: SimRole, at: string): RfpLifecycleState {
  if (!isEvaluatorRole(role)) return state;
  const label = roleLabel(role);
  return {
    ...state,
    progress: {
      ...state.progress,
      [role]: { completed: false, completedAt: null, referredBack: true },
    },
    activity: [
      ...state.activity,
      {
        id: `refer_${role}_${at}`,
        title: `${label} Referred Back`,
        at,
        actor: label,
      },
    ],
  };
}

export function respondToClarification(
  state: RfpLifecycleState,
  clarificationId: string,
  response: string,
  at: string,
  actor: string,
): RfpLifecycleState {
  const text = response.trim();
  if (!text) return state;
  return {
    ...state,
    clarifications: state.clarifications.map((item) =>
      item.id === clarificationId
        ? { ...item, response: text, respondedAt: at, status: 'closed' as const }
        : item,
    ),
    activity: [
      ...state.activity,
      {
        id: `clarify_${clarificationId}_${at}`,
        title: 'Clarification Responded',
        at,
        actor,
      },
    ],
  };
}

export function selectVendor(state: RfpLifecycleState, vendorId: string): RfpLifecycleState {
  if (!allEvaluatorsCompleted(state) || state.rfpStatus === 'awarded') return state;
  return { ...state, selectedVendorId: vendorId };
}

export function awardSelectedVendor(
  state: RfpLifecycleState,
  justification: string,
  at: string,
  actor: string,
): RfpLifecycleState {
  if (!state.selectedVendorId || !allEvaluatorsCompleted(state) || state.rfpStatus === 'awarded') {
    return state;
  }
  const selected = state.vendors.find((vendor) => vendor.id === state.selectedVendorId);
  return {
    ...state,
    rfpStatus: 'awarded',
    awardJustification: justification.trim(),
    vendors: state.vendors.map((vendor) => ({
      ...vendor,
      proposalStatus: vendor.id === state.selectedVendorId ? 'selected' : 'not_selected',
    })),
    activity: [
      ...state.activity,
      {
        id: `award_${at}`,
        title: 'Final Award',
        at,
        actor,
        note: selected?.name,
      },
    ],
  };
}

export function isoDate(value = new Date()): string {
  return value.toISOString().slice(0, 10);
}

export function roleLabel(role: SimRole): string {
  switch (role) {
    case 'rfp_owner':
      return 'RFP Owner';
    case 'final_approver':
      return 'Final Approver';
    case 'evaluator_1':
      return 'Evaluator 1';
    case 'evaluator_2':
      return 'Evaluator 2';
    case 'evaluator_3':
      return 'Evaluator 3';
    case 'evaluator_4':
      return 'Evaluator 4';
    case 'approver_1':
      return 'Approver 1';
    case 'approver_2':
      return 'Approver 2';
    case 'vendor':
      return 'Vendor';
    default:
      return role;
  }
}

export function activityForRole(items: SimActivity[], role: SimRole): SimActivity[] {
  if (role === 'vendor') {
    return items.filter((item) => item.vendorId === SIM_VENDOR_SELF_ID);
  }
  return items.filter((item) => item.vendorId !== SIM_VENDOR_SELF_ID);
}

export function vendorOwnClarifications(state: RfpLifecycleState): SimClarification[] {
  return state.clarifications.filter(
    (item) =>
      item.vendorId === SIM_VENDOR_SELF_ID &&
      item.direction !== 'evaluator_to_vendor',
  );
}

export function submitVendorProposal(state: RfpLifecycleState, at: string): RfpLifecycleState {
  if (state.vendorSelf.invitationStatus === 'not_invited') return state;
  if (state.vendorSelf.proposalStatus === 'submitted') return state;
  return {
    ...state,
    vendorSelf: {
      ...state.vendorSelf,
      proposalStatus: 'submitted',
      submittedAt: at,
    },
    activity: [
      ...state.activity,
      {
        id: `v_submit_${at}`,
        title: 'Proposal Submitted',
        at,
        actor: state.vendorSelf.name,
        vendorId: SIM_VENDOR_SELF_ID,
      },
    ],
  };
}

export function raiseVendorClarification(
  state: RfpLifecycleState,
  input: { subject: string; question: string; attachmentName?: string | null },
  at: string,
): RfpLifecycleState {
  const subject = input.subject.trim();
  const question = input.question.trim();
  if (!subject || !question) return state;
  const id = `c_self_${at}_${state.clarifications.length}`;
  return {
    ...state,
    clarifications: [
      ...state.clarifications,
      {
        id,
        vendorId: SIM_VENDOR_SELF_ID,
        subject,
        question,
        askedAt: at,
        askedBy: state.vendorSelf.name,
        direction: 'vendor_to_owner',
        response: null,
        respondedAt: null,
        status: 'open',
        attachmentName: input.attachmentName?.trim() || null,
      },
    ],
    activity: [
      ...state.activity,
      {
        id: `v_clarify_${id}`,
        title: 'Clarification Raised',
        at,
        actor: state.vendorSelf.name,
        vendorId: SIM_VENDOR_SELF_ID,
      },
    ],
  };
}

export function raiseEvaluatorClarification(
  state: RfpLifecycleState,
  vendorId: string,
  role: SimRole,
  input: { subject: string; question: string; attachmentName?: string | null },
  at: string,
): RfpLifecycleState {
  const subject = input.subject.trim();
  const question = input.question.trim();
  if (!subject || !question || !vendorId) return state;
  const id = `c_eval_${vendorId}_${at}_${state.clarifications.length}`;
  const actor = roleLabel(role);
  return {
    ...state,
    clarifications: [
      ...state.clarifications,
      {
        id,
        vendorId,
        subject,
        question,
        askedAt: at,
        askedBy: actor,
        direction: 'evaluator_to_vendor',
        response: null,
        respondedAt: null,
        status: 'open',
        attachmentName: input.attachmentName?.trim() || null,
      },
    ],
    activity: [
      ...state.activity,
      {
        id: `e_clarify_${id}`,
        title: 'Clarification Requested',
        at,
        actor,
      },
    ],
  };
}

export function isoDateTime(value = new Date()): string {
  return value.toISOString();
}

export function resetLifecycleState(): RfpLifecycleState {
  return createLifecycleState();
}

export function submitRfpForApproval(state: RfpLifecycleState, at: string): RfpLifecycleState {
  if (state.rfpStatus !== 'draft' && state.rfpStatus !== 'refer_back') return state;
  return {
    ...state,
    rfpStatus: 'pending_approval',
    approvals: { approver_1: 'pending', approver_2: 'pending' },
    activity: [
      ...state.activity,
      { id: `submit_${at}`, title: 'RFP Submitted', at, actor: 'Mohan' },
    ],
  };
}

export function approveRfp(state: RfpLifecycleState, role: SimRole, at: string): RfpLifecycleState {
  if (state.rfpStatus !== 'pending_approval') return state;
  if (role !== 'approver_1' && role !== 'approver_2') return state;
  if (role === 'approver_1' && state.approvals.approver_1 === 'approved') return state;
  if (role === 'approver_2' && state.approvals.approver_1 !== 'approved') return state;
  if (role === 'approver_2' && state.approvals.approver_2 === 'approved') return state;
  const approvals = { ...state.approvals, [role]: 'approved' as const };
  const published = approvals.approver_1 === 'approved' && approvals.approver_2 === 'approved';
  return {
    ...state,
    approvals,
    rfpStatus: published ? 'published' : 'pending_approval',
    activity: [
      ...state.activity,
      {
        id: `approve_${role}_${at}`,
        title: published ? 'RFP Published' : `${roleLabel(role)} Approved`,
        at,
        actor: roleLabel(role),
      },
    ],
  };
}

export function rejectRfp(state: RfpLifecycleState, role: SimRole, at: string): RfpLifecycleState {
  if (state.rfpStatus !== 'pending_approval') return state;
  if (role !== 'approver_1' && role !== 'approver_2') return state;
  if (state.approvals[role] !== 'pending') return state;
  if (role === 'approver_2' && state.approvals.approver_1 !== 'approved') return state;
  return {
    ...state,
    approvals: { ...state.approvals, [role]: 'rejected' },
    rfpStatus: 'rejected',
    activity: [
      ...state.activity,
      {
        id: `reject_${role}_${at}`,
        title: 'RFP Rejected',
        at,
        actor: roleLabel(role),
      },
    ],
  };
}

export function requestRfpClarification(
  state: RfpLifecycleState,
  role: SimRole,
  at: string,
): RfpLifecycleState {
  if (state.rfpStatus !== 'pending_approval') return state;
  if (role !== 'approver_1' && role !== 'approver_2') return state;
  if (state.approvals[role] !== 'pending') return state;
  if (role === 'approver_2' && state.approvals.approver_1 !== 'approved') return state;
  return {
    ...state,
    approvals: { ...state.approvals, [role]: 'clarification' },
    rfpStatus: 'refer_back',
    activity: [
      ...state.activity,
      {
        id: `clarify_${role}_${at}`,
        title: 'Clarification Requested',
        at,
        actor: roleLabel(role),
      },
    ],
  };
}

export function inviteVendors(state: RfpLifecycleState, at: string): RfpLifecycleState {
  if (state.rfpStatus !== 'published') return state;
  if (state.vendors.some((vendor) => vendor.invitationStatus !== 'not_invited')) return state;
  return {
    ...state,
    vendors: DEMO_SUBMITTED_VENDORS.map((vendor) => ({
      ...vendor,
      proposalStatus: vendor.invitationStatus === 'declined' ? 'none' : 'none',
      amount: null,
      submittedAt: null,
    })),
    vendorSelf: {
      ...state.vendorSelf,
      invitationStatus: 'responded',
      proposalStatus: 'none',
      submittedAt: null,
    },
    activity: [
      ...state.activity,
      { id: `invite_${at}`, title: 'Vendor Invited', at, actor: 'Mohan' },
      {
        id: `invite_self_${at}`,
        title: 'Invitation Received',
        at,
        actor: 'Mohan',
        vendorId: SIM_VENDOR_SELF_ID,
      },
    ],
  };
}

export type SimWorkflowStepStatus = 'completed' | 'current' | 'pending' | 'rejected';

export type SimWorkflowStep = {
  id: string;
  labelKey: string;
  status: SimWorkflowStepStatus;
};

export function vendorsInvited(state: RfpLifecycleState): boolean {
  return state.vendors.some((vendor) => vendor.invitationStatus !== 'not_invited');
}

export function simActionFlags(state: RfpLifecycleState, role: SimRole) {
  const invited = vendorsInvited(state);
  return {
    canSubmit:
      role === 'rfp_owner' &&
      (state.rfpStatus === 'draft' || state.rfpStatus === 'refer_back'),
    canAct:
      (role === 'approver_1' || role === 'approver_2') &&
      state.rfpStatus === 'pending_approval' &&
      state.approvals[role] === 'pending' &&
      (role === 'approver_1' || state.approvals.approver_1 === 'approved'),
    canInvite: role === 'rfp_owner' && state.rfpStatus === 'published' && !invited,
    canStartEval:
      role === 'rfp_owner' &&
      state.rfpStatus === 'published' &&
      state.vendorSelf.proposalStatus === 'submitted',
  };
}

const WORKFLOW_STEP_IDS = [
  'owner',
  'approver_1',
  'approver_2',
  'invitation',
  'evaluation',
  'award',
] as const;

export function simWorkflowSteps(state: RfpLifecycleState): SimWorkflowStep[] {
  const invited = vendorsInvited(state);
  const currentId: (typeof WORKFLOW_STEP_IDS)[number] =
    state.rfpStatus === 'rejected'
      ? state.approvals.approver_2 === 'rejected'
        ? 'approver_2'
        : 'approver_1'
      : state.rfpStatus === 'draft' || state.rfpStatus === 'refer_back'
        ? 'owner'
        : state.rfpStatus === 'pending_approval'
          ? state.approvals.approver_1 === 'approved'
            ? 'approver_2'
            : 'approver_1'
          : state.rfpStatus === 'published' && !invited
            ? 'invitation'
            : state.rfpStatus === 'awarded'
              ? 'award'
              : 'evaluation';
  const currentIndex = WORKFLOW_STEP_IDS.indexOf(currentId);

  return WORKFLOW_STEP_IDS.map((id, index) => {
    const status: SimWorkflowStepStatus =
      state.rfpStatus === 'awarded'
        ? 'completed'
        : id === currentId && state.rfpStatus === 'rejected'
          ? 'rejected'
          : index < currentIndex
            ? 'completed'
            : id === currentId
              ? 'current'
              : 'pending';
    return { id, labelKey: `sim.workflow.step.${id}`, status };
  });
}

export function startEvaluation(state: RfpLifecycleState, at: string): RfpLifecycleState {
  if (state.rfpStatus !== 'published') return state;
  if (state.vendorSelf.proposalStatus !== 'submitted') return state;
  return {
    ...state,
    rfpStatus: 'under_evaluation',
    vendors: structuredClone(DEMO_SUBMITTED_VENDORS),
    clarifications: [
      ...state.clarifications.filter((item) => item.vendorId === SIM_VENDOR_SELF_ID),
      ...structuredClone(DEMO_CLARIFICATIONS),
    ],
    evaluations: {
      ...state.evaluations,
      ...structuredClone(EVALUATION_PRESETS),
    },
    activity: [
      ...state.activity,
      { id: `eval_${at}`, title: 'Under Evaluation', at, actor: 'Mohan' },
    ],
  };
}
