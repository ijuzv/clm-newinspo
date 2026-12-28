import type { DevOpsPipelineStep } from './devops-pipeline.js';

export type RegistrationRequest = {
  id: string;
  organizationName: string;
  requestedSlug: string;
  domain: string;
  contactName: string;
  contactEmail: string;
  plan: string;
  requestedSeats: number;
  requestedStorageGb: number;
  industry: string;
  country: string;
  termsAccepted: boolean;
  termsAcceptedAt?: string;
  submittedAt: string;
  status: 'pending_review' | 'approved' | 'rejected' | 'changes_requested';
  assignedDevOps?: string;
};

export type ProvisioningJob = {
  id: string;
  organizationSlug: string;
  organizationName: string;
  stage: import('./devops-pipeline.js').ProvisioningStage;
  progressPct: number;
  requestedAt: string;
  updatedAt: string;
  assignee?: string;
  accepted: boolean;
  completedSteps: DevOpsPipelineStep[];
};

export type DeploymentLogEntry = {
  id: string;
  jobId: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  message: string;
};

export type DeploymentChecklistItem = {
  id: string;
  jobId: string;
  step: DevOpsPipelineStep;
  labelKey: string;
  done: boolean;
  optional?: boolean;
};

export type JobState = {
  job: ProvisioningJob;
  checklist: DeploymentChecklistItem[];
  logs: DeploymentLogEntry[];
};

export type ActivationCandidate = {
  organizationSlug: string;
  organizationName: string;
  plan: string;
  provisioningComplete: boolean;
  featuresSynced: boolean;
  activated: boolean;
  readySince?: string;
  activationStep?: 'ready' | 'syncing' | 'welcome' | 'active';
};

export type OnboardingSimulationState = {
  version: 1;
  registrations: RegistrationRequest[];
  jobStates: JobState[];
  activationCandidates: ActivationCandidate[];
  activatedSlugs: string[];
};

export type SubmitRegistrationInput = {
  organizationName: string;
  requestedSlug: string;
  domain: string;
  contactEmail: string;
  plan: string;
  contactName?: string;
  industry?: string;
  country?: string;
  requestedSeats?: number;
  requestedStorageGb?: number;
};
