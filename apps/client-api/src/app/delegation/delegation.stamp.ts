import type { ActionStamp } from './delegation.types.js';

/** Stamp submissionApprovals on approve / reject / refer-back. */
export function buildActionStamp(input: {
  slotOwnerId: string;
  isDelegateActing: boolean;
  actorId: string;
}): ActionStamp {
  return {
    userId: input.slotOwnerId,
    delegateUserId: input.isDelegateActing ? input.actorId : null,
  };
}
