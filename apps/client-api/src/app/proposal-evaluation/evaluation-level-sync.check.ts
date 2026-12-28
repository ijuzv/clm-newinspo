/**
 * Run: pnpm exec tsx apps/client-api/src/app/proposal-evaluation/evaluation-level-sync.check.ts
 */
import assert from 'node:assert/strict';
import {
  EVALUATION_APPROVAL_STATUS,
  EVALUATION_LEVEL_TERMINAL_STATUSES,
} from './proposal-evaluation.constants.js';
import { isEvaluationLevelTerminal } from './evaluation-level-sync.js';

assert.equal(isEvaluationLevelTerminal(EVALUATION_APPROVAL_STATUS.COMPLETED), true);
assert.equal(isEvaluationLevelTerminal(EVALUATION_APPROVAL_STATUS.SKIPPED), true);
assert.equal(isEvaluationLevelTerminal(EVALUATION_APPROVAL_STATUS.WITHDRAWN), true);
assert.equal(isEvaluationLevelTerminal(EVALUATION_APPROVAL_STATUS.PENDING), false);
assert.equal(isEvaluationLevelTerminal(EVALUATION_APPROVAL_STATUS.UNDER_REVIEW), false);
assert.equal(isEvaluationLevelTerminal(EVALUATION_APPROVAL_STATUS.UPCOMING), false);
assert.ok(
  EVALUATION_LEVEL_TERMINAL_STATUSES.includes(
    EVALUATION_APPROVAL_STATUS.SELECTED,
  ),
);

console.log('evaluation-level-sync.check.ts: ok');
