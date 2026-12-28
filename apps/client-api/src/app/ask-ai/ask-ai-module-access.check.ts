/**
 * Run: npx tsx apps/client-api/src/app/ask-ai/ask-ai-module-access.check.ts
 */
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import {
  ASK_AI_ACCESS_NOTE,
  askAiAccessDeniedProse,
  askAiModuleAccessDenied,
  isAskAiAccessDeniedText,
  isAskAiSqlPermissionDenied,
  throwIfAskAiSqlPermissionDenied,
  VENDOR_ASK_AI_ACCESS_DENIED,
} from './ask-ai-module-access.js';

assert.equal(
  askAiModuleAccessDenied('rfp'),
  'This request is answered on the RFP page. You do not have access to that page.',
);
assert.equal(
  askAiModuleAccessDenied('proposal'),
  'This request is answered on the Proposals page. You do not have access to that page.',
);
assert.equal(
  askAiModuleAccessDenied('contract'),
  'This request is answered on the Contracts page. You do not have access to that page.',
);
assert.equal(
  VENDOR_ASK_AI_ACCESS_DENIED,
  'This request is answered on the Vendor Management page. You do not have access to that page.',
);
assert.equal(ASK_AI_ACCESS_NOTE, 'Note: All of this information is based on your access.');
assert.equal(isAskAiSqlPermissionDenied('ERROR: permission denied'), true);
assert.equal(isAskAiSqlPermissionDenied('Invalid filter column'), false);

assert.throws(
  () => throwIfAskAiSqlPermissionDenied(new Error('permission denied for relation'), 'rfp'),
  (err: unknown) =>
    err instanceof ForbiddenException &&
    askAiAccessDeniedProse(err) === askAiModuleAccessDenied('rfp'),
);

assert.equal(
  askAiAccessDeniedProse(new ForbiddenException(askAiModuleAccessDenied('contract'))),
  askAiModuleAccessDenied('contract'),
);
assert.equal(askAiAccessDeniedProse(new ForbiddenException('session email required')), null);
assert.equal(isAskAiAccessDeniedText(askAiModuleAccessDenied('rfp')), true);

console.log('ask-ai-module-access.check.ts: ok');
