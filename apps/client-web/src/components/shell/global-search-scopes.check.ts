/**
 * ponytail: global search scope / placeholder builder.
 * Run: npx tsx apps/client-web/src/components/shell/global-search-scopes.check.ts
 */
import {
  buildGlobalSearchEmpty,
  buildGlobalSearchPlaceholder,
  resolveGlobalSearchScopes,
} from './global-search-scopes.js';

const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};

const none = resolveGlobalSearchScopes({
  can: () => false,
  canAny: () => false,
});
assert(none.map((s) => s.kind).join(',') === 'vendor,user', 'defaults only');
assert(
  buildGlobalSearchPlaceholder(none) === 'Search vendors, users…',
  'default placeholder',
);

const all = resolveGlobalSearchScopes({
  can: () => true,
  canAny: () => true,
});
assert(
  all.map((s) => s.kind).join(',') ===
    'contract,rfp,proposal,vendor,user',
  'all scopes',
);
assert(
  buildGlobalSearchPlaceholder(all).includes('contracts') &&
    buildGlobalSearchPlaceholder(all).includes('proposals'),
  'full placeholder',
);
assert(
  buildGlobalSearchEmpty(all).includes('or users'),
  'empty message',
);

console.log('global-search-scopes.check.ts: ok');
