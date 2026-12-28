/**
 * ponytail: render check without DB.
 * Run: npx tsx apps/client-api/src/app/workflow-notifications/load-automatic-template.check.ts
 */
import assert from 'node:assert/strict';
import { interpolate } from '@clm/notification-templates';

const subject = 'Contract {{contract_id}} needs approval';
const body = 'Hello, please review {{action_link}} by {{submitted_date}}.';

const ctx = {
  contract_id: 'form-123',
  action_link: 'https://app/contracts/form-123',
  submitted_date: '21/07/2026',
};

assert.equal(
  interpolate(subject, ctx),
  'Contract form-123 needs approval',
);
assert.ok(interpolate(body, ctx).includes('https://app/contracts/form-123'));

// No {{action_link}} in template → append link (mirrors emitWorkflowNotification).
const noLinkBody = 'Please sign the contract.';
const link = 'https://sign.example/token';
const appended = noLinkBody.includes(link)
  ? noLinkBody
  : `${noLinkBody}\n\n${link}`;
assert.equal(appended, 'Please sign the contract.\n\nhttps://sign.example/token');

console.log('load-automatic-template.check.ts: ok');
