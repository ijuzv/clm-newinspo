/**
 * Run: pnpm exec tsx apps/client-web/src/features/rfp-management/lib/clarification-messages.check.ts
 */
import assert from 'node:assert/strict';
import {
  clarificationCardToneClass,
  clarificationDirection,
  documentMatchesSender,
  documentsForMessageIndex,
  isOpenClarificationStatus,
  splitClarificationMessages,
} from './clarification-messages.js';

const evaluatorAsked = splitClarificationMessages([
  { senderType: 'APPROVER', message: 'Body' },
  {
    senderType: 'VENDOR',
    message: 'Submitted, can you evaluate once again',
  },
]);
assert.equal(evaluatorAsked.question?.message, 'Body');
assert.equal(
  evaluatorAsked.response?.message,
  'Submitted, can you evaluate once again',
);
assert.equal(clarificationDirection('APPROVER'), 'evaluator_to_vendor');

const vendorAsked = splitClarificationMessages([
  { senderType: 'VENDOR', message: 'Can you extend the deadline?' },
  { senderType: 'RFP_OWNER', message: 'Yes, by one week.' },
]);
assert.equal(vendorAsked.question?.message, 'Can you extend the deadline?');
assert.equal(vendorAsked.response?.message, 'Yes, by one week.');
assert.equal(clarificationDirection('VENDOR'), 'vendor_to_owner');
assert.equal(clarificationDirection('REQUESTOR'), 'owner_to_vendor');

assert.equal(splitClarificationMessages([]).question, undefined);
assert.equal(splitClarificationMessages(undefined).response, null);
assert.equal(isOpenClarificationStatus('OPEN'), true);
assert.equal(isOpenClarificationStatus('PENDING_RESPONSE'), true);
assert.equal(isOpenClarificationStatus('ANSWERED'), false);

assert.ok(clarificationCardToneClass('PENDING_RESPONSE').includes('slate'));
assert.ok(clarificationCardToneClass('VENDOR_RESPONDED').includes('slate'));
assert.ok(clarificationCardToneClass('ANSWERED').includes('slate'));
assert.ok(!clarificationCardToneClass('OPEN').includes('border-l-'));

const evalMessages = [
  { senderType: 'APPROVER' },
  { senderType: 'VENDOR' },
];
const evalDocs = [
  { id: 'ask', direction: 'evaluator_to_vendor' },
  { id: 'reply', direction: 'vendor_to_evaluator' },
];
assert.equal(documentMatchesSender('evaluator_to_vendor', 'APPROVER'), true);
assert.equal(documentMatchesSender('vendor_to_evaluator', 'VENDOR'), true);
assert.deepEqual(
  documentsForMessageIndex(evalDocs, evalMessages, 0).map((d) => d.id),
  ['ask'],
);
assert.deepEqual(
  documentsForMessageIndex(evalDocs, evalMessages, 1).map((d) => d.id),
  ['reply'],
);

console.log('clarification-messages.check.ts: ok');
