/**
 * Run: pnpm exec tsx apps/client-web/src/features/contracts-repository/lib/resolve-repository-submission-id.check.ts
 */
import { resolveRepositoryFormSubmissionId } from './resolve-repository-submission-id.js';

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

assert(
  resolveRepositoryFormSubmissionId({
    lifecycleStatus: 'amended',
    submissionRefId: 'linked-sub',
    isLinked: true,
    rootSubmissionRefId: 'root-sub',
  }) === 'root-sub',
  'linked amended → root',
);

assert(
  resolveRepositoryFormSubmissionId({
    lifecycleStatus: 'amended',
    submissionRefId: 'root-sub',
    isLinked: false,
  }) === 'root-sub',
  'root amended → own',
);

assert(
  resolveRepositoryFormSubmissionId({
    lifecycleStatus: 'upcoming',
    submissionRefId: 'renewal-sub',
    isLinked: true,
    rootSubmissionRefId: 'root-sub',
  }) === 'renewal-sub',
  'linked renewal → own',
);

assert(
  resolveRepositoryFormSubmissionId({
    lifecycleStatus: 'active',
    submissionRefId: 'root-sub',
    isLinked: false,
  }) === 'root-sub',
  'root active → own',
);

console.log('resolve-repository-submission-id.check.ts: ok');
