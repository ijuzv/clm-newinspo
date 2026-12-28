/**
 * Run: pnpm exec tsx apps/client-api/src/app/common/role-dropdown-excluded.check.ts
 */
import assert from 'node:assert/strict';
import {
  ROLE_CODES,
  roleDropdownExcludedCodes,
  UM_HIDDEN_ROLE_CODES,
} from './constants.js';

assert.deepEqual(roleDropdownExcludedCodes(), UM_HIDDEN_ROLE_CODES);
assert.ok(
  roleDropdownExcludedCodes().includes(ROLE_CODES.REPORTING_MANAGER),
);
assert.ok(
  !roleDropdownExcludedCodes('workflow').includes(
    ROLE_CODES.REPORTING_MANAGER,
  ),
);
assert.ok(roleDropdownExcludedCodes('workflow').includes(ROLE_CODES.VENDOR));
assert.ok(roleDropdownExcludedCodes('workflow').includes(ROLE_CODES.ADMIN));

console.log('role-dropdown-excluded.check: ok');
