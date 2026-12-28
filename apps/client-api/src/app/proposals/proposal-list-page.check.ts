import assert from 'node:assert/strict';
import {
  matchesProposalSearch,
  pageSlice,
  parseProposalListPaging,
  vendorProposalRows,
} from './proposal-list-page.js';

assert.equal(parseProposalListPaging({}), null);
assert.deepEqual(parseProposalListPaging({ page: '0', pageSize: '500', status: ' ', search: ' acme ' }), {
  page: 1,
  pageSize: 100,
  status: null,
  search: 'acme',
});

assert.deepEqual(pageSlice([1, 2, 3, 4, 5], { page: 2, pageSize: 2 }), [3, 4]);
assert.deepEqual(pageSlice([1, 2, 3], { page: 3, pageSize: 2 }), []);

const rfp = (id: string, existingProposalId: string | null, proposalStatus: string | null) => ({
  id,
  rfpName: `RFP ${id}`,
  rfpNumber: `N-${id}`,
  rfpStatus: 'open',
  submissionStartDate: null,
  submissionDeadline: null,
  existingProposalId,
  proposalStatus,
});
const rows = vendorProposalRows(
  [rfp('a', 'p1', 'submitted'), rfp('b', null, null)],
  [{ id: 'p1', rfpSubmissionId: 'a', status: 'draft', proposalCode: 'PR-1', rfpSubmissions: {} }],
  null,
);
assert.deepEqual(
  rows.map((row) => [row.id, row.status]),
  [
    ['p1', 'submitted'],
    ['b', 'open'],
  ],
);
assert.equal(vendorProposalRows([rfp('a', null, null), rfp('b', null, null)], [], 'b').length, 1);

assert.equal(matchesProposalSearch(rows[0], 'pr-1'), true);
assert.equal(matchesProposalSearch(rows[1], 'n-b'), true);
assert.equal(matchesProposalSearch(rows[1], 'zzz'), false);

console.log('proposal-list-page.check ok');
