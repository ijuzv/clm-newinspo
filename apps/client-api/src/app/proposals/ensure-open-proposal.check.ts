/**
 * Run: pnpm exec tsx apps/client-api/src/app/proposals/ensure-open-proposal.check.ts
 */
import assert from 'node:assert/strict';

function shouldCreateOpenProposal(existingId: string | null): boolean {
  return existingId == null;
}

assert.equal(shouldCreateOpenProposal(null), true);
assert.equal(shouldCreateOpenProposal('existing-id'), false);
console.log('ensure-open-proposal.check.ts: ok');
