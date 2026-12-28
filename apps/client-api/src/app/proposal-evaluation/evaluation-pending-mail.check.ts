import assert from 'node:assert/strict';
import { EVALUATION_NOTIFICATION_TEMPLATE_CODE } from '../workflow-notifications/template-codes.js';

assert.equal(
  EVALUATION_NOTIFICATION_TEMPLATE_CODE.PENDING,
  'evaluation_pending',
);
