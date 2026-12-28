import { useEffect, useMemo, useState } from 'react';
import { ArrowUpTrayIcon, PencilSquareIcon } from '@heroicons/react/24/outline';
import { Button, Input, Label, Modal, useOverlayState } from '@heroui/react';
import { useForm } from '@tanstack/react-form';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { useDepartmentsList, useInvalidateUm } from '../../api/queries.js';
import {
  userManagementApi,
  apiErrorMessage,
} from '../../api/user-management-api.js';
import type { Department } from '../../api/types.js';
import {
  EmptyState,
  EntityCollection,
  EntityToolbar,
  formatSortValue,
  ListPageFrame,
  ListPagination,
  ListViewSwitcher,
  parseSortValue,
  RequiredLabel,
  sortParams,
  StatusBadge,
  UM_PAGE_SIZE,
  UM_PAGE_SIZE_OPTIONS,
  useClampListPage,
  useListPage,
  useListViewMode,
} from '../shared/entity-ui.js';
import {
  PermissionGate,
  UM_ACTION_PERMISSIONS,
  usePermissions,
} from '../../../../lib/permissions/index.js';
import {
  PrimarySecondaryCell,
  RowActions,
  CellTextLines,
  type RowTableColumn,
} from '../shared/row-table.js';
import { toastError, toastSuccess } from '../shared/toast-feedback.js';
import {
  umFieldErrorClass,
  umFormSectionClass,
  umInputClass,
  umInputErrorClass,
  umRowIconClass,
  umTextareaClass,
} from '../shared/um-styles.js';

function DepartmentFormDialog({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial?: Department;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const state = useOverlayState({
    isOpen: open,
    onOpenChange: (v) => !v && onClose(),
  });
  const [nameError, setNameError] = useState('');
  const form = useForm({
    defaultValues: {
      name: initial?.name ?? '',
      description: initial?.description ?? '',
      status: initial?.status ?? 'active',
    },
    onSubmit: async ({ value }) => {
      setNameError('');
      if (!value.name.trim()) {
        const msg = t('userManagement:validation.nameRequired');
        setNameError(msg);
        toastError(msg);
        return;
      }
      try {
        const payload = {
          name: value.name.trim(),
          description: value.description || undefined,
          status: value.status,
        };
        if (initial) {
          await userManagementApi.departments.update(
            String(initial.id),
            payload,
          );
          toastSuccess(t('userManagement:toasts.departmentUpdated'));
        } else {
          await userManagementApi.departments.create(payload);
          toastSuccess(t('userManagement:toasts.departmentCreated'));
        }
        onSaved();
        onClose();
      } catch (e) {
        toastError(apiErrorMessage(t, e));
      }
    },
  });

  return (
    <Modal state={state}>
      <Modal.Backdrop>
        <Modal.Container size="lg" className="mx-3 w-full sm:mx-auto">
          <Modal.Dialog className="flex max-h-[80vh] flex-col overflow-hidden">
            <Modal.Header className="bg-clm-surface sticky top-0 z-10">
              <Modal.Heading>
                {initial
                  ? t('userManagement:actions.edit')
                  : t('userManagement:actions.addDepartment')}
              </Modal.Heading>
            </Modal.Header>
            <form
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={(e) => {
                e.preventDefault();
                void form.handleSubmit();
              }}
            >
              <Modal.Body className="min-h-0 flex-1 space-y-5 overflow-y-auto">
                <div className={umFormSectionClass}>
                  <form.Field name="name">
                    {(field) => (
                      <div className="space-y-1.5">
                        <RequiredLabel>
                          {t('userManagement:fields.name')}
                        </RequiredLabel>
                        <Input
                          className={
                            nameError ? umInputErrorClass : umInputClass
                          }
                          placeholder={t('userManagement:placeholders.name')}
                          value={field.state.value}
                          onChange={(e) => {
                            setNameError('');
                            field.handleChange(e.target.value);
                          }}
                          aria-invalid={Boolean(nameError)}
                        />
                        {nameError ? (
                          <p className={umFieldErrorClass}>{nameError}</p>
                        ) : null}
                      </div>
                    )}
                  </form.Field>
                  <form.Field name="description">
                    {(field) => (
                      <div className="space-y-1.5">
                        <Label className="text-sm font-medium">
                          {t('userManagement:fields.description')}
                        </Label>
                        <textarea
                          className={umTextareaClass}
                          rows={4}
                          placeholder={t(
                            'userManagement:placeholders.description',
                          )}
                          value={field.state.value}
                          onChange={(e) => field.handleChange(e.target.value)}
                        />
                      </div>
                    )}
                  </form.Field>
                </div>
              </Modal.Body>
              <Modal.Footer className="bg-clm-surface sticky bottom-0 z-10 pt-4">
                <Button
                  variant="ghost"
                  className="cursor-pointer rounded-lg"
                  onPress={onClose}
                >
                  {t('common:cancel')}
                </Button>
                <Button
                  type="submit"
                  className="cursor-pointer rounded-lg"
                  isPending={form.state.isSubmitting}
                >
                  {t('common:save')}
                </Button>
              </Modal.Footer>
            </form>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

export function DepartmentsTab({ search }: { search: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const invalidate = useInvalidateUm();
  const [pageSize, setPageSize] = useState(UM_PAGE_SIZE);
  const [sortValue, setSortValue] = useState('nameAsc');
  const [statusFilter, setStatusFilter] = useState('');
  const [dialog, setDialog] = useState<Department | null | 'new'>(null);
  const { page, setPage, resetPage, clampPage } = useListPage();
  const [viewMode, setViewMode] = useListViewMode();

  useEffect(() => {
    resetPage();
  }, [search, resetPage]);

  const { sortBy, sortOrder } = parseSortValue(sortValue);

  const params = useMemo(
    () => ({
      page,
      pageSize,
      search,
      status: statusFilter || undefined,
      ...sortParams(sortValue),
    }),
    [page, pageSize, search, sortValue, statusFilter],
  );
  const { data, isLoading, isError } = useDepartmentsList(params);
  useClampListPage(data?.totalPages, clampPage);

  const columns = useMemo<RowTableColumn<Department>[]>(
    () => [
      {
        id: 'name',
        header: t('userManagement:fields.name'),
        sortKey: 'name',
        width: 'minmax(9rem, 1.2fr)',
        render: (d) => <PrimarySecondaryCell primary={d.name} />,
      },
      {
        id: 'description',
        header: t('userManagement:fields.description'),
        width: 'minmax(12rem, 2fr)',
        render: (d) => (
          <CellTextLines
            value={d.description}
            className="text-brand-ink/70 text-sm"
          />
        ),
      },
      {
        id: 'status',
        header: t('userManagement:fields.status'),
        sortKey: 'status',
        width: '6.5rem',
        align: 'start',
        render: (d) => <StatusBadge status={d.status} />,
      },
    ],
    [t],
  );

  return (
    <>
      <ListPageFrame
        toolbar={
          <EntityToolbar
            sortValue={sortValue}
            onSortChange={(v) => {
              setSortValue(v);
              resetPage();
            }}
            statusFilter={statusFilter}
            onStatusFilterChange={(v) => {
              setStatusFilter(v);
              resetPage();
            }}
            primaryAction={
              <PermissionGate permission={UM_ACTION_PERMISSIONS.departmentsAdd}>
                <div className="flex h-9 flex-nowrap items-center justify-end gap-2">
                  <Button
                    variant="secondary"
                    className="h-9 w-full shrink-0 cursor-pointer whitespace-nowrap rounded-lg md:w-auto"
                    onPress={() =>
                      void navigate({
                        to: '/user-management/departments/import',
                      })
                    }
                  >
                    <ArrowUpTrayIcon className="size-4" />
                    {t('userManagement:actions.importDepartments')}
                  </Button>
                  <Button
                    variant="primary"
                    className="h-9 w-full shrink-0 cursor-pointer whitespace-nowrap rounded-lg md:w-auto"
                    onPress={() => setDialog('new')}
                  >
                    {t('userManagement:actions.addDepartment')}
                  </Button>
                </div>
              </PermissionGate>
            }
            trailing={
              <ListViewSwitcher value={viewMode} onChange={setViewMode} />
            }
          />
        }
        footer={
          data && data.items.length > 0 ? (
            <ListPagination
              page={data.page}
              totalPages={data.totalPages}
              total={data.total}
              pageSize={data.pageSize}
              onPage={setPage}
              pageSizeOptions={UM_PAGE_SIZE_OPTIONS}
              onPageSizeChange={(n) => {
                setPageSize(n);
                resetPage();
              }}
            />
          ) : null
        }
      >
        {isLoading && (
          <p className="text-brand-muted text-sm">{t('common:loading')}</p>
        )}
        {isError && (
          <p className="text-danger text-sm">
            {t('userManagement:errors.loadFailed')}
          </p>
        )}
        {data && data.items.length === 0 && (
          <EmptyState message={t('userManagement:empty.departments')} />
        )}
        {data && data.items.length > 0 ? (
          <EntityCollection
            mode={viewMode}
            items={data.items}
            rowKey={(d) => String(d.id)}
            columns={columns}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSortColumn={(nextSortBy, nextSortOrder) => {
              setSortValue(formatSortValue(nextSortBy, nextSortOrder));
              resetPage();
            }}
            getCard={(d) => ({
              title: d.name,
              subtitle: d.description ?? undefined,
              status: d.status,
              audit: {
                createdAt: d.createdAt,
                updatedAt: d.updatedAt,
                createdByName: d.createdByName,
                // updatedByName: d.updatedByName,
              },
            })}
            onOpen={
              can(UM_ACTION_PERMISSIONS.departmentsEdit)
                ? (d) => setDialog(d)
                : undefined
            }
            actions={(d) => (
              <RowActions>
                <PermissionGate
                  permission={UM_ACTION_PERMISSIONS.departmentsEdit}
                >
                  <span
                    title={t('userManagement:actions.edit')}
                    className="inline-flex"
                  >
                    <Button
                      size="sm"
                      variant="ghost"
                      isIconOnly
                      className="cursor-pointer rounded-lg"
                      aria-label={t('userManagement:actions.edit')}
                      onPress={() => setDialog(d)}
                    >
                      <PencilSquareIcon className={umRowIconClass} />
                    </Button>
                  </span>
                </PermissionGate>
              </RowActions>
            )}
            actionsWidth="5.5rem"
            minWidth="46rem"
          />
        ) : null}
      </ListPageFrame>
      {dialog && (
        <DepartmentFormDialog
          open
          initial={dialog === 'new' ? undefined : dialog}
          onClose={() => setDialog(null)}
          onSaved={invalidate}
        />
      )}
    </>
  );
}
