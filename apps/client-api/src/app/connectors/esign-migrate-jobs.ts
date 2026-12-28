export type EsignMigrateJobStatus = 'queued' | 'running' | 'done' | 'failed';

export type EsignMigrateJob = {
  id: string;
  fromConnectorId: string;
  toConnectorId: string;
  total: number;
  migrated: number;
  failedIds: string[];
  status: EsignMigrateJobStatus;
};

const jobs = new Map<string, EsignMigrateJob>();
let runningJobId: string | null = null;

export function getRunningEsignMigrateJobId(): string | null {
  return runningJobId;
}

export function createEsignMigrateJob(input: {
  fromConnectorId: string;
  toConnectorId: string;
  total: number;
}): EsignMigrateJob {
  const id = `mig_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const job: EsignMigrateJob = {
    id,
    fromConnectorId: input.fromConnectorId,
    toConnectorId: input.toConnectorId,
    total: input.total,
    migrated: 0,
    failedIds: [],
    status: input.total === 0 ? 'done' : 'queued',
  };
  jobs.set(id, job);
  return job;
}

export function getEsignMigrateJob(id: string): EsignMigrateJob | undefined {
  return jobs.get(id);
}

export function markEsignMigrateRunning(id: string): void {
  const job = jobs.get(id);
  if (!job) return;
  job.status = 'running';
  runningJobId = id;
}

export function recordEsignMigrateSuccess(id: string): void {
  const job = jobs.get(id);
  if (!job) return;
  job.migrated += 1;
}

export function recordEsignMigrateFailure(id: string, itemId: string): void {
  const job = jobs.get(id);
  if (!job) return;
  job.failedIds.push(itemId);
}

export function finishEsignMigrateJob(id: string): void {
  const job = jobs.get(id);
  if (!job) return;
  job.status = job.failedIds.length > 0 ? 'failed' : 'done';
  if (runningJobId === id) runningJobId = null;
}
