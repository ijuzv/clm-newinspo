import {
  DEVOPS_PIPELINE_STEPS,
  type DevOpsPipelineStep,
} from './devops-pipeline.js';
import type {
  ActivationCandidate,
  JobState,
  OnboardingSimulationState,
  RegistrationRequest,
} from './types.js';

function buildChecklist(
  jobId: string,
  completed: DevOpsPipelineStep[],
): JobState['checklist'] {
  return DEVOPS_PIPELINE_STEPS.map((step) => ({
    id: `${jobId}-${step}`,
    jobId,
    step,
    labelKey: `organizationOnboarding:pipelineSteps.${step}`,
    done: completed.includes(step),
    optional: step === 'smoke_test',
  }));
}

function initialJobs(): JobState[] {
  const pinnacleCompleted: DevOpsPipelineStep[] = [
    'accept',
    'infrastructure',
    'backend',
    'frontend',
    'secrets',
    'migration',
  ];
  const summitCompleted: DevOpsPipelineStep[] = [...DEVOPS_PIPELINE_STEPS];

  return [
    {
      job: {
        id: 'prov-101',
        organizationSlug: 'pinnacle',
        organizationName: 'Pinnacle Logistics',
        stage: 'seed',
        progressPct: 72,
        requestedAt: '2026-08-30T15:00:00.000Z',
        updatedAt: '2026-08-31T08:12:00.000Z',
        assignee: 'devops@clm.internal',
        accepted: true,
        completedSteps: pinnacleCompleted,
      },
      checklist: buildChecklist('prov-101', pinnacleCompleted),
      logs: [
        {
          id: 'log-1',
          jobId: 'prov-101',
          timestamp: '2026-08-31T08:12:00.000Z',
          level: 'info',
          message: 'Flyway migrate completed — 42 migrations applied',
        },
        {
          id: 'log-2',
          jobId: 'prov-101',
          timestamp: '2026-08-31T08:05:00.000Z',
          level: 'info',
          message: 'ECS service clm-client-pinnacle scaled to 2 tasks',
        },
        {
          id: 'log-3',
          jobId: 'prov-101',
          timestamp: '2026-08-31T07:58:00.000Z',
          level: 'warn',
          message: 'DNS propagation pending for pinnacle.example.com',
        },
      ],
    },
    {
      job: {
        id: 'prov-102',
        organizationSlug: 'harbor-health',
        organizationName: 'Harbor Health',
        stage: 'pending_queue',
        progressPct: 0,
        requestedAt: '2026-08-31T09:30:00.000Z',
        updatedAt: '2026-08-31T09:30:00.000Z',
        accepted: false,
        completedSteps: [],
      },
      checklist: buildChecklist('prov-102', []),
      logs: [],
    },
    {
      job: {
        id: 'prov-099',
        organizationSlug: 'summit-retail',
        organizationName: 'Summit Retail',
        stage: 'complete',
        progressPct: 100,
        requestedAt: '2026-08-25T17:00:00.000Z',
        updatedAt: '2026-08-26T11:20:00.000Z',
        assignee: 'devops@clm.internal',
        accepted: true,
        completedSteps: summitCompleted,
      },
      checklist: buildChecklist('prov-099', summitCompleted),
      logs: [
        {
          id: 'log-99',
          jobId: 'prov-099',
          timestamp: '2026-08-26T11:20:00.000Z',
          level: 'info',
          message: 'Provisioning marked complete — tenant ready for activation',
        },
      ],
    },
  ];
}

const REGISTRATION_REQUESTS: RegistrationRequest[] = [
  {
    id: 'reg-001',
    organizationName: 'Pinnacle Logistics',
    requestedSlug: 'pinnacle',
    domain: 'pinnacle.example.com',
    contactName: 'Jordan Lee',
    contactEmail: 'ops@pinnacle.example.com',
    plan: 'standard',
    requestedSeats: 50,
    requestedStorageGb: 100,
    industry: 'Logistics',
    country: 'United States',
    termsAccepted: true,
    termsAcceptedAt: '2026-08-30T14:20:00.000Z',
    submittedAt: '2026-08-30T14:22:00.000Z',
    status: 'pending_review',
  },
  {
    id: 'reg-002',
    organizationName: 'Harbor Health',
    requestedSlug: 'harbor-health',
    domain: 'harborhealth.example.com',
    contactName: 'Dr. Amira Hassan',
    contactEmail: 'it@harborhealth.example.com',
    plan: 'enterprise',
    requestedSeats: 250,
    requestedStorageGb: 500,
    industry: 'Healthcare',
    country: 'United Kingdom',
    termsAccepted: true,
    termsAcceptedAt: '2026-08-29T09:08:00.000Z',
    submittedAt: '2026-08-29T09:10:00.000Z',
    status: 'pending_review',
  },
  {
    id: 'reg-003',
    organizationName: 'Summit Retail',
    requestedSlug: 'summit-retail',
    domain: 'summit.example.com',
    contactName: 'Chris Morgan',
    contactEmail: 'admin@summit.example.com',
    plan: 'starter',
    requestedSeats: 10,
    requestedStorageGb: 20,
    industry: 'Retail',
    country: 'Canada',
    termsAccepted: true,
    termsAcceptedAt: '2026-08-25T16:43:00.000Z',
    submittedAt: '2026-08-25T16:45:00.000Z',
    status: 'approved',
    assignedDevOps: 'devops@clm.internal',
  },
];

const ACTIVATION_CANDIDATES: ActivationCandidate[] = [
  {
    organizationSlug: 'summit-retail',
    organizationName: 'Summit Retail',
    plan: 'starter',
    provisioningComplete: true,
    featuresSynced: true,
    activated: false,
    readySince: '2026-08-26T11:20:00.000Z',
    activationStep: 'ready',
  },
  {
    organizationSlug: 'northwind',
    organizationName: 'Northwind Traders',
    plan: 'standard',
    provisioningComplete: true,
    featuresSynced: true,
    activated: false,
    readySince: '2026-08-28T10:00:00.000Z',
    activationStep: 'ready',
  },
  {
    organizationSlug: 'pinnacle',
    organizationName: 'Pinnacle Logistics',
    plan: 'standard',
    provisioningComplete: false,
    featuresSynced: false,
    activated: false,
    activationStep: 'ready',
  },
  {
    organizationSlug: 'acme',
    organizationName: 'Acme Corporation',
    plan: 'enterprise',
    provisioningComplete: true,
    featuresSynced: true,
    activated: true,
    readySince: '2026-01-12T00:00:00.000Z',
    activationStep: 'active',
  },
];

/** ponytail: default JSON seed — persisted copy lives in localStorage after first mutation */
export function createDefaultSimulationState(): OnboardingSimulationState {
  return {
    version: 1,
    registrations: structuredClone(REGISTRATION_REQUESTS),
    jobStates: initialJobs(),
    activationCandidates: structuredClone(ACTIVATION_CANDIDATES),
    activatedSlugs: ['acme'],
  };
}
