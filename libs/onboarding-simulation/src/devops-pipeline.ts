/** DevOps provisioning pipeline — matches Super Admin → DevOps handoff flowchart. */

export const DEVOPS_PIPELINE_STEPS = [
  'accept',
  'infrastructure',
  'backend',
  'frontend',
  'secrets',
  'migration',
  'seed',
  'smoke_test',
  'complete',
] as const;

export type DevOpsPipelineStep = (typeof DEVOPS_PIPELINE_STEPS)[number];

export type ProvisioningStage =
  | 'pending_queue'
  | 'accepted'
  | 'infrastructure'
  | 'backend'
  | 'frontend'
  | 'secrets'
  | 'migration'
  | 'seed'
  | 'smoke_test'
  | 'complete'
  | 'failed';

export function stageForStep(step: DevOpsPipelineStep): ProvisioningStage {
  if (step === 'accept') return 'accepted';
  if (step === 'complete') return 'complete';
  return step;
}

export function progressForStep(step: DevOpsPipelineStep, done: boolean): number {
  const idx = DEVOPS_PIPELINE_STEPS.indexOf(step);
  const base = Math.round((idx / (DEVOPS_PIPELINE_STEPS.length - 1)) * 100);
  return done ? Math.min(100, base + 8) : base;
}

export function nextRunnableStep(
  completed: Set<DevOpsPipelineStep>,
  accepted: boolean,
): DevOpsPipelineStep | null {
  if (!accepted) return 'accept';
  for (const step of DEVOPS_PIPELINE_STEPS) {
    if (step === 'accept') continue;
    if (!completed.has(step)) return step;
  }
  return null;
}
