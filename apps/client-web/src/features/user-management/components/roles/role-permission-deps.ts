import { PERMISSIONS } from '../../../../lib/permissions/constants.js';
import type { Permission } from '../../api/types.js';

/** Contracts page gates — forced when any other Contracts perm is selected. */
export const CONTRACTS_BASE_KEYS = [
  PERMISSIONS.VIEW_CONTRACT_PAGE,
  PERMISSIONS.DETAILED_CONTRACT_PAGE,
] as const;

/**
 * Contract Repository gates — forced + locked only when both Contracts
 * base perms are selected. View Team Contracts does not drive these.
 */
export const REPO_BASE_KEYS = [
  PERMISSIONS.VIEW_CONTRACT_REPOSITORY_PAGE,
  PERMISSIONS.VIEW_CONTRACT_REPOSITORY_MY_TAB,
  PERMISSIONS.DETAIL_CONTRACT_REPOSITORY_PAGE,
] as const;

function idsForKeys(
  allPerms: Permission[],
  keys: readonly string[],
): string[] {
  return allPerms.filter((p) => keys.includes(p.key)).map((p) => p.id);
}

function modulePermsForKeys(
  allPerms: Permission[],
  keys: readonly string[],
): Permission[] {
  const anchor = allPerms.find((p) => keys.includes(p.key));
  if (!anchor) return [];
  return allPerms.filter((p) => p.moduleId === anchor.moduleId);
}

function selectedHasAllKeys(
  selected: Set<string>,
  allPerms: Permission[],
  keys: readonly string[],
): boolean {
  const ids = idsForKeys(allPerms, keys);
  return ids.length === keys.length && ids.every((id) => selected.has(id));
}

function hasNonBaseSelected(
  selected: Set<string>,
  modulePerms: Permission[],
  baseKeys: readonly string[],
): boolean {
  const baseIds = new Set(idsForKeys(modulePerms, baseKeys));
  return modulePerms.some((p) => selected.has(p.id) && !baseIds.has(p.id));
}

function addKeys(
  selected: Set<string>,
  allPerms: Permission[],
  keys: readonly string[],
): void {
  for (const id of idsForKeys(allPerms, keys)) selected.add(id);
}

function removeKeys(
  selected: Set<string>,
  allPerms: Permission[],
  keys: readonly string[],
): void {
  for (const id of idsForKeys(allPerms, keys)) selected.delete(id);
}

/** True when this checkbox must stay checked + disabled. */
export function isPermissionLocked(
  perm: Permission,
  selectedIds: string[],
  allPerms: Permission[],
): boolean {
  const selected = new Set(selectedIds);

  if (
    CONTRACTS_BASE_KEYS.includes(
      perm.key as (typeof CONTRACTS_BASE_KEYS)[number],
    )
  ) {
    const contractsMod = modulePermsForKeys(allPerms, CONTRACTS_BASE_KEYS);
    return hasNonBaseSelected(selected, contractsMod, CONTRACTS_BASE_KEYS);
  }

  // Repo bases locked ONLY when both Contracts bases are selected
  if (REPO_BASE_KEYS.includes(perm.key as (typeof REPO_BASE_KEYS)[number])) {
    return selectedHasAllKeys(selected, allPerms, CONTRACTS_BASE_KEYS);
  }

  return false;
}

/** Clear Contracts bases when unchecking a Contracts non-base perm. */
export function clearBaseKeysForNonBasePerm(
  perm: Permission,
  allPerms: Permission[],
): readonly string[] | undefined {
  const contractsMod = modulePermsForKeys(allPerms, CONTRACTS_BASE_KEYS);
  if (!contractsMod.some((p) => p.id === perm.id)) return undefined;
  if (
    CONTRACTS_BASE_KEYS.includes(
      perm.key as (typeof CONTRACTS_BASE_KEYS)[number],
    )
  ) {
    return undefined;
  }
  return CONTRACTS_BASE_KEYS;
}

export type SyncPermissionDepsOptions = {
  /** Drop Contracts bases when no other Contracts perm remains. */
  clearBaseGroupKeys?: readonly string[];
};

/**
 * - Contracts non-base → force View + Detailed Contract Page
 * - Both Contracts bases → force Repository base fields
 * - View Team Contracts does not force or lock Repository bases
 */
export function syncPermissionDeps(
  selectedIds: string[],
  allPerms: Permission[],
  options?: SyncPermissionDepsOptions,
): string[] {
  const next = new Set(selectedIds);
  const clearKeys = options?.clearBaseGroupKeys;
  const contractsMod = modulePermsForKeys(allPerms, CONTRACTS_BASE_KEYS);

  if (contractsMod.length) {
    if (clearKeys === CONTRACTS_BASE_KEYS) {
      if (!hasNonBaseSelected(next, contractsMod, CONTRACTS_BASE_KEYS)) {
        removeKeys(next, allPerms, CONTRACTS_BASE_KEYS);
      }
    } else if (hasNonBaseSelected(next, contractsMod, CONTRACTS_BASE_KEYS)) {
      addKeys(next, allPerms, CONTRACTS_BASE_KEYS);
    }
  }

  if (selectedHasAllKeys(next, allPerms, CONTRACTS_BASE_KEYS)) {
    addKeys(next, allPerms, REPO_BASE_KEYS);
  } else if (clearKeys === CONTRACTS_BASE_KEYS) {
    removeKeys(next, allPerms, REPO_BASE_KEYS);
  }

  return [...next];
}

export function sortPermissionsAlpha(items: Permission[]): Permission[] {
  return [...items].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );
}

export function sortModuleEntriesAlpha(
  entries: [string, Permission[]][],
): [string, Permission[]][] {
  return [...entries].sort(([a], [b]) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' }),
  );
}
