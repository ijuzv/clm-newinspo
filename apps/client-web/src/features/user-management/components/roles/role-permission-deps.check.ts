/**
 * ponytail: assert-based check for contract → repository permission deps.
 * Run: pnpm exec tsx apps/client-web/src/features/user-management/components/roles/role-permission-deps.check.ts
 */
import type { Permission } from '../../api/types.js';
import {
  CONTRACTS_BASE_KEYS,
  isPermissionLocked,
  sortModuleEntriesAlpha,
  sortPermissionsAlpha,
  syncPermissionDeps,
} from './role-permission-deps.js';

function perm(
  id: string,
  moduleId: string,
  moduleName: string,
  key: string,
  name: string,
): Permission {
  return {
    id,
    moduleId,
    moduleName,
    name,
    key,
    description: null,
    status: 'active',
  };
}

const contracts: Permission[] = [
  perm('v', 'mod-c', 'Contracts', 'view_contract_page', 'View Contract Page'),
  perm(
    'd',
    'mod-c',
    'Contracts',
    'detailed_contract_page',
    'Detailed Contract Page',
  ),
  perm('a', 'mod-c', 'Contracts', 'add_contract_page', 'Add Contract Page'),
];

const repo: Permission[] = [
  perm(
    'rv',
    'mod-r',
    'Contract Repository',
    'view_contract_repository_page',
    'View Contract Repository Page',
  ),
  perm(
    'rm',
    'mod-r',
    'Contract Repository',
    'view_contract_repository_my_tab',
    'View My Contracts',
  ),
  perm(
    'rd',
    'mod-r',
    'Contract Repository',
    'detail_contract_repository_page',
    'Detail Contract Repository Page',
  ),
  perm(
    'rt',
    'mod-r',
    'Contract Repository',
    'view_contract_repository_team_tab',
    'View Team Contracts',
  ),
];

const all = [...contracts, ...repo];

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

// Contracts Add → forces contracts bases + repo bases
{
  const next = syncPermissionDeps(['a'], all);
  assert(next.includes('a') && next.includes('v') && next.includes('d'), 'contracts bases');
  assert(
    next.includes('rv') && next.includes('rm') && next.includes('rd'),
    'repo from contracts',
  );
  assert(!next.includes('rt'), 'team not forced');
  assert(isPermissionLocked(repo[0]!, next, all), 'repo locked via contracts');
}

// View Team Contracts alone — no force, no lock
{
  const next = syncPermissionDeps(['rt'], all);
  assert(next.includes('rt') && next.length === 1, 'team only');
  assert(!isPermissionLocked(repo[0]!, next, all), 'repo not locked by team');
}

// Manual repo base alone kept
{
  const next = syncPermissionDeps(['rv'], all);
  assert(next.includes('rv') && next.length === 1, 'manual repo view');
}

// Both contracts bases → force repo
{
  const next = syncPermissionDeps(['v', 'd'], all);
  assert(
    next.includes('rv') && next.includes('rm') && next.includes('rd'),
    'both contracts bases force repo',
  );
}

// Clear contracts non-base → clear contracts + repo
{
  const next = syncPermissionDeps(['v', 'd', 'rv', 'rm', 'rd'], all, {
    clearBaseGroupKeys: CONTRACTS_BASE_KEYS,
  });
  assert(next.length === 0, 'cleared');
}

{
  assert(sortPermissionsAlpha(contracts)[0]!.name === 'Add Contract Page', 'perm alpha');
  assert(
    sortModuleEntriesAlpha([
      ['Contracts', contracts],
      ['AI Insights', []],
    ])[0]![0] === 'AI Insights',
    'module alpha',
  );
}

console.log('role-permission-deps.check: ok');
