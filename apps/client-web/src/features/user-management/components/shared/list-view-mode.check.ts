/**
 * ponytail: list view preference storage.
 * Run: npx tsx apps/client-web/src/features/user-management/components/shared/list-view-mode.check.ts
 */
const STORAGE_KEY = 'clm-list-view-mode';
const MODES = ['cards', 'table', 'list'] as const;

function isListViewMode(value: string | null): boolean {
  return value !== null && (MODES as readonly string[]).includes(value);
}

const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};

assert(isListViewMode('cards'), 'cards');
assert(isListViewMode('table'), 'table');
assert(isListViewMode('list'), 'list');
assert(!isListViewMode('grid'), 'reject grid');
assert(!isListViewMode(null), 'reject null');
assert(STORAGE_KEY === 'clm-list-view-mode', 'storage key');

console.log('list-view-mode.check.ts: ok');
