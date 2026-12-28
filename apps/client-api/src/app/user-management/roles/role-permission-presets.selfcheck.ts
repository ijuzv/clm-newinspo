/**
 * Runnable check for role permission presets.
 * Run: node --import tsx apps/client-api/src/app/user-management/roles/role-permission-presets.selfcheck.ts
 */
import assert from 'node:assert/strict';
import {
  resolvePresetFromInput,
  resolvePresetPermissionCodes,
  ROLE_PERMISSION_PRESETS,
} from './role-permission-presets.js';

assert.equal(resolvePresetFromInput('Requestor'), 'requestor');
assert.equal(resolvePresetFromInput('delegate_user'), 'delegate_user');
assert.equal(resolvePresetFromInput('Reporting Manager'), 'reporting_manager');
assert.equal(resolvePresetFromInput('nope'), null);

const requestor = resolvePresetPermissionCodes('requestor');
assert.ok(requestor.includes('view_contract_page'));
assert.equal(requestor.length, 4);

const admin = resolvePresetPermissionCodes('admin');
assert.ok(admin.includes('view_ai_insights_page'));
assert.ok(admin.includes('view_contract_repository_page'));
assert.ok(admin.includes('view_contract_repository_my_tab'));
assert.ok(admin.includes('view_contract_repository_team_tab'));
assert.ok(!admin.includes('amend_contract_repository_page'));
assert.ok(!admin.includes('cancel_contract_repository_page'));
assert.ok(!admin.includes('view_dashboad_page'));
assert.equal(ROLE_PERMISSION_PRESETS.approver.permissionCodes.length, 7);

console.log('role-permission-presets.selfcheck: ok');
