/**
 * Run: npx tsx apps/client-api/src/app/ask-ai/chat/chat-router.check.ts
 */
import assert from 'node:assert/strict';
import { composeAskAiAnswer, finishAskAiText, isGreeting, isOffTopic } from './chat-policy.js';
import {
  applyCurrentMessageDomain,
  inferAskAiDomainFromHistory,
  inferAskAiDomainFromText,
  isVagueAskAiFollowUp,
  shouldAnswerSelectedItems,
} from './chat-router.js';

assert.equal(isVagueAskAiFollowUp('in general'), true);
assert.equal(isVagueAskAiFollowUp('generally'), true);
assert.equal(isVagueAskAiFollowUp('yes'), true);
assert.equal(isVagueAskAiFollowUp('how many vendors viewed the proposal'), false);
assert.equal(inferAskAiDomainFromText('how many vendors viewed the proposal'), 'proposal');
assert.equal(inferAskAiDomainFromText('Which RFPs did I request?'), 'rfp');
assert.equal(inferAskAiDomainFromText('give pending rfp'), 'rfp');
assert.equal(inferAskAiDomainFromText('How do I create an RFP?'), 'product_help');
assert.equal(inferAskAiDomainFromText('in general'), null);

assert.equal(
  applyCurrentMessageDomain('give pending rfp', {
    domain: 'clarify',
    scopeHint: 'all',
    clarifyPrompt: null,
    reason: 'ambiguous with contract history',
  }).domain,
  'rfp',
);
assert.equal(
  applyCurrentMessageDomain('give pending rfp', {
    domain: 'contract',
    scopeHint: 'all',
    clarifyPrompt: null,
    reason: 'history was contracts',
  }).domain,
  'rfp',
);
assert.equal(
  inferAskAiDomainFromHistory([
    { role: 'user', content: 'how many vendors viewed the proposal' },
    { role: 'assistant', content: 'are you asking about a specific proposal, or in general?' },
    { role: 'user', content: 'in general' },
  ]),
  'proposal',
);

assert.equal(isGreeting('Hello!'), true);
assert.equal(isOffTopic('how to make biryani'), true);
assert.equal(isOffTopic('show pending contracts'), false);

const steps = [
  {
    text: "There is no status named hold.\nI'll look that up.",
    toolResults: [{ output: { summaryProse: '1. Alpha (CTR-1) is pending.' } }],
  },
];
assert.match(
  composeAskAiAnswer(steps, true),
  /^There is no status named hold\.\n\n1\. Alpha/,
);
assert.match(finishAskAiText('There are no inactive vendors.'), /no inactive vendors/);
assert.match(
  finishAskAiText('Total 2 RFPs.\n1. Alpha (RFP-1) is open.'),
  /based on your access/,
);
assert.doesNotMatch(
  finishAskAiText(
    'This request is answered on the RFP page. You do not have access to that page.',
  ),
  /based on your access/,
);

const chips = [{ kind: 'contract' }, { kind: 'rfp' }, { kind: 'proposal' }];
assert.equal(shouldAnswerSelectedItems('give details of these items', chips), true);
assert.equal(shouldAnswerSelectedItems('tell me about all of these', chips), true);
assert.equal(shouldAnswerSelectedItems('how many contracts', chips), false);
assert.equal(shouldAnswerSelectedItems('the RFP', chips), false);
assert.equal(shouldAnswerSelectedItems('give details of these items', [{ kind: 'contract' }]), false);

console.log('chat-router.check.ts: ok');
