export const RFP_LIST_TABS = [
  'myRequest',
  'teamApprovals',
  'myApprovals',
  'myApprovedList',
] as const;

export type RfpListTab = (typeof RFP_LIST_TABS)[number];

export function parseRfpListTab(value: unknown): RfpListTab | undefined {
  return typeof value === 'string' &&
    RFP_LIST_TABS.includes(value as RfpListTab)
    ? (value as RfpListTab)
    : undefined;
}

/** Tabs where Edit may appear (draft / refer-back / isEdit flag). */
const RFP_EDIT_ACTION_TABS = new Set<RfpListTab>(['myRequest']);

/** Tabs where Approve / Reject / Refer Back may appear. */
const RFP_APPROVAL_ACTION_TABS = new Set<RfpListTab>(['myApprovals']);

/** Awarded RFP: proposals table is view-only (no Select / Evaluate). */
const RFP_AWARDED_VIEW_ONLY_TABS = new Set<RfpListTab>([
  'myRequest',
  'teamApprovals',
  'myApprovedList',
]);

export function canShowRfpEditAction(
  tabType: RfpListTab | undefined,
): boolean {
  return tabType != null && RFP_EDIT_ACTION_TABS.has(tabType);
}

export function canShowRfpApprovalActions(
  tabType: RfpListTab | undefined,
): boolean {
  return tabType != null && RFP_APPROVAL_ACTION_TABS.has(tabType);
}

export function isRfpAwardedViewOnlyTab(
  tabType: RfpListTab | undefined,
): boolean {
  return tabType != null && RFP_AWARDED_VIEW_ONLY_TABS.has(tabType);
}

/** Prefer team list when allowed; otherwise my request (dashboard / proposals). */
export function preferredRfpListTab(
  can: (permission: string) => boolean,
  permissions: Record<RfpListTab, string>,
): RfpListTab | undefined {
  if (can(permissions.teamApprovals)) return 'teamApprovals';
  if (can(permissions.myRequest)) return 'myRequest';
  if (can(permissions.myApprovals)) return 'myApprovals';
  if (can(permissions.myApprovedList)) return 'myApprovedList';
  return undefined;
}
