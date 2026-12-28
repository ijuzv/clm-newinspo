/**
 * Run: npx tsx apps/client-api/src/app/common/counterparty-sign.constants.check.ts
 */
import assert from 'node:assert/strict';
import {
  COUNTERPARTY_SIGN_TYPE,
  counterpartySignTypeFromSignatureFormat,
  isCounterpartySignTypeOffline,
  isCounterpartySignTypeOnline,
} from './counterparty-sign.constants.js';

assert.equal(
  counterpartySignTypeFromSignatureFormat('digital'),
  COUNTERPARTY_SIGN_TYPE.ONLINE,
);
assert.equal(
  counterpartySignTypeFromSignatureFormat('manual'),
  COUNTERPARTY_SIGN_TYPE.OFFLINE,
);
assert.equal(counterpartySignTypeFromSignatureFormat(undefined), null);

assert.equal(isCounterpartySignTypeOnline('Online'), true);
assert.equal(isCounterpartySignTypeOffline(' Offline '), true);
assert.equal(isCounterpartySignTypeOnline('Offline'), false);

console.log('counterparty-sign.constants.check: ok');
