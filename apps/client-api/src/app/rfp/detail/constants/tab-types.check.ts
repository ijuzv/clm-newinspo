/**
 * Run: pnpm exec tsx apps/client-api/src/app/rfp/detail/constants/tab-types.check.ts
 */
import {
  RFP_DETAIL_TAB_TYPES,
  RFP_LIST_VIEW_FUNCTION,
  resolveRfpListViewFunction,
} from './tab-types.js';

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

assert(
  resolveRfpListViewFunction(RFP_DETAIL_TAB_TYPES.MY_REQUEST) ===
    RFP_LIST_VIEW_FUNCTION.MY_REQUEST,
  'my request',
);
assert(
  resolveRfpListViewFunction(RFP_DETAIL_TAB_TYPES.TEAM_REQUEST) ===
    RFP_LIST_VIEW_FUNCTION.TEAM_REQUEST,
  'team request',
);
assert(
  resolveRfpListViewFunction(RFP_DETAIL_TAB_TYPES.APPROVE_LIST) ===
    RFP_LIST_VIEW_FUNCTION.PENDING_APPROVAL,
  'approve list',
);
assert(
  resolveRfpListViewFunction(RFP_DETAIL_TAB_TYPES.APPROVED_LIST) ===
    RFP_LIST_VIEW_FUNCTION.APPROVED_REQUEST,
  'approved list',
);

console.log('rfp tab-types.check.ts: ok');
