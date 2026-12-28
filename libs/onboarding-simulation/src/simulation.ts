import {
  DEVOPS_PIPELINE_STEPS,
  type DevOpsPipelineStep,
  progressForStep,
  stageForStep,
} from './devops-pipeline.js';
import {
  consumeHandoffRegistration,
  loadSimulationState,
  publishHandoffRegistration,
  saveSimulationState,
} from './store.js';
import type {
  JobState,
  OnboardingSimulationState,
  ProvisioningJob,
  RegistrationRequest,
  SubmitRegistrationInput,
} from './types.js';

export type {
  ActivationCandidate,
  DeploymentChecklistItem,
  DeploymentLogEntry,
  JobState,
  OnboardingSimulationState,
  ProvisioningJob,
  RegistrationRequest,
  SubmitRegistrationInput,
} from './types.js';

export {
  DEVOPS_PIPELINE_STEPS,
  type DevOpsPipelineStep,
  type ProvisioningStage,
  nextRunnableStep,
  progressForStep,
  stageForStep,
} from './devops-pipeline.js';

export {
  consumeHandoffRegistration,
  loadSimulationState,
  resetSimulationState,
  saveSimulationState,
} from './store.js';

const DEVOPS_ASSIGNEES = ['devops@clm.internal', 'platform@clm.internal'];

const PLAN_DEFAULTS: Record<string, { seats: number; storageGb: number }> = {
  starter: { seats: 10, storageGb: 20 },
  standard: { seats: 50, storageGb: 100 },
  enterprise: { seats: 250, storageGb: 500 },
};

function delay<T>(value: T, ms = 60): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

function nowIso() {
  return new Date().toISOString();
}

function withPersist<T>(mutator: (state: OnboardingSimulationState) => T): T {
  const state = loadSimulationState();
  const result = mutator(state);
  saveSimulationState(state);
  return result;
}

function findJobState(state: OnboardingSimulationState, jobId: string) {
  return state.jobStates.find((s) => s.job.id === jobId);
}

function buildChecklist(jobId: string, completed: DevOpsPipelineStep[]) {
  return DEVOPS_PIPELINE_STEPS.map((step) => ({
    id: `${jobId}-${step}`,
    jobId,
    step,
    labelKey: `organizationOnboarding:pipelineSteps.${step}`,
    done: completed.includes(step),
    optional: step === 'smoke_test',
  }));
}

function pushLog(
  state: OnboardingSimulationState,
  jobId: string,
  level: 'info' | 'warn' | 'error',
  message: string,
) {
  const jobState = findJobState(state, jobId);
  if (!jobState) return;
  jobState.logs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    jobId,
    timestamp: nowIso(),
    level,
    message,
  });
}

function syncJobProgress(jobState: JobState) {
  const { job } = jobState;
  const lastDone = [...job.completedSteps].reverse()[0];
  if (job.completedSteps.includes('complete')) {
    job.stage = 'complete';
    job.progressPct = 100;
  } else if (lastDone) {
    job.stage = stageForStep(lastDone);
    job.progressPct = progressForStep(lastDone, true);
  } else if (job.accepted) {
    job.stage = 'accepted';
    job.progressPct = 5;
  } else {
    job.stage = 'pending_queue';
    job.progressPct = 0;
  }
  job.updatedAt = nowIso();
  jobState.checklist = buildChecklist(job.id, job.completedSteps);
}

function registrationForSlug(state: OnboardingSimulationState, slug: string) {
  return state.registrations.find((r) => r.requestedSlug === slug);
}

function ensureProvisioningJob(
  state: OnboardingSimulationState,
  reg: RegistrationRequest,
  assignee?: string,
) {
  const existing = state.jobStates.find(
    (s) => s.job.organizationSlug === reg.requestedSlug,
  );
  if (existing) {
    if (assignee && !existing.job.assignee) {
      existing.job.assignee = assignee;
      existing.job.updatedAt = nowIso();
    }
    return existing.job;
  }

  const jobId = `prov-${Date.now().toString(36)}`;
  const job: ProvisioningJob = {
    id: jobId,
    organizationSlug: reg.requestedSlug,
    organizationName: reg.organizationName,
    stage: 'pending_queue',
    progressPct: 0,
    requestedAt: nowIso(),
    updatedAt: nowIso(),
    assignee,
    accepted: false,
    completedSteps: [],
  };
  state.jobStates.push({
    job,
    checklist: buildChecklist(jobId, []),
    logs: [
      {
        id: `log-${jobId}-created`,
        jobId,
        timestamp: nowIso(),
        level: 'info',
        message: `Provisioning job created for ${reg.organizationName}`,
      },
    ],
  });
  return job;
}

function ensureActivationCandidate(
  state: OnboardingSimulationState,
  slug: string,
  organizationName: string,
  plan: string,
  provisioningComplete: boolean,
) {
  let candidate = state.activationCandidates.find(
    (c) => c.organizationSlug === slug,
  );
  if (!candidate) {
    candidate = {
      organizationSlug: slug,
      organizationName,
      plan,
      provisioningComplete,
      featuresSynced: false,
      activated: false,
      activationStep: 'ready',
      readySince: provisioningComplete ? nowIso() : undefined,
    };
    state.activationCandidates.push(candidate);
    return candidate;
  }
  if (provisioningComplete) {
    candidate.provisioningComplete = true;
    candidate.readySince = candidate.readySince ?? nowIso();
  }
  return candidate;
}

function planDefaults(plan: string) {
  return PLAN_DEFAULTS[plan] ?? PLAN_DEFAULTS.standard!;
}

export function submitRegistration(
  input: SubmitRegistrationInput,
): RegistrationRequest {
  const defaults = planDefaults(input.plan);
  const submittedAt = nowIso();
  const registration: RegistrationRequest = {
    id: `reg-${Date.now().toString(36)}`,
    organizationName: input.organizationName.trim(),
    requestedSlug: input.requestedSlug.trim(),
    domain: input.domain.trim(),
    contactName:
      input.contactName?.trim() ||
      input.contactEmail.split('@')[0] ||
      'Contact',
    contactEmail: input.contactEmail.trim(),
    plan: input.plan,
    requestedSeats: input.requestedSeats ?? defaults.seats,
    requestedStorageGb: input.requestedStorageGb ?? defaults.storageGb,
    industry: input.industry?.trim() || 'General',
    country: input.country?.trim() || '—',
    termsAccepted: true,
    termsAcceptedAt: submittedAt,
    submittedAt,
    status: 'pending_review',
  };

  withPersist((state) => {
    state.registrations.unshift(registration);
  });
  publishHandoffRegistration(registration);
  return registration;
}

export function fetchRegistrationRequests() {
  consumeHandoffRegistration();
  return delay([...loadSimulationState().registrations]);
}

export function fetchRegistrationRequest(id: string) {
  consumeHandoffRegistration();
  return delay(
    loadSimulationState().registrations.find((r) => r.id === id) ?? null,
  );
}

export function updateRegistrationStatus(
  id: string,
  status: RegistrationRequest['status'],
) {
  return delay(
    withPersist((state) => {
      const reg = state.registrations.find((r) => r.id === id);
      if (!reg) return null;
      reg.status = status;
      if (status === 'approved') {
        ensureProvisioningJob(state, reg, reg.assignedDevOps);
      }
      return { ...reg };
    }),
  );
}

export function assignDevOpsToRegistration(id: string, assignee: string) {
  return delay(
    withPersist((state) => {
      const reg = state.registrations.find((r) => r.id === id);
      if (!reg) return null;
      reg.assignedDevOps = assignee;
      if (reg.status === 'pending_review' || reg.status === 'changes_requested') {
        reg.status = 'approved';
      }
      ensureProvisioningJob(state, reg, assignee);
      return { ...reg };
    }),
  );
}

export function fetchProvisioningJobs() {
  consumeHandoffRegistration();
  return delay(loadSimulationState().jobStates.map((s) => ({ ...s.job })));
}

export function fetchProvisioningJob(id: string) {
  consumeHandoffRegistration();
  const state = findJobState(loadSimulationState(), id);
  return delay(state ? { ...state.job } : null);
}

export function fetchDeploymentLogs(jobId: string) {
  const state = findJobState(loadSimulationState(), jobId);
  return delay(state ? [...state.logs] : []);
}

export function fetchDeploymentChecklist(jobId: string) {
  const state = findJobState(loadSimulationState(), jobId);
  return delay(state ? [...state.checklist] : []);
}

export function acceptProvisionJob(
  jobId: string,
  assignee = 'devops@clm.internal',
) {
  return delay(
    withPersist((state) => {
      const jobState = findJobState(state, jobId);
      if (!jobState || jobState.job.accepted) return null;
      jobState.job.accepted = true;
      jobState.job.assignee = assignee;
      jobState.job.completedSteps = ['accept'];
      pushLog(state, jobId, 'info', `Provision accepted by ${assignee}`);
      syncJobProgress(jobState);
      return { ...jobState.job };
    }),
  );
}

export function runProvisioningStep(jobId: string, step: DevOpsPipelineStep) {
  if (step === 'accept') {
    return acceptProvisionJob(jobId);
  }

  return delay(
    withPersist((state) => {
      const jobState = findJobState(state, jobId);
      if (!jobState) return null;
      const { job } = jobState;
      if (!job.accepted) return null;
      if (!job.completedSteps.includes(step)) {
        job.completedSteps.push(step);
        pushLog(state, jobId, 'info', `Step completed: ${step.replace(/_/g, ' ')}`);
      }
      syncJobProgress(jobState);
      if (step === 'complete') {
        const reg = registrationForSlug(state, job.organizationSlug);
        ensureActivationCandidate(
          state,
          job.organizationSlug,
          job.organizationName,
          reg?.plan ?? 'standard',
          true,
        );
      }
      return { ...job };
    }),
  );
}

export function skipSmokeTest(jobId: string) {
  return delay(
    withPersist((state) => {
      const jobState = findJobState(state, jobId);
      if (!jobState) return null;
      if (!jobState.job.completedSteps.includes('smoke_test')) {
        jobState.job.completedSteps.push('smoke_test');
        pushLog(state, jobId, 'warn', 'Smoke test skipped (optional)');
        syncJobProgress(jobState);
      }
      return { ...jobState.job };
    }),
  );
}

export function saveProvisioningSteps(
  jobId: string,
  steps: DevOpsPipelineStep[],
) {
  return delay(
    withPersist((state) => {
      const jobState = findJobState(state, jobId);
      if (!jobState) return null;
      const { job } = jobState;
      const ordered = DEVOPS_PIPELINE_STEPS.filter((step) => steps.includes(step));
      const wantsAccept = ordered.includes('accept');
      const prev = new Set(job.completedSteps);

      if (ordered.some((s) => s !== 'accept') && !wantsAccept) {
        return null;
      }

      if (wantsAccept && !job.accepted) {
        job.accepted = true;
        job.assignee = job.assignee ?? 'devops@clm.internal';
        pushLog(state, jobId, 'info', `Provision accepted by ${job.assignee}`);
      }

      if (!wantsAccept) {
        job.accepted = false;
        job.assignee = undefined;
        job.completedSteps = [];
        syncJobProgress(jobState);
        return { ...job };
      }

      for (const step of ordered) {
        if (!prev.has(step)) {
          pushLog(state, jobId, 'info', `Step completed: ${step.replace(/_/g, ' ')}`);
        }
      }
      for (const step of prev) {
        if (!ordered.includes(step)) {
          pushLog(state, jobId, 'warn', `Step unchecked: ${step.replace(/_/g, ' ')}`);
        }
      }

      job.completedSteps = ordered;
      syncJobProgress(jobState);

      if (ordered.includes('complete')) {
        const reg = registrationForSlug(state, job.organizationSlug);
        ensureActivationCandidate(
          state,
          job.organizationSlug,
          job.organizationName,
          reg?.plan ?? 'standard',
          true,
        );
      }

      return { ...job };
    }),
  );
}

export function fetchDevOpsAssignees() {
  return delay([...DEVOPS_ASSIGNEES]);
}

export function fetchActivationCandidates() {
  consumeHandoffRegistration();
  const state = loadSimulationState();
  const activated = new Set(state.activatedSlugs);
  return delay(
    state.activationCandidates.map((c) => ({
      ...c,
      activated: c.activated || activated.has(c.organizationSlug),
      activationStep:
        c.activated || activated.has(c.organizationSlug)
          ? ('active' as const)
          : (c.activationStep ?? 'ready'),
    })),
  );
}

export async function activateTenant(slug: string) {
  const state = loadSimulationState();
  const candidate = state.activationCandidates.find(
    (c) => c.organizationSlug === slug,
  );
  if (!candidate || candidate.activated || state.activatedSlugs.includes(slug)) {
    return delay(false);
  }

  candidate.activationStep = 'syncing';
  saveSimulationState(state);
  await delay(null, 400);

  candidate.activationStep = 'welcome';
  saveSimulationState(state);
  await delay(null, 400);

  return delay(
    withPersist((next) => {
      const row = next.activationCandidates.find(
        (c) => c.organizationSlug === slug,
      );
      if (!row) return false;
      row.activationStep = 'active';
      row.activated = true;
      if (!next.activatedSlugs.includes(slug)) {
        next.activatedSlugs.push(slug);
      }
      return true;
    }),
  );
}

export function activateOrganization(slug: string) {
  return activateTenant(slug);
}
