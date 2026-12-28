/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/rfp-list-item.check.ts
 */
import { listItemFromPayload, listItemFromViewRow } from './rfp-list-item.js';

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const item = listItemFromPayload(
  {
    id: '1',
    rfpName: null,
    rfpNumber: null,
    rfpStatus: 'pending_approval',
    rfpCategory: null,
    rfpType: null,
    priority: null,
    departmentName: null,
    submissionStartDate: null,
    submissionDeadline: null,
    budgetType: null,
    currency: null,
    requesterName: null,
    invitedVendorCount: 2,
    createdAt: null,
    updatedAt: null,
  },
  {
    rfp_name: 'Office chairs',
    rfp_category: 'it_software',
    rfp_type: 'service',
    rfp_priority: 'high',
    department: { id: 'd1', name: 'Finance' },
    submission_start_date: '2026-08-01',
    submission_deadline: '2026-08-20',
    requestor_name: 'Admin',
  },
);

assert(item.rfpName === 'Office chairs', 'name');
assert(item.category === 'it_software', 'category');
assert(item.rfpType === 'service', 'type');
assert(item.priority === 'high', 'priority');
assert(item.department === 'Finance', 'department');
assert(item.submissionStartDate === '2026-08-01', 'start');
assert(item.submissionDeadline === '2026-08-20', 'deadline');
assert(item.requesterName === 'Admin', 'requestor');

const fromView = listItemFromViewRow({
  rfpSubmissionId: 'abc',
  rfpNumber: 'RFP-1',
  rfpStatus: 'open',
  departmentName: 'Legal',
  rfpSubmittedBy: 'Pat',
  rfpSubmittedAt: '2026-08-01T10:00:00.000Z',
  rfpStartDate: '2026-08-01',
  rfpEndDate: '2026-08-20',
  budgetCurrency: 'AUD',
  invitedVendorCount: 3,
  rfpName: 'Laptops',
  rfpCategory: 'hardware',
  rfpType: 'goods',
  priority: 'medium',
  budgetType: 'fixed',
  updatedAt: '2026-08-02T10:00:00.000Z',
});

assert(fromView.id === 'abc', 'view id');
assert(fromView.rfpName === 'Laptops', 'view name');
assert(fromView.department === 'Legal', 'view dept');
assert(fromView.invitedVendorCount === 3, 'view vendors');

console.log('rfp-list-item.check.ts: ok');
