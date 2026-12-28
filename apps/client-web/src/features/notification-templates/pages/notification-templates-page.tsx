import { useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Button, Spinner } from '@heroui/react';
import {
  BellIcon,
  Cog6ToothIcon,
  PencilSquareIcon,
  PlusIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { PageHeader } from '../../../components/layout/page.js';
import { FeatureScrollPage } from '../../rfp-management/components/procurement-ui.js';
import {
  useDeleteTemplate,
  useTemplateTypes,
  useTemplatesList,
} from '../api/queries.js';
import type { NotificationTemplateListItem } from '../api/types.js';
import { DeleteTemplateDialog } from '../components/delete-template-dialog.js';
import { TemplateCard } from '../components/template-card.js';
import { TemplateListFilters } from '../components/template-list-filters.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';
import {
  ListPageFrame,
  ListViewResults,
  ListViewSwitcher,
  StatusBadge,
  useListViewMode,
} from '../../user-management/components/shared/entity-ui.js';
import {
  umRowIconClass,
  umRowLinkClass,
} from '../../user-management/components/shared/um-styles.js';
import {
  BUILDER_LIST_PAGE_SIZE,
  SeeMoreLessFooter,
} from '../../../components/see-more-less-footer.js';
import {
  NT_ACTION_PERMISSIONS,
  PermissionGate,
} from '../../../lib/permissions/index.js';
import React from 'react';

export function NotificationTemplatesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [typeId, setTypeId] = useState('');
  const [moduleId, setModuleId] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(BUILDER_LIST_PAGE_SIZE);
  const [viewMode, setViewMode] = useListViewMode();
  const [pendingDelete, setPendingDelete] =
    useState<NotificationTemplateListItem | null>(null);

  const typesQuery = useTemplateTypes();
  const typeGroups = typesQuery.data ?? [];
  const listParams = useMemo(
    () => ({
      page: 1,
      limit,
      active: 'true' as const,
      ...(typeId ? { typeId } : {}),
      ...(moduleId ? { moduleId } : {}),
      ...(search ? { search } : {}),
    }),
    [limit, typeId, moduleId, search],
  );
  const listQuery = useTemplatesList(listParams);
  const deleteMutation = useDeleteTemplate();

  const templates = listQuery.data?.data ?? [];
  const total = listQuery.data?.total ?? 0;

  const handleDelete = async () => {
    if (!pendingDelete) return;
    try {
      await deleteMutation.mutateAsync(pendingDelete.id);
      toastSuccess(t('notificationTemplates:deleted'));
      setPendingDelete(null);
    } catch {
      toastError(t('notificationTemplates:deleteFailed'));
    }
  };

  const resetWindow = () => setLimit(BUILDER_LIST_PAGE_SIZE);

  const goPreview = (id: string) =>
    void navigate({
      to: '/notification-templates/$templateId',
      params: { templateId: id },
    });

  const goEdit = (id: string) =>
    void navigate({
      to: '/notification-templates/$templateId/edit',
      params: { templateId: id },
    });

  return (
    <FeatureScrollPage
      bodyClassName="flex min-h-0 flex-1 flex-col !overflow-hidden"
      header={
        <PageHeader
          title={t('notificationTemplates:title')}
          description={t('notificationTemplates:description')}
          icon={BellIcon}
        // actions={
        //   <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
        //     <Button
        //       variant="secondary"
        //       size="sm"
        //       className="w-full cursor-pointer sm:w-auto"
        //       onPress={() =>
        //         void navigate({
        //           to: '/connectors',
        //           search: { category: 'notification' },
        //         })
        //       }
        //     >
        //       <Cog6ToothIcon className="me-1.5 h-4 w-4" />
        //       {t('connectors:title')}
        //     </Button>
        //     <Button
        //       variant="primary"
        //       size="sm"
        //       className="w-full cursor-pointer sm:w-auto"
        //       onPress={() =>
        //         void navigate({ to: '/notification-templates/new' })
        //       }
        //     >
        //       <PlusIcon className="me-1.5 h-4 w-4" />
        //       {t('notificationTemplates:createTemplate')}
        //     </Button>
        //   </div>
        // }
        />
      }
    >
      <ListPageFrame
        toolbar={
          <TemplateListFilters
            groups={typeGroups}
            moduleId={moduleId}
            onModuleChange={(v) => {
              setModuleId(v);
              resetWindow();
            }}
            typeId={typeId}
            onTypeChange={(v) => {
              setTypeId(v);
              resetWindow();
            }}
            search={search}
            onSearchChange={(v) => {
              setSearch(v);
              resetWindow();
            }}
            disabled={typesQuery.isLoading}
            trailing={
              <ListViewSwitcher value={viewMode} onChange={setViewMode} />
            }
          />
        }
        footer={
          templates.length > 0 ? (
            <SeeMoreLessFooter
              embedded
              limit={limit}
              total={total}
              isLoading={listQuery.isFetching && !listQuery.isLoading}
              onSeeMore={() => setLimit((n) => n + BUILDER_LIST_PAGE_SIZE)}
              onSeeLess={() =>
                setLimit((n) =>
                  Math.max(BUILDER_LIST_PAGE_SIZE, n - BUILDER_LIST_PAGE_SIZE),
                )
              }
            />
          ) : null
        }
      >
        {listQuery.isLoading && !listQuery.data ? (
          <div className="flex min-h-[16rem] items-center justify-center py-16">
            <Spinner size="lg" aria-label={t('common:loading')} />
          </div>
        ) : listQuery.isError ? (
          <p className="text-danger text-sm">
            {t('notificationTemplates:loadFailed')}
          </p>
        ) : templates.length === 0 ? (
          <p className="text-brand-muted py-12 text-center text-sm">
            {t('notificationTemplates:empty')}
          </p>
        ) : (
          <ListViewResults
            mode={viewMode}
            cards={
              <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-3">
                {templates.map((template) => (
                  <TemplateCard
                    key={template.id}
                    template={template}
                    onPreview={goPreview}
                    onEdit={goEdit}
                  />
                ))}
              </div>
            }
            list={
              <div className="clm-entity-list">
                {templates.map((template) => (
                  <div
                    key={template.id}
                    className="clm-entity-list-row cursor-pointer"
                    role="button"
                    tabIndex={0}
                    onClick={() => goPreview(template.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        goPreview(template.id);
                      }
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-[family-name:var(--font-display)] text-base font-semibold text-brand-ink">
                          {template.name}
                        </p>
                        <StatusBadge
                          status={template.active ? 'active' : 'inactive'}
                        />
                      </div>
                      <p className="mt-0.5 truncate text-sm text-brand-ink/55">
                        {template.type.module?.name
                          ? `${template.type.module.name} · `
                          : ''}
                        {template.type.name} · {template.subject}
                      </p>
                    </div>
                    <div
                      className="clm-entity-list-actions"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <PermissionGate
                        permission={NT_ACTION_PERMISSIONS.editTemplate}
                      >
                        <button
                          type="button"
                          className={umRowLinkClass}
                          aria-label={t('notificationTemplates:editTemplate')}
                          title={t('notificationTemplates:editTemplate')}
                          onClick={() => goEdit(template.id)}
                        >
                          <PencilSquareIcon className={umRowIconClass} />
                        </button>
                      </PermissionGate>
                    </div>
                  </div>
                ))}
              </div>
            }
            table={
              <div className="clm-scroll-table max-h-full rounded-xl border border-brand-border">
                <table className="text-start text-sm">
                  <thead>
                    <tr>
                      <th className="px-3 py-2.5">
                        {t('notificationTemplates:name', {
                          defaultValue: 'Name',
                        })}
                      </th>
                      <th className="px-3 py-2.5">
                        {t('notificationTemplates:module', {
                          defaultValue: 'Module',
                        })}
                      </th>
                      <th className="px-3 py-2.5">
                        {t('notificationTemplates:type', {
                          defaultValue: 'Type',
                        })}
                      </th>
                      <th className="px-3 py-2.5">
                        {t('notificationTemplates:subject', {
                          defaultValue: 'Subject',
                        })}
                      </th>
                      <th className="px-3 py-2.5">
                        {t('notificationTemplates:status', {
                          defaultValue: 'Status',
                        })}
                      </th>
                      <th className="px-3 py-2.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {templates.map((template) => (
                      <tr
                        key={template.id}
                        className="cursor-pointer"
                        onClick={() => goPreview(template.id)}
                      >
                        <td className="px-3 py-2.5 font-medium text-brand-ink">
                          {template.name}
                        </td>
                        <td className="px-3 py-2.5 text-brand-ink/70">
                          {template.type.module?.name ?? '—'}
                        </td>
                        <td className="px-3 py-2.5 text-brand-ink/70">
                          {template.type.name}
                        </td>
                        <td className="max-w-[16rem] truncate px-3 py-2.5 text-brand-ink/70">
                          {template.subject}
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusBadge
                            status={template.active ? 'active' : 'inactive'}
                          />
                        </td>
                        <td
                          className="px-3 py-2.5 text-end"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <PermissionGate
                            permission={NT_ACTION_PERMISSIONS.editTemplate}
                          >
                            <button
                              type="button"
                              className={umRowLinkClass}
                              aria-label={t(
                                'notificationTemplates:editTemplate',
                              )}
                              onClick={() => goEdit(template.id)}
                            >
                              <PencilSquareIcon className={umRowIconClass} />
                            </button>
                          </PermissionGate>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            }
          />
        )}
      </ListPageFrame>

      <DeleteTemplateDialog
        template={pendingDelete}
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        onConfirm={() => void handleDelete()}
        isPending={deleteMutation.isPending}
      />
    </FeatureScrollPage>
  );
}
