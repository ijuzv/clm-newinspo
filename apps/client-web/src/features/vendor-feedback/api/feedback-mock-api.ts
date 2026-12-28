import { analyzeFeedback } from '../lib/analyze-feedback.js';
import type {
  CreateFeedbackRequestInput,
  InternalReviewer,
  PendingFeedbackPrompt,
  SubmitFeedbackInput,
  VendorFeedbackDashboard,
  VendorFeedbackEntry,
  VendorFeedbackRequest,
  VendorFeedbackVendor,
} from '../lib/types.js';

/** ponytail: in-memory mock; swap for client-api when feedback service ships */
let requests: VendorFeedbackRequest[] = structuredClone(seedRequests());
let entries: VendorFeedbackEntry[] = structuredClone(seedEntries());

const vendors: VendorFeedbackVendor[] = [
  { id: 'vnd_acme', name: 'Acme Facilities Ltd', code: 'ACME-FAC' },
  { id: 'vnd_nova', name: 'NovaCloud Systems', code: 'NOVA-CLD' },
  { id: 'vnd_green', name: 'GreenField Logistics', code: 'GRN-LOG' },
  { id: 'vnd_orion', name: 'Orion Legal Partners', code: 'ORION-LGL' },
];

const reviewers: InternalReviewer[] = [
  {
    id: 'rev_proc_1',
    name: 'Sarah Chen',
    email: 'sarah.chen@client.example',
    department: 'Procurement',
    jobTitle: 'Category Manager',
  },
  {
    id: 'rev_fin_1',
    name: 'James Okonkwo',
    email: 'james.okonkwo@client.example',
    department: 'Finance',
    jobTitle: 'AP Lead',
  },
  {
    id: 'rev_ops_1',
    name: 'Maria Lopez',
    email: 'maria.lopez@client.example',
    department: 'Operations',
    jobTitle: 'Site Director',
  },
  {
    id: 'rev_legal_1',
    name: 'David Park',
    email: 'david.park@client.example',
    department: 'Legal',
    jobTitle: 'Commercial Counsel',
  },
];

function delay<T>(value: T, ms = 90): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

function vendorName(id: string) {
  return vendors.find((v) => v.id === id)?.name ?? id;
}

function buildPulse(entriesList: VendorFeedbackEntry[]) {
  const pulse = {
    positive: 0,
    neutral: 0,
    negative: 0,
    needsReview: 0,
    overallPositivePercent: 0,
  };
  for (const e of entriesList) {
    if (e.sentiment === 'needs_review') pulse.needsReview += 1;
    else pulse[e.sentiment] += 1;
  }
  const total = entriesList.length || 1;
  pulse.overallPositivePercent = Math.round((pulse.positive / total) * 100);
  return pulse;
}

function dashboardPayload(): VendorFeedbackDashboard {
  return {
    requests: [...requests].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    ),
    entries: [...entries].sort((a, b) =>
      b.submittedAt.localeCompare(a.submittedAt),
    ),
    vendors,
    pulse: buildPulse(entries),
  };
}

function hasSubmitted(requestId: string, reviewerId: string) {
  return entries.some(
    (e) => e.requestId === requestId && e.reviewerId === reviewerId,
  );
}

/** Maps logged-in profile to a reviewer row (id or email). */
export function resolveReviewerKey(profileId: string, email: string) {
  const byEmail = reviewers.find(
    (r) => r.email.toLowerCase() === email.toLowerCase(),
  );
  if (byEmail) return byEmail.id;
  const byId = reviewers.find((r) => r.id === profileId);
  if (byId) return byId.id;
  return profileId;
}

export function listVendorFeedbackDashboard() {
  return delay(dashboardPayload());
}

export function listPendingPrompts(profileId: string, email: string) {
  const reviewerKey = resolveReviewerKey(profileId, email);
  const prompts: PendingFeedbackPrompt[] = [];

  for (const req of requests) {
    const assigned =
      req.reviewerIds.includes(reviewerKey) ||
      req.reviewerIds.includes('__current_user__');
    if (!assigned) continue;
    const effectiveId = req.reviewerIds.includes('__current_user__')
      ? reviewerKey
      : reviewerKey;
    if (hasSubmitted(req.id, effectiveId)) continue;
    prompts.push({
      requestId: req.id,
      title: req.title,
      vendorName: req.vendorName,
      contractReference: req.contractReference,
      clientOrganization: req.clientOrganization,
      dueDate: req.dueDate,
    });
  }

  return delay(prompts);
}

export function createFeedbackRequest(input: CreateFeedbackRequestInput) {
  const row: VendorFeedbackRequest = {
    id: `vfr_${Date.now()}`,
    clientOrganization: input.clientOrganization.trim(),
    vendorId: input.vendorId,
    vendorName: vendorName(input.vendorId),
    contractReference: input.contractReference.trim(),
    title: input.title.trim(),
    reviewerIds: [...input.reviewerIds],
    createdAt: new Date().toISOString(),
    dueDate: input.dueDate,
  };
  requests = [row, ...requests];
  return delay(row);
}

export function submitVendorFeedback(input: SubmitFeedbackInput) {
  const req = requests.find((r) => r.id === input.requestId);
  if (!req) return Promise.reject(new Error('Feedback request not found'));
  if (hasSubmitted(input.requestId, input.reviewerId)) {
    return Promise.reject(new Error('Feedback already submitted'));
  }

  const analysis = analyzeFeedback({
    overallSatisfaction: input.overallSatisfaction,
    vendorResponsiveness: input.vendorResponsiveness,
    areasOfConcern: input.areasOfConcern,
    comment: input.comment,
  });
  const entry: VendorFeedbackEntry = {
    id: `vfe_${Date.now()}`,
    requestId: req.id,
    clientOrganization: req.clientOrganization,
    vendorId: req.vendorId,
    vendorName: req.vendorName,
    contractReference: req.contractReference,
    reviewerId: input.reviewerId,
    reviewerName: input.reviewerName,
    reviewerDepartment: input.reviewerDepartment,
    overallSatisfaction: input.overallSatisfaction,
    vendorResponsiveness: input.vendorResponsiveness,
    areasOfConcern: input.areasOfConcern.trim(),
    comment: input.comment.trim(),
    submittedAt: new Date().toISOString(),
    ...analysis,
  };
  entries = [entry, ...entries];
  return delay(entry);
}

function seedRequests(): VendorFeedbackRequest[] {
  const due = new Date();
  due.setDate(due.getDate() + 7);
  return [
    {
      id: 'vfr_seed_open',
      clientOrganization: 'Northwind Holdings',
      vendorId: 'vnd_acme',
      vendorName: 'Acme Facilities Ltd',
      contractReference: 'CTR-2026-0142',
      title: 'Q2 vendor performance — Acme Facilities',
      reviewerIds: ['__current_user__', 'rev_fin_1'],
      createdAt: '2026-03-01T09:00:00.000Z',
      dueDate: due.toISOString().slice(0, 10),
    },
    {
      id: 'vfr_seed_closed',
      clientOrganization: 'Northwind Holdings',
      vendorId: 'vnd_nova',
      vendorName: 'NovaCloud Systems',
      contractReference: 'CTR-2026-0098',
      title: 'SaaS renewal readiness — NovaCloud',
      reviewerIds: ['rev_proc_1', 'rev_ops_1'],
      createdAt: '2026-02-10T11:30:00.000Z',
      dueDate: '2026-02-28',
    },
  ];
}

function seedEntries(): VendorFeedbackEntry[] {
  const mariaValues = {
    overallSatisfaction: 2,
    vendorResponsiveness: 2,
    areasOfConcern: 'delays, support, pricing',
    comment: 'Frequent delays on deliveries and slow support response times.',
  };
  const a1 = analyzeFeedback({
    overallSatisfaction: 4,
    vendorResponsiveness: 4,
    areasOfConcern: 'reporting, finance',
    comment:
      'NovaCloud has been responsive on tickets and integrations are stable. Reporting could be richer for finance.',
  });
  const a2 = analyzeFeedback(mariaValues);
  return [
    {
      id: 'vfe_seed_1',
      requestId: 'vfr_seed_closed',
      clientOrganization: 'Northwind Holdings',
      vendorId: 'vnd_nova',
      vendorName: 'NovaCloud Systems',
      contractReference: 'CTR-2026-0098',
      reviewerId: 'rev_proc_1',
      reviewerName: 'Sarah Chen',
      reviewerDepartment: 'Procurement',
      overallSatisfaction: 4,
      vendorResponsiveness: 4,
      areasOfConcern: 'reporting, finance',
      comment:
        'NovaCloud has been responsive on tickets and integrations are stable. Reporting could be richer for finance.',
      submittedAt: '2026-02-18T14:22:00.000Z',
      ...a1,
    },
    {
      id: 'vfe_seed_2',
      requestId: 'vfr_seed_closed',
      clientOrganization: 'Northwind Holdings',
      vendorId: 'vnd_nova',
      vendorName: 'NovaCloud Systems',
      contractReference: 'CTR-2026-0098',
      reviewerId: 'rev_ops_1',
      reviewerName: 'Maria Lopez',
      reviewerDepartment: 'Operations',
      ...mariaValues,
      submittedAt: '2026-02-19T08:05:00.000Z',
      ...a2,
      confidence: 0.91,
      sentiment: 'negative',
      category: 'Performance',
      rationale:
        'Analysis based on satisfaction, responsiveness (2/5), and feedback text.',
      keyPhrases: ['delays', 'support', 'pricing', 'frequent', 'deliveries'],
    },
  ];
}
