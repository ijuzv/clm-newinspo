/** User-facing list tabs shared by Form Builder and Workflow Builder. */
export type BuilderListTab = 'active' | 'working' | 'history';

export const BUILDER_LIST_TABS: BuilderListTab[] = [
  'active',
  'working',
  'history',
];

const LEGACY_TAB_MAP: Record<string, BuilderListTab> = {
  published: 'active',
  draft: 'working',
  submitted: 'working',
  inactive: 'history',
};

export function parseBuilderListTab(
  status: unknown,
  defaultTab: BuilderListTab = 'active',
): BuilderListTab {
  if (typeof status !== 'string') return defaultTab;
  if (BUILDER_LIST_TABS.includes(status as BuilderListTab)) {
    return status as BuilderListTab;
  }
  return LEGACY_TAB_MAP[status] ?? defaultTab;
}

export type FormListApiStatus =
  | 'published'
  | 'draft'
  | 'submitted'
  | 'inactive'
  | 'working';

export function formListApiStatus(tab: BuilderListTab): FormListApiStatus {
  switch (tab) {
    case 'active':
      return 'published';
    case 'working':
      return 'working';
    case 'history':
      return 'inactive';
  }
}

export type WorkflowListApiStatus = 'published' | 'draft' | 'inactive';

export function workflowListApiStatus(
  tab: BuilderListTab,
): WorkflowListApiStatus {
  switch (tab) {
    case 'active':
      return 'published';
    case 'working':
      return 'draft';
    case 'history':
      return 'inactive';
  }
}

/** Maps a persisted form row status to the list tab used in navigation. */
export function formRowStatusToListTab(status: string): BuilderListTab {
  if (status === 'inactive') return 'history';
  if (status === 'published') return 'active';
  return 'working';
}

/** Maps a persisted workflow row status to the list tab used in navigation. */
export function workflowRowStatusToListTab(status: string): BuilderListTab {
  if (status === 'inactive') return 'history';
  if (status === 'published') return 'active';
  return 'working';
}

export function saveOutcomeToListTab(
  savedStatus: 'draft' | 'submitted' | 'published',
): BuilderListTab {
  if (savedStatus === 'published') return 'active';
  return 'working';
}

/** Cross-list return targets for form ↔ workflow detail navigation. */
export const BUILDER_RETURN_FROM = ['form-builder', 'workflows'] as const;
export type BuilderReturnFrom = (typeof BUILDER_RETURN_FROM)[number];

export function parseBuilderReturnFrom(
  from: unknown,
): BuilderReturnFrom | undefined {
  if (typeof from !== 'string') return undefined;
  return (BUILDER_RETURN_FROM as readonly string[]).includes(from)
    ? (from as BuilderReturnFrom)
    : undefined;
}

/** Shared search shape for form preview / workflow view when opened cross-list. */
export function builderDetailReturnSearch(search: Record<string, unknown>) {
  return {
    from: parseBuilderReturnFrom(search.from),
    status: typeof search.status === 'string' ? search.status : undefined,
  };
}
