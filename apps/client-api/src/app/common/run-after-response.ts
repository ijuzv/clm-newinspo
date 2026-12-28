import { Logger } from '@nestjs/common';

const logger = new Logger('runAfterResponse');

/**
 * Fire-and-forget work after the critical HTTP path (DB commit / signUrl).
 * Same durability trade-off as ScheduledJobsService.runAfterCommit — log failures, never fail the caller.
 */
export function runAfterResponse(
  task: () => Promise<void>,
  label: string,
): void {
  void task().catch((err) => {
    logger.error(
      `after-response failed (${label})`,
      err instanceof Error ? err.stack : String(err),
    );
  });
}
