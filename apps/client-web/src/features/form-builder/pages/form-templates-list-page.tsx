import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import {
  DocumentDuplicateIcon,
  DocumentTextIcon,
  PencilSquareIcon,
  PlusIcon,
  QueueListIcon,
  RectangleGroupIcon,
} from '@heroicons/react/24/outline';
import { Spinner } from '@heroui/react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { formatAppDate } from '../../../lib/datetime/format-app-date.js';
import { useFormTemplatesList, formTemplateKeys } from '../api/queries.js';
import { formTemplatesApi } from '../api/form-templates-api.js';
import { cn } from '../lib/utils.js';
import { toast } from '../lib/toast.js';
import { Badge } from '../ui/badge.js';
import { Button } from '../ui/button.js';
import { Page, PageBody, PageHeader } from '../../../components/layout/page.js';
import { ConfirmDialog } from '../../../components/ConfirmDialog.js';
import { FormTypeBadge } from '../../../components/form-type-badge.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import { MetaField } from '../../../components/meta-field.js';
import {
  BUILDER_LIST_PAGE_SIZE,
  SeeMoreLessFooter,
} from '../../../components/see-more-less-footer.js';
import { ntCardClass } from '../../notification-templates/styles/nt-styles.js';
import {
  BUILDER_LIST_TABS,
  formListApiStatus,
  parseBuilderListTab,
  type BuilderListTab,
} from '../../../lib/builder-list-tabs.js';

const TAB_LABEL_KEYS: Record<
  BuilderListTab,
  'formBuilderTabActive' | 'formBuilderTabWorking' | 'formBuilderTabHistory'
> = {
  active: 'formBuilderTabActive',
  working: 'formBuilderTabWorking',
  history: 'formBuilderTabHistory',
};

function WorkingStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  const isReady = status === 'submitted';
  return (
    <Badge
      variant="tone"
      className={cn(
        'shrink-0 text-[10px]',
        isReady
          ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
          : 'border-brand-border bg-brand-hover text-brand-ink/70',
      )}
    >
      {isReady ? t('contracts:formBuilderBadgeReady') : t('contracts:formBuilderBadgeDraft')}
    </Badge>
  );
}

function formatDate(iso: string | undefined): string {
  return formatAppDate(iso);
}

export function FormTemplatesListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const search = useSearch({ strict: false });
  const tab = parseBuilderListTab(search.status);
  const [limit, setLimit] = useState(BUILDER_LIST_PAGE_SIZE);
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const [copyTargetId, setCopyTargetId] = useState<string | null>(null);

  const listParams = useMemo(
    () => ({ status: formListApiStatus(tab), page: 1, limit }),
    [tab, limit],
  );
  const { data, isLoading, isFetching, isError, error } =
    useFormTemplatesList(listParams);

  const forms = data?.data ?? [];
  const total = data?.total ?? 0;
  const isHistoryTab = tab === 'history';
  const isWorkingTab = tab === 'working';

  async function handleCopy(formId: string) {
    setCopyTargetId(null);
    setCopyingId(formId);
    try {
      const res = await formTemplatesApi.copy(formId);
      await queryClient.invalidateQueries({ queryKey: formTemplateKeys.all });
      toast.success(res.message || t('contracts:formBuilderCopySuccess'));
      void navigate({
        to: '/form-builder',
        search: { status: 'working' },
      });
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : t('contracts:formBuilderCopyFailed');
      toast.error(msg);
    } finally {
      setCopyingId(null);
    }
  }

  function emptyTitle(): string {
    if (tab === 'history') return t('contracts:formBuilderEmptyHistoryTitle');
    if (tab === 'working') return t('contracts:formBuilderEmptyWorkingTitle');
    return t('contracts:formBuilderEmptyActiveTitle');
  }

  function emptyDescription(): string {
    if (tab === 'history') {
      return t('contracts:formBuilderEmptyHistoryDescription');
    }
    if (tab === 'working') {
      return t('contracts:formBuilderEmptyWorkingDescription');
    }
    return t('contracts:formBuilderEmptyActiveDescription');
  }

  return (
    <Page width="full" className="clm-page--viewport">
      <ConfirmDialog
        open={copyTargetId !== null}
        onOpenChange={(open) => {
          if (!open) setCopyTargetId(null);
        }}
        title={t('contracts:formBuilderCopyConfirmTitle')}
        description={t('contracts:formBuilderCopyConfirmDescription')}
        confirmLabel={t('contracts:formBuilderCopyConfirm')}
        cancelLabel={t('common:cancel')}
        onConfirm={() => {
          if (!copyTargetId) return;
          void handleCopy(copyTargetId);
        }}
      />
      <PageHeader
        title={t('contracts:formBuilderListTitle')}
        description={t('contracts:formBuilderDescription')}
        icon={RectangleGroupIcon}
        actions={
          <Button asChild size="sm" className="cursor-pointer max-sm:w-full sm:w-auto">
            <Link to="/form-builder/new">
              <PlusIcon className="me-1.5 h-4 w-4" />
              {t('contracts:formBuilderNew')}
            </Link>
          </Button>
        }
      />

      <PageBody className="clm-page-body--scroll flex min-h-0 flex-1 flex-col gap-3 sm:gap-4">
        <SegmentTabs
          items={BUILDER_LIST_TABS.map((tabId) => ({
            id: tabId,
            label: t(`contracts:${TAB_LABEL_KEYS[tabId]}`),
          }))}
          value={tab}
          onChange={(tabId) => {
            setLimit(BUILDER_LIST_PAGE_SIZE);
            void navigate({
              to: '/form-builder',
              search: { status: tabId },
            });
          }}
          aria-label={t('contracts:formBuilderTitle')}
        />

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-none">
        {isLoading && !data ? (
          <div className="flex flex-1 items-center justify-center py-24">
            <Spinner
              size="lg"
              aria-label={t('contracts:formBuilderLoading')}
            />
          </div>
        ) : isError ? (
          <p className="text-sm text-danger">
            {error instanceof Error
              ? error.message
              : t('contracts:formBuilderLoadFailed')}
          </p>
        ) : forms.length === 0 ? (
          <div className="border-brand-border rounded-xl border border-dashed py-10 text-center shadow-none">
            <RectangleGroupIcon className="mx-auto h-10 w-10 text-brand-ink/35" />
            <p className="mt-3 font-medium">{emptyTitle()}</p>
            <p className="mt-1 text-sm text-brand-muted">{emptyDescription()}</p>
            {!isHistoryTab ? (
              <Button asChild className="mt-4">
                <Link to="/form-builder/new">
                  {t('contracts:formBuilderNew')}
                </Link>
              </Button>
            ) : null}
          </div>
        ) : (
            <div className="grid min-w-0 grid-cols-1 items-start gap-3 min-[480px]:grid-cols-2 xl:grid-cols-3">
              {forms.map((form) => {
                const isInactive = form.status === 'inactive';
                const isReady = form.status === 'submitted';
                const canEdit =
                  form.status === 'draft' || form.status === 'submitted';
                const showMappedWorkflow =
                  (tab === 'active' || tab === 'history') &&
                  Boolean(form.workflow_id);
                return (
                  <article key={form.id} className={ntCardClass}>
                    <Link
                      to="/form-builder/$formId/preview"
                      params={{ formId: form.id }}
                      search={{ from: undefined, status: undefined }}
                      title={t('contracts:formBuilderViewTooltip')}
                      aria-label={t('contracts:formBuilderViewTooltip')}
                      className="group block min-w-0 outline-none"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-foreground min-w-0 flex-1 truncate text-sm font-semibold group-hover:text-primary">
                          {form.title}
                        </h3>
                        <div className="flex shrink-0 items-center gap-1">
                          {isWorkingTab ? (
                            <WorkingStatusBadge status={form.status} />
                          ) : null}
                          <FormTypeBadge formType={form.form_type} />
                        </div>
                      </div>

                      <p className="text-brand-muted mt-1 line-clamp-1 text-xs">
                        {form.form_code} · v{form.version}
                      </p>
                      <p className="text-brand-ink/70 mt-1 line-clamp-2 min-h-8 text-xs">
                        {form.description?.trim() || '—'}
                      </p>

                      {tab === 'active' || tab === 'history' ? (
                        <div className="mt-2 flex min-w-0 flex-col gap-0.5 text-[11px]">
                          <div className="text-brand-muted flex items-center gap-1">
                            <QueueListIcon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                              {form.workflow_name?.trim() ||
                                t('contracts:noWorkflow')}
                            </span>
                          </div>
                          {form.workflow_mapped_at ? (
                            <MetaField
                              className="block truncate ps-5"
                              label={t('contracts:formBuilderMapped')}
                              value={formatDate(form.workflow_mapped_at)}
                            />
                          ) : null}
                        </div>
                      ) : (
                        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                          <span className="inline-flex items-center gap-1">
                            <DocumentTextIcon className="text-brand-ink/45 h-3.5 w-3.5 shrink-0" />
                            <MetaField
                              label={t('contracts:formBuilderCreated')}
                              value={formatDate(form.created_at)}
                            />
                          </span>
                          <MetaField
                            label={t('contracts:formBuilderUpdated')}
                            value={formatDate(form.updated_at)}
                          />
                        </div>
                      )}
                    </Link>

                    <div className="border-brand-border mt-2 flex items-center justify-between gap-2 border-t pt-2">
                      <div className="min-w-0 flex flex-col gap-0.5 text-[11px]">
                        {tab === 'active' || tab === 'history' ? (
                          <span className="truncate">
                            <MetaField
                              label={t('contracts:formBuilderCreated')}
                              value={formatDate(form.created_at)}
                            />
                            <span className="text-brand-ink/45"> · </span>
                            <MetaField
                              label={t('contracts:formBuilderUpdated')}
                              value={formatDate(form.updated_at)}
                            />
                          </span>
                        ) : null}
                        <MetaField
                          className="block truncate"
                          label={t('contracts:formBuilderBy')}
                          value={form.created_by_name?.trim() || '—'}
                        />
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {isReady ? (
                          <Button asChild variant="outline" size="sm">
                            <Link
                              to="/workflows/new"
                              search={{ formId: form.id }}
                              title={t(
                                'contracts:formBuilderCreateWorkflowTooltip',
                              )}
                              aria-label={t(
                                'contracts:formBuilderCreateWorkflowTooltip',
                              )}
                            >
                              {t('contracts:formBuilderCreateWorkflow')}
                            </Link>
                          </Button>
                        ) : null}
                        {showMappedWorkflow && form.workflow_id ? (
                          <Link
                            to="/workflows/$workflowId/view"
                            params={{ workflowId: form.workflow_id }}
                            search={{
                              from: 'form-builder',
                              status: tab,
                            }}
                            aria-label={t('contracts:formBuilderViewWorkflow')}
                            title={t('contracts:formBuilderViewWorkflow')}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-brand-border bg-clm-surface text-brand-muted transition hover:border-brand/40 hover:text-brand"
                          >
                            <QueueListIcon className="h-4 w-4" />
                          </Link>
                        ) : null}
                        {canEdit ? (
                          <Link
                            to="/form-builder/$formId/edit"
                            params={{ formId: form.id }}
                            aria-label={t('contracts:formBuilderEditTooltip')}
                            title={t('contracts:formBuilderEditTooltip')}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-brand-border bg-clm-surface text-brand-muted transition hover:border-brand/40 hover:text-brand"
                          >
                            <PencilSquareIcon className="h-4 w-4" />
                          </Link>
                        ) : null}
                        {isInactive ? (
                          <button
                            type="button"
                            aria-label={t('contracts:formBuilderCopyAsDraft')}
                            title={t('contracts:formBuilderCopyAsDraft')}
                            disabled={copyingId === form.id}
                            onClick={() => setCopyTargetId(form.id)}
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-brand-border bg-clm-surface text-brand-muted transition hover:border-brand/40 hover:text-brand disabled:cursor-not-allowed disabled:border-brand-border/70 disabled:bg-brand-hover disabled:text-brand-ink/40 disabled:opacity-100"
                          >
                            <DocumentDuplicateIcon className="h-4 w-4" />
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

          {!isLoading && !isError && total > 0 ? (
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
