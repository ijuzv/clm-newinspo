import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { Spinner } from '@heroui/react';
import { Button } from '../features/form-builder/ui/button.js';
import { Badge } from '../features/form-builder/ui/badge.js';
import { workflowSetupsApi } from '../lib/workflow-setups-api.js';
import { Page, PageBody, PageHeader } from '../components/layout/page.js';
import { SegmentTabs } from '../components/segment-tabs.js';
import {
  BUILDER_LIST_PAGE_SIZE,
  SeeMoreLessFooter,
} from '../components/see-more-less-footer.js';
import { ntCardClass } from '../features/notification-templates/styles/nt-styles.js';
import { ConfirmDialog } from '../components/ConfirmDialog.js';
import { FormTypeBadge } from '../components/form-type-badge.js';
import { MetaField } from '../components/meta-field.js';
import {
  DocumentDuplicateIcon,
  DocumentTextIcon,
  PencilSquareIcon,
  PlusIcon,
  QueueListIcon,
  RectangleGroupIcon,
} from '@heroicons/react/24/outline';
import {
  BUILDER_LIST_TABS,
  parseBuilderListTab,
  workflowListApiStatus,
  type BuilderListTab,
} from '../lib/builder-list-tabs.js';
import { formatAppDate } from '../lib/datetime/format-app-date.js';

const TAB_LABEL_KEYS: Record<
  BuilderListTab,
  'tabActive' | 'tabWorking' | 'tabHistory'
> = {
  active: 'tabActive',
  working: 'tabWorking',
  history: 'tabHistory',
};

function formatDate(iso: string | undefined): string {
  return formatAppDate(iso);
}

export function WorkflowsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const tab = parseBuilderListTab(search.status);
  const [limit, setLimit] = useState(BUILDER_LIST_PAGE_SIZE);
  const [newVersionTargetId, setNewVersionTargetId] = useState<string | null>(
    null,
  );

  const listParams = useMemo(
    () => ({ status: workflowListApiStatus(tab), page: 1, limit }),
    [tab, limit],
  );

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['workflow-setups', listParams],
    queryFn: () => workflowSetupsApi.list(listParams),
    placeholderData: (prev) => prev,
  });

  const workflows = data?.data ?? [];
  const total = data?.total ?? 0;
  const isHistoryTab = tab === 'history';
  const isWorkingTab = tab === 'working';

  function emptyTitle(): string {
    if (isHistoryTab) return t('workflow:emptyHistoryTitle');
    if (isWorkingTab) return t('workflow:emptyWorkingTitle');
    return t('workflow:emptyActiveTitle');
  }

  function emptyDescription(): string {
    if (isHistoryTab) return t('workflow:emptyHistoryDescription');
    if (isWorkingTab) return t('workflow:emptyWorkingDescription');
    return t('workflow:emptyActiveDescription');
  }

  function openNewVersionEditor(workflowId: string) {
    setNewVersionTargetId(null);
    void navigate({
      to: '/workflows/$workflowId/edit',
      params: { workflowId },
    });
  }

  return (
    <Page width="full" className="clm-page--viewport">
      <ConfirmDialog
        open={newVersionTargetId !== null}
        onOpenChange={(open) => {
          if (!open) setNewVersionTargetId(null);
        }}
        title={t('workflow:newVersionConfirmTitle')}
        description={t('workflow:newVersionConfirmDescription')}
        confirmLabel={t('workflow:newVersionConfirm')}
        cancelLabel={t('workflow:newVersionCancel')}
        onConfirm={() => {
          if (!newVersionTargetId) return;
          openNewVersionEditor(newVersionTargetId);
        }}
      />
      <PageHeader
        title={t('workflow:title')}
        description={t('workflow:description')}
        icon={QueueListIcon}
        actions={
          <Button asChild className="cursor-pointer max-sm:w-full sm:w-auto" size="sm">
            <Link to="/workflows/new" search={{ formId: undefined }}>
              <PlusIcon className="me-1.5 h-4 w-4" />
              {t('workflow:new')}
            </Link>
          </Button>
        }
      />

      <PageBody className="clm-page-body--scroll flex min-h-0 flex-1 flex-col gap-4">
        <SegmentTabs
          items={BUILDER_LIST_TABS.map((tabId) => ({
            id: tabId,
            label: t(`workflow:${TAB_LABEL_KEYS[tabId]}`),
          }))}
          value={tab}
          onChange={(tabId) => {
            setLimit(BUILDER_LIST_PAGE_SIZE);
            void navigate({
              to: '/workflows',
              search: { status: tabId },
            });
          }}
          aria-label={t('workflow:title')}
        />

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-none">
        {isLoading && !data ? (
          <div className="flex flex-1 items-center justify-center py-24">
            <Spinner size="lg" aria-label={t('workflow:loading')} />
          </div>
        ) : error ? (
          <p className="text-sm text-danger">{t('workflow:loadFailed')}</p>
        ) : workflows.length === 0 ? (
          <div className="border-brand-border rounded-xl border border-dashed py-10 text-center shadow-none">
            <QueueListIcon className="mx-auto h-10 w-10 text-brand-ink/35" />
            <p className="mt-3 font-medium">{emptyTitle()}</p>
            <p className="mt-1 text-sm text-brand-muted">
              {emptyDescription()}
            </p>
            {!isHistoryTab && (
              <Button asChild className="mt-4">
                <Link to="/workflows/new" search={{ formId: undefined }}>
                  {t('workflow:create')}
                </Link>
              </Button>
            )}
          </div>
        ) : (
            <div className="grid min-w-0 grid-cols-1 items-start gap-3 min-[480px]:grid-cols-2 xl:grid-cols-3">
              {workflows.map((w) => {
                const isDraft = w.status === 'draft';
                const isInactive = w.status === 'inactive';
                const canEditNewVersion =
                  !isDraft && !isInactive && w.status === 'published';
                const showViewForm =
                  (tab === 'active' || tab === 'history') &&
                  Boolean(w.formTemplateId);
                return (
                  <article key={w.id} className={ntCardClass}>
                    <Link
                      to="/workflows/$workflowId/view"
                      params={{ workflowId: w.id }}
                      search={{ from: undefined, status: undefined }}
                      title={t('workflow:viewTitle')}
                      aria-label={t('workflow:viewTitle')}
                      className="group block min-w-0 outline-none"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-foreground min-w-0 flex-1 truncate text-sm font-semibold group-hover:text-primary">
                          {w.name}
                        </h3>
                        <div className="flex shrink-0 items-center gap-1">
                          {/* {showLiveActiveBadge ? (
                            <Badge
                              variant="outline"
                              className="shrink-0 border-emerald-300 bg-emerald-50 text-[10px] text-emerald-800"
                            >
                              {t('workflow:badgeLiveActive')}
                            </Badge>
                          ) : null} */}
                          {isWorkingTab && isDraft ? (
                            <Badge
                              variant="tone"
                              className="shrink-0 border-brand-border bg-brand-hover text-[10px] text-brand-ink/70"
                            >
                              {t('workflow:tabDraft')}
                            </Badge>
                          ) : null}
                          {w.formTypeCode ? (
                            <FormTypeBadge formType={w.formTypeCode} />
                          ) : null}
                        </div>
                      </div>

                      <p className="text-brand-muted mt-1 line-clamp-1 text-xs">
                        v{w.versionNumber}
                        {w.levelCount != null
                          ? ` · ${w.levelCount} ${t('workflow:steps', { defaultValue: 'steps' })}`
                          : ''}
                      </p>
                      <p className="text-brand-ink/70 mt-1 line-clamp-2 min-h-8 text-xs">
                        {w.description?.trim() || '—'}
                      </p>

                      <div className="mt-2 flex min-w-0 flex-col gap-0.5 text-[11px]">
                        <div className="text-brand-muted flex items-center gap-1">
                          <DocumentTextIcon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">
                            {w.formTemplate?.title ??
                              t('workflow:noFormLinked')}
                          </span>
                        </div>
                        {(tab === 'active' || tab === 'history') &&
                        w.formMappedAt ? (
                          <MetaField
                            className="block truncate ps-5"
                            label={t('workflow:mapped')}
                            value={formatDate(w.formMappedAt)}
                          />
                        ) : null}
                      </div>
                    </Link>

                    <div className="border-brand-border mt-2 flex items-center justify-between gap-2 border-t pt-2">
                      <div className="min-w-0 flex flex-col gap-0.5 text-[11px]">
                        <span className="truncate">
                          <MetaField
                            label={t('workflow:created')}
                            value={formatDate(w.createdAt)}
                          />
                          <span className="text-brand-ink/45"> · </span>
                          <MetaField
                            label={t('workflow:updated')}
                            value={formatDate(w.updatedAt)}
                          />
                        </span>
                        <MetaField
                          className="block truncate"
                          label={t('workflow:by')}
                          value={w.createdByName?.trim() || '—'}
                        />
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {showViewForm ? (
                          <Link
                            to="/form-builder/$formId/preview"
                            params={{ formId: w.formTemplateId }}
                            search={{
                              from: 'workflows',
                              status: tab,
                            }}
                            aria-label={t('workflow:viewForm')}
                            title={t('workflow:viewForm')}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-brand-border bg-clm-surface text-brand-muted transition hover:border-primary/40 hover:text-primary"
                          >
                            <RectangleGroupIcon className="h-4 w-4" />
                          </Link>
                        ) : null}
                        {isDraft ? (
                          <Link
                            to="/workflows/$workflowId/edit"
                            params={{ workflowId: w.id }}
                            aria-label={t('workflow:edit')}
                            title={t('workflow:edit')}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-brand-border bg-clm-surface text-brand-muted transition hover:border-primary/40 hover:text-primary"
                          >
                            <PencilSquareIcon className="h-4 w-4" />
                          </Link>
                        ) : null}
                        {canEditNewVersion ? (
                          <button
                            type="button"
                            title={t('workflow:editNewVersionTooltip')}
                            aria-label={t('workflow:editNewVersionTooltip')}
                            onClick={() => setNewVersionTargetId(w.id)}
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-brand-border bg-clm-surface text-brand-muted transition hover:border-primary/40 hover:text-primary"
                          >
                            <PencilSquareIcon className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
        )}
          </div>

          {!isLoading && !error && total > 0 ? (
            <div className="shrink-0 border-t border-brand-border bg-clm-canvas pt-1.5 sm:pt-2">
              <SeeMoreLessFooter
                embedded
                limit={limit}
                total={total}
                isLoading={isFetching && !isLoading}
                onSeeMore={() => setLimit((n) => n + BUILDER_LIST_PAGE_SIZE)}
                onSeeLess={() =>
                  setLimit((n) =>
                    Math.max(BUILDER_LIST_PAGE_SIZE, n - BUILDER_LIST_PAGE_SIZE),
                  )
                }
              />
            </div>
          ) : null}
        </div>
      </PageBody>
    </Page>
  );
}
