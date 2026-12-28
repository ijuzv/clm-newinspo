/**
 * Runnable check for admin completeStep gates and default comment.
 * Run: npx tsx apps/client-api/src/app/form-actions/form-action-engine/segments/complete-step.segment.check.ts
 */
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { COMPLETE_STEP_COMMENT } from '../../../common/constants.js';
import {
  assertCompleteStepAccess,
  resolveCompleteStepComment,
} from './complete-step.segment.js';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

function assertThrows(
  fn: () => void,
  Ctor: typeof ForbiddenException | typeof ConflictException | typeof NotFoundException,
  msg: string,
): void {
  try {
    fn();
  } catch (err) {
    assert(err instanceof Ctor, `${msg}: expected ${Ctor.name}`);
    return;
  }
  throw new Error(msg);
}

assert(
  resolveCompleteStepComment(null) === COMPLETE_STEP_COMMENT,
  'null comments → default',
);
assert(
  resolveCompleteStepComment('') === COMPLETE_STEP_COMMENT,
  'empty comments → default',
);
assert(
  resolveCompleteStepComment('  ') === COMPLETE_STEP_COMMENT,
  'whitespace comments → default',
);
assert(
  resolveCompleteStepComment('Need this unstuck') === 'Need this unstuck',
  'provided comments kept',
);

assertCompleteStepAccess({
  canCompleteStep: true,
  formActive: true,
  formStatus: 'pending',
});
assertCompleteStepAccess({
  canCompleteStep: true,
  formActive: true,
  formStatus: 'esign-initiated',
});

assertThrows(
  () =>
    assertCompleteStepAccess({
      canCompleteStep: false,
      formActive: true,
      formStatus: 'pending',
    }),
  ForbiddenException,
  'non-admin forbidden',
);
assertThrows(
  () =>
    assertCompleteStepAccess({
      canCompleteStep: true,
      formActive: false,
      formStatus: 'pending',
    }),
  NotFoundException,
  'inactive form not found',
);
assertThrows(
  () =>
    assertCompleteStepAccess({
      canCompleteStep: true,
      formActive: true,
      formStatus: 'referback',
    }),
  ConflictException,
  'referback cannot complete step',
);
assertThrows(
  () =>
    assertCompleteStepAccess({
      canCompleteStep: true,
      formActive: true,
      formStatus: 'completed',
    }),
  ConflictException,
  'completed cannot complete step',
);

console.log('complete-step.segment.check: ok');
