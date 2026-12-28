/**
 * ponytail: group search hits for the nav results card.
 * Run: npx tsx apps/client-web/src/components/shell/group-search-hits.check.ts
 */
import { groupSearchHits } from './group-search-hits.js';
import type { SearchHit } from './global-search-hits.js';

const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error(msg);
};

const hits: SearchHit[] = [
  {
    id: 'page-1',
    kind: 'page',
    label: 'Dashboard',
    group: 'Pages',
    to: '/',
  },
  {
    id: 'user-1',
    kind: 'user',
    label: 'Ada',
    group: 'Users',
    to: '/user-management/users/$userId',
    params: { userId: '1' },
  },
  {
    id: 'vendor-1',
    kind: 'vendor',
    label: 'Acme',
    group: 'Vendors',
    to: '/vendor-management/$vendorId',
    params: { vendorId: '1' },
  },
  {
    id: 'contract-1',
    kind: 'contract',
    label: 'MSA',
    group: 'Contracts',
    to: '/contracts/$submissionId',
    params: { submissionId: '1' },
  },
];

const sections = groupSearchHits(hits, {
  contract: 'Contracts',
  vendor: 'Vendors',
  user: 'Users',
  page: 'Pages',
});

assert(sections.length === 4, 'four sections');
assert(sections[0]?.kind === 'contract', 'contracts first');
assert(sections[1]?.kind === 'vendor', 'vendors second');
assert(sections[2]?.kind === 'user', 'users third');
assert(sections[3]?.kind === 'page', 'pages last');
assert(groupSearchHits([], {}).length === 0, 'empty');

console.log('group-search-hits.check.ts: ok');
