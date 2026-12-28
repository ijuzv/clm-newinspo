/**
 * Internal EventBridge / Lambda-invoke payloads (not HTTP / not CRON_SECRET).
 * Infra RuleTargetInput and worker Invoke payloads must match these keys.
 */
export const CLM_CRON_JOB = {
  TENANT_CAPACITY_RECONCILE: 'tenant-capacity-reconcile',
  INITIATE_ONLINE_FINAL: 'initiate-online-final',
} as const;

export type ClmCronJob = (typeof CLM_CRON_JOB)[keyof typeof CLM_CRON_JOB];

export type ClmCronEvent = {
  clmCronJob: ClmCronJob;
  /** Required for `initiate-online-final`. */
  formId?: string;
};

export function parseClmCronEvent(event: unknown): ClmCronJob | null {
  if (!event || typeof event !== 'object') return null;
  const job = (event as { clmCronJob?: unknown }).clmCronJob;
  if (
    job === CLM_CRON_JOB.TENANT_CAPACITY_RECONCILE ||
    job === CLM_CRON_JOB.INITIATE_ONLINE_FINAL
  ) {
    return job;
  }
  return null;
}
