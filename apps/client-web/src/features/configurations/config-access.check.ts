/**
 * Run: pnpm exec tsx apps/client-web/src/features/configurations/config-access.check.ts
 */
import {
  canAccessConfigModule,
  canAccessTriggersTab,
  hasAnyModuleSettingsAccess,
} from './config-access.js';
import type { ProfileAssignment } from '../../lib/profile/types.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const admin: ProfileAssignment[] = [
  {
    departmentId: 'd1',
    departmentName: 'General',
    roleId: 'r1',
    roleCode: 'admin',
    roleName: 'Admin',
  },
];
const legal: ProfileAssignment[] = [
  {
    departmentId: 'd1',
    departmentName: 'Legal',
    roleId: 'r2',
    roleCode: 'legal',
    roleName: 'Legal',
  },
];

const rfpPerms = ['view_rfp_page', 'add_rfp_page'];
const allModulePerms = [
  ...rfpPerms,
  'view_proposals_page',
  'view_contract_page',
];

assert(
  canAccessConfigModule(admin, rfpPerms, 'rfp') === true,
  'admin + rfp perms sees rfp',
);
assert(
  canAccessConfigModule(admin, ['view_rfp_page'], 'rfp') === false,
  'admin missing add_rfp_page hides rfp',
);
assert(
  canAccessConfigModule(legal, allModulePerms, 'rfp') === false,
  'non-admin with perms hides rfp',
);
assert(
  canAccessConfigModule(admin, rfpPerms, 'proposals') === false,
  'rfp perms do not unlock proposals',
);
assert(
  canAccessConfigModule(admin, [...rfpPerms, 'view_proposals_page'], 'evaluation') ===
    true,
  'evaluation needs rfp + proposals',
);
assert(
  canAccessConfigModule(admin, ['view_contract_page'], 'formsubmissions') ===
    true,
  'form submissions uses view_contract_page',
);
assert(
  canAccessConfigModule(admin, ['view_contract_repository_page'], 'contracts') ===
    true,
  'admin + view_contract_repository_page sees contracts module settings',
);
assert(
  canAccessConfigModule(
    admin,
    ['view_contract_page'],
    'contracts',
  ) === false,
  'view_contract_page alone does not unlock contracts module settings',
);
assert(
  canAccessTriggersTab(admin, ['view_contract_repository_page']) === true,
  'admin + view_contract_repository_page sees triggers',
);
assert(
  canAccessTriggersTab(admin, ['view_contract_page']) === false,
  'view_contract_page alone does not unlock triggers',
);
assert(
  canAccessTriggersTab(admin, rfpPerms) === false,
  'admin without repo access hides triggers',
);
assert(
  hasAnyModuleSettingsAccess(admin, ['view_proposals_page']) === true,
  'any one module unlocks prefix tab',
);
assert(
  hasAnyModuleSettingsAccess(admin, []) === false,
  'admin with no module perms hides prefix tab',
);

console.log('configurations config-access self-check: ok');
