/**
 * Run: pnpm exec tsx apps/client-web/src/features/proposals/lib/accumulate-clarification-categories.check.ts
 */
import assert from 'node:assert/strict';
import { accumulateClarificationCategories } from './accumulate-clarification-categories.js';
import type { ProposalClarificationItem } from '../api/proposals-clarifications-api.js';

const vendor: ProposalClarificationItem[] = [
  {
    clarificationId: 'v1',
    subject: 'Q',
    status: 'open',
    createdAt: null,
    updatedAt: null,
    messages: [],
    documents: [
      {
        id: 'd1',
        fileName: 'a.pdf',
        fileType: 'application/pdf',
        downloadUrl: '/a',
        categoryId: 'cat-tech',
        categoryName: 'Technical',
      },
    ],
  },
];

const proposal: ProposalClarificationItem[] = [
  {
    clarificationId: 'p1',
    subject: 'C',
    status: 'open',
    createdAt: null,
    updatedAt: null,
    messages: [],
    documents: [
      {
        id: 'd2',
        fileName: 'b.pdf',
        fileType: 'application/pdf',
        downloadUrl: '/b',
        categoryId: 'cat-tech',
        categoryName: 'Technical',
      },
      {
        id: 'd3',
        fileName: 'c.pdf',
        fileType: 'application/pdf',
        downloadUrl: '/c',
        categoryId: 'cat-legal',
        categoryName: 'Legal',
      },
      {
        id: 'd4',
        fileName: 'skip.pdf',
        fileType: 'application/pdf',
        downloadUrl: '/d',
        categoryId: null,
      },
    ],
  },
];

const groups = accumulateClarificationCategories(vendor, proposal);
assert.equal(groups.length, 2);
assert.equal(groups[0]?.categoryName, 'Legal');
assert.equal(groups[1]?.categoryName, 'Technical');
assert.equal(groups[1]?.documents.length, 2);
assert.equal(accumulateClarificationCategories([], []).length, 0);

console.log('accumulate-clarification-categories.check.ts: ok');
