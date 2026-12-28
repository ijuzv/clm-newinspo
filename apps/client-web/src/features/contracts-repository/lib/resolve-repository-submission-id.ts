import type { RepositoryLifecycleStatus } from './repository-types.js';

/**
 * Which form-submission drives repository detail + workflow.
 * - Amended (root or linked): root contract's original submission.
 * - Renewal / upcoming linked: that linked row's own submission.
 * - Otherwise: the record's submissionRefId.
 */
export function resolveRepositoryFormSubmissionId(input: {
  lifecycleStatus: RepositoryLifecycleStatus;
  submissionRefId: string;
  isLinked: boolean;
  rootSubmissionRefId?: string | null;
}): string {
  if (
    input.lifecycleStatus === 'amended' &&
    input.isLinked &&
    input.rootSubmissionRefId
  ) {
    return input.rootSubmissionRefId;
  }
  return input.submissionRefId;
}
